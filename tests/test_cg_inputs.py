"""v2.111: PBQs on Coast Guard work PCs.

Two problems on those PCs:
  * the browser never opens its own dropdown lists, so the site draws its own (#pk). The new PBQ engines build plain
    <select>s, and those never opened (only the older .g-sel ones did);
  * a web filter can open the site read-only, so nothing can be typed. Every place a PBQ needs typing now also has a
    "pick from a list" path, and every submit button works by click.

Each test below makes every text box read-only (like the filter does) and finishes the task with the mouse only."""
import json, pathlib

from test_dropdowns import _click, _pk_open
from test_pbq_engine import start as px_start, Q
from test_socsim import start as ss_start, tab as ss_tab
from test_pentestlab import start as pl_start, tab as pl_tab

ROOT = pathlib.Path(__file__).resolve().parent.parent

# what the read-only filter does: text boxes cannot be typed into (scripts can still set them)
READ_ONLY = """
new MutationObserver(function(){document.querySelectorAll('input[type=text],input:not([type]),textarea').forEach(function(e){e.readOnly=true;});})
  .observe(document,{subtree:true,childList:true});
"""


def lock_typing(p):
    p.evaluate("s=>{(new Function(s))();document.querySelectorAll('input[type=text],input:not([type]),textarea').forEach(function(e){e.readOnly=true;});}", READ_ONLY)


def pick(p, sel, text):
    """Open a dropdown with the mouse (our in-page list must open) and click the option that contains text."""
    _click(p, p.locator(sel).first)
    assert _pk_open(p), "the in-page list did not open for " + sel
    opt = p.locator("#pk [role=option]", has_text=text).first
    assert opt.count(), "no option with %r in %s" % (text, sel)
    opt.click()
    p.wait_for_timeout(150)


def mouse(p, sel):
    _click(p, p.locator(sel).first)


def test_terminal_pbq_runs_from_the_list_without_typing(site):
    tid = next(i for i, q in Q.items() if q.get("kind") == "term")
    q = Q[tid]
    w, p, _ = px_start(site, [tid])
    lock_typing(p)
    first = q["cmds"][0]["run"][0].split("{ip}")[0].strip()
    pick(p, ".px-rsel", first)
    mouse(p, ".px-rgo")
    out = p.inner_text(".px-scr")
    assert "$ " + first in out, out[-400:]
    assert p.evaluate("JSON.parse(localStorage.getItem('cgcp.mx.run')).items[0].pick.h.length") == 1
    # the form's own Run button works by click too (no real form submit needed)
    pick(p, ".px-rsel", "help")
    p.evaluate("()=>{document.querySelector('.px-term input').value=document.querySelector('.px-rsel').value}")
    mouse(p, ".px-term form button")
    assert "Commands in this lab" in p.inner_text(".px-scr")


def test_terminal_ip_commands_only_offer_addresses_already_seen(site):
    tid = next((i for i, q in Q.items() if q.get("kind") == "term" and any("{ip}" in c["run"][0] for c in q["cmds"])), None)
    if not tid:
        return
    q = Q[tid]
    w, p, _ = px_start(site, [tid])
    shown = " ".join([q.get("ticket", ""), q.get("intro", ""), q.get("scenario", "")])
    opts = p.evaluate("[...document.querySelectorAll('.px-rsel option')].map(o=>o.value)")
    for o in opts:
        for part in o.split():
            if part.count(".") == 3 and part.replace(".", "").isdigit():
                assert part in shown, "the list offers %s before the scenario showed it" % part


def test_engine_dropdown_opens_in_page_inside_the_exam(site):
    tid = next(i for i, q in Q.items() if q.get("kind") == "logsel" and q.get("ask"))
    w, p, _ = px_start(site, [tid])
    _click(p, p.locator("#px-ask"))
    assert _pk_open(p)
    p.locator("#pk [role=option]").nth(1).click()
    p.wait_for_timeout(150)
    assert p.evaluate("document.querySelector('#px-ask').value") != "-1"


def test_soc_simulator_case_without_typing(site):
    w, p, _ = ss_start(site)
    lock_typing(p)
    # report dropdowns open in the page (they never did on CG PCs)
    if p.locator('.ss-al.sel[data-id="a1"]').count() == 0:
        p.click('.ss-ab[data-id="a1"]')
    if p.locator("#ss-p-al [data-take=a1]").count():
        p.click("#ss-p-al [data-take=a1]")
    ss_tab(p, "rp")
    pick(p, "#ss-c", "False positive")
    pick(p, "#ss-e", "No, close it")
    mouse(p, ".ss-f button[type=submit]")
    assert p.evaluate("JSON.parse(localStorage.getItem('cgcp.mx.run')).items[0].pick.r.a1.d") == 1
    # analyst VM: command, threat intel and decode from lists
    ss_tab(p, "vm")
    pick(p, "#ss-cs", "show-net ws-04"); mouse(p, "#ss-cgo")
    pick(p, "#ss-ts", "203.0.113.7"); mouse(p, "#ss-tgo")
    pick(p, "#ss-ds", "dwBoAG8AYQBt"); mouse(p, "#ss-dgo")
    vm = p.inner_text("#ss-p-vm .ss-scr")
    assert "ESTABLISHED" in vm and "MALICIOUS" in vm and "whoami" in vm, vm[-600:]
    # SIEM: build a search from lists
    ss_tab(p, "si")
    pick(p, "#ss-qb [data-b=i]", "win")
    pick(p, "#ss-qb [data-b=f]", "user")
    pick(p, "#ss-qb [data-b=v]", "jdoe")
    pick(p, "#ss-qb [data-b=s]", "stats count by src_ip")
    mouse(p, "#ss-qgo")
    assert p.input_value("#ss-qi") == "index=win user=jdoe | stats count by src_ip"
    assert "203.0.113.7" in p.inner_text("#ss-res")
    # the second alert: fill host, IOCs and severity from lists, then submit by click
    p.wait_for_selector('.ss-ab[data-id="a2"]', timeout=8000)
    p.click('.ss-ab[data-id="a2"]')
    p.click("#ss-p-al [data-take=a2]")
    ss_tab(p, "rp")
    pick(p, "#ss-c", "True positive")
    pick(p, ".ss-pkr select[aria-label='Pick the affected host or user']", "WS-04")
    pick(p, ".ss-pkr select[aria-label='Pick ip address']", "203.0.113.7")
    pick(p, ".ss-pkr select[aria-label='Pick domain']", "updates.example")
    r = p.evaluate("JSON.parse(localStorage.getItem('cgcp.mx.run')).items[0].pick.r.a2")
    assert r["h"] == "WS-04" and "203.0.113.7" in r["i"]["ip"] and r["i"]["domain"] == "updates.example", r
    # nothing typed and nothing found yet is never offered: the IOC lists hold only what the scenario has shown
    hashes = p.evaluate("[...document.querySelectorAll(\".ss-pkr select[aria-label='Pick file hash'] option\")].map(o=>o.value).filter(Boolean)")
    assert hashes == []


def test_pentest_lab_terminal_and_console_from_lists(site):
    w, p, _ = pl_start(site)
    lock_typing(p)
    pl_tab(p, "tm")
    opts = p.evaluate("[...document.querySelectorAll('#pl-rs-tm option')].map(o=>o.value)")
    assert "nmap -sV 10.10.10.5" in opts
    assert not any(o.startswith("curl http://10.10.10.5/login.php") for o in opts), "a page not found yet must not be offered"
    pick(p, "#pl-rs-tm", "nmap -sV 10.10.10.5")
    p.locator("#pl-p-tm .pl-rgo").click()
    p.wait_for_timeout(2500)   # nmap output streams in
    assert "Apache httpd 2.4.41" in p.inner_text("#pl-p-tm .pl-scr")
    # hydra with a listed user, then ssh, then the password the attack found, all from the list
    pick(p, "#pl-rs-tm", "hydra -l bob -P")
    p.locator("#pl-p-tm .pl-rgo").click()
    p.wait_for_timeout(1500)
    pick(p, "#pl-rs-tm", "ssh bob@10.10.10.5")
    p.locator("#pl-p-tm .pl-rgo").click()
    p.wait_for_timeout(300)
    pws = p.evaluate("[...document.querySelectorAll('#pl-rs-tm option')].map(o=>o.value).filter(Boolean)")
    assert pws == ["summer2026"], pws
    pick(p, "#pl-rs-tm", "summer2026"); p.locator("#pl-p-tm .pl-rgo").click()
    p.wait_for_timeout(300)
    assert not any("cat " in o for o in p.evaluate("[...document.querySelectorAll('#pl-rs-tm option')].map(o=>o.value)")), "files are offered only after ls shows them"
    pick(p, "#pl-rs-tm", "ls"); p.locator("#pl-p-tm .pl-rgo").click()
    p.wait_for_timeout(300)
    pick(p, "#pl-rs-tm", "cat flag.txt"); p.locator("#pl-p-tm .pl-rgo").click()
    p.wait_for_timeout(300)
    assert "THM{lab_user_flag}" in p.inner_text("#pl-p-tm .pl-scr")
    # console: search, use, set, run, all picked
    pick(p, "#pl-rs-tm", "exit"); p.locator("#pl-p-tm .pl-rgo").click()
    p.wait_for_timeout(200)
    pick(p, "#pl-rs-tm", "whatweb http://10.10.10.5/"); p.locator("#pl-p-tm .pl-rgo").click()
    p.wait_for_timeout(300)
    pl_tab(p, "ms")
    for c in ("search shop", "use exploit/lab/webapp_upload_rce", "set RHOSTS 10.10.10.5", "set LHOST 10.10.14.2", "show payloads", "set PAYLOAD lab/payload/reverse_demo", "run"):
        pick(p, "#pl-rs-ms", c)
        p.locator("#pl-p-ms .pl-rgo").click()
        p.wait_for_timeout(250)
    assert "Meterpreter session 1 opened" in p.inner_text("#pl-p-ms .pl-scr")
    pick(p, "#pl-rs-ms", "getuid"); p.locator("#pl-p-ms .pl-rgo").click()
    p.wait_for_timeout(200)
    assert "www-data" in p.inner_text("#pl-p-ms .pl-scr")


def test_pentest_lab_report_dropdowns_open_in_page(site):
    w, p, _ = pl_start(site)
    pl_tab(p, "wb")
    _click(p, p.locator("#pl-wsel"))
    assert _pk_open(p)
    p.keyboard.press("Escape")


def test_typing_still_works_on_normal_computers(site):
    tid = next(i for i, q in Q.items() if q.get("kind") == "term")
    w, p, _ = px_start(site, [tid])
    p.fill(".px-term input", "help")
    p.press(".px-term input", "Enter")
    assert "Commands in this lab" in p.inner_text(".px-scr")
