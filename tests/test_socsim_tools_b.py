"""SOC Simulator tool screens B (v2.105): vendor/socsim-tools.js adds the Event log viewer (evtx), Linux log shell
(authlog), Web log + WAF console (weblog), Discover-style SIEM (kql) and Firewall dashboard (fw). Five SAL1 scenarios use
them: sal-sc-2 (authlog), sal-sc-5 (weblog), sal-sc-6 (kql, opens with an L2 page), sal-sc-7 (fw) and the new sal-sc-8 (evtx).

Covers: the bank checker accepts them and rejects bad tool data; every number a screen shows agrees with the SIEM events
and the alert text; the shell, KQL and event filters never throw on bad input and give the right answers; every new pane
renders on desktop, iphone13 and small320 without sideways scroll or small tap targets; axe is clean; Lite mode adds no
animation; the firewall rule is graded on scope; a perfect run scores a whole item; each scenario can be finished by keyboard."""
import copy, json, pathlib, sys

import pytest
from test_socsim import finish, no_sideways_scroll, tab
from test_socsim_tools import SAL1, SCEN, ask_answers, begin, fast, kb_alerts, pane, rep_fields, sx, tool_acts

ROOT = pathlib.Path(__file__).resolve().parent.parent
SSH, WEB, NOISY, BREAK, SPRAY = (SCEN[k] for k in ("sal-sc-2", "sal-sc-5", "sal-sc-6", "sal-sc-7", "sal-sc-8"))
NEW = [SSH, WEB, NOISY, BREAK, SPRAY]
IDS = ["authlog", "weblog", "kql", "fw", "evtx"]
DS = {d["n"]: d for d in SAL1["domains"]}
DSET = {"1.0": 1, "2.0": 1, "3.0": 1, "4.0": 1, "5.0": 1}
CORE_INT = {"al": "al", "siem": "si", "term": "vm", "rep": "rp"}


def checker():
    sys.path.insert(0, str(ROOT / ".github" / "scripts"))
    import check_site
    return check_site


# ---------- data rules ----------
def test_scenarios_pass_the_bank_checker_and_bad_tool_data_fails():
    cs = checker()
    for q, lead in zip(NEW, IDS):
        assert cs.check_new_pbq(q, DS) == [], q["id"]
        assert q["lead"] == lead == q["panes"][0] and "al" in q["panes"] and "rep" in q["panes"]
        assert 1 <= sum(len(c.get("asks", [])) for c in q["tools"].values()) <= 3
    assert NOISY["start"]["kind"] == "page" and "siem" not in NOISY["panes"]
    assert len([q for q in SAL1["q"] if q.get("kind") == "socsim"]) == 9
    bad = copy.deepcopy(SPRAY); bad["tools"]["evtx"]["evs"][0]["id"] = "4625"
    assert cs.check_new_pbq(bad, DS)
    bad = copy.deepcopy(BREAK); bad["tools"]["fw"]["rule"]["want"]["dst"] = "203.0.113.200"
    assert any("rule.want" in m for m in cs.check_new_pbq(bad, DS))                # the right answer must be in the data
    bad = copy.deepcopy(SSH); bad["tools"]["authlog"]["find"].append(["nope", "NotInTheLog"])
    assert any("in no log line" in m for m in cs.check_new_pbq(bad, DS))
    bad = copy.deepcopy(WEB); bad["tools"]["weblog"]["reqs"][0]["st"] = 999
    assert cs.check_new_pbq(bad, DS)
    bad = copy.deepcopy(NOISY); bad["checks"][0]["has"] = "kql:nothing"
    assert cs.check_new_pbq(bad, DS)


def test_numbers_agree_across_screens_and_with_the_alerts():
    secs = lambda t: int(t[:2]) * 3600 + int(t[3:5]) * 60 + int(t[6:8])  # noqa: E731
    # SSH: the log shell holds exactly the SIEM's auth events; 38 failures from the attacker, as alert s1 says
    auth = [e for e in SSH["events"] if e["st"] == "auth"]
    lines = SSH["tools"]["authlog"]["lines"]
    assert len(lines) == len(auth) and all(e["raw"] in l for e, l in zip(sorted(auth, key=lambda e: e["t"]), lines))
    n88 = sum("Failed password" in l and "203.0.113.88" in l for l in lines)
    assert n88 == 38 and SSH["tools"]["authlog"]["asks"][0]["ans"] == "38"
    assert "38" not in SSH["alerts"][0]["name"] + SSH["alerts"][0]["desc"], "the alert must not give the ask's answer away"
    assert SSH["tools"]["authlog"]["lastb"].count("ssh:notty") == sum("Failed password" in l for l in lines)
    # web: one access-log row per SIEM web event with the same status and bytes
    web = sorted([e for e in WEB["events"] if e["i"] == "web"], key=lambda e: e["t"])
    reqs = WEB["tools"]["weblog"]["reqs"]
    assert [(r["ip"], r["path"], r["st"], r["b"]) for r in reqs] == [(e["f"]["src_ip"], e["f"]["uri"], int(e["f"]["status"]), int(e["f"]["bytes"])) for e in web]
    assert len(WEB["tools"]["weblog"]["waf"]) == sum(e["i"] == "waf" for e in WEB["events"])
    for r in reqs:
        if r.get("fx") == "sqli_ok":
            assert f"{r['b']:,}" in WEB["tools"]["weblog"]["asks"][0]["why"]
    # firewall: one flow per SIEM fw event; port 4444 every 240 s
    fwe = sorted([e for e in BREAK["events"] if e["i"] == "fw"], key=lambda e: e["t"])
    fl = BREAK["tools"]["fw"]["flows"]
    assert [(f["t"], f["src"], f["dst"], f["dp"]) for f in fl] == [(e["t"], e["f"]["src_ip"], e["f"]["dst_ip"], int(e["f"]["dport"])) for e in fwe]
    k = [f for f in fl if f["dp"] == 4444]
    assert {secs(b["t"]) - secs(a["t"]) for a, b in zip(k, k[1:])} == {240}
    # spray: 26 accounts once each in the event log = 26 SIEM 4625s = 26 webmail 401s, as alert w1 says
    ev = SPRAY["tools"]["evtx"]["evs"]
    atk = [x for x in ev if x["id"] == 4625 and x["f"]["IpAddress"] == "203.0.113.140"]
    assert len(atk) == len({x["f"]["TargetUserName"] for x in atk}) == 26
    assert sum(e["f"].get("eventcode") == "4625" and e["f"].get("src_ip") == "203.0.113.140" for e in SPRAY["events"]) == 26
    assert sum(e["i"] == "iis" and e["f"]["status"] == "401" and e["f"]["src_ip"] == "203.0.113.140" for e in SPRAY["events"]) == 26
    w1 = [a for a in SPRAY["alerts"] if a["id"] == "w1"][0]
    assert w1["desc"].startswith("26 failed webmail logons") and "accounts" not in w1["name"] + w1["desc"]
    ok = [x for x in ev if x["id"] == 4624 and x["f"]["IpAddress"] == "203.0.113.140"]
    assert len(ok) == 1 and ok[0]["f"]["TargetUserName"] == "jmarsh" and ok[0]["f"]["LogonType"] == "8"
    assert all(x["f"]["LogonType"] == "8" for x in atk)
    evtx_times = sorted(x["t"] for x in ev if x["id"] in (4624, 4625))
    siem_times = sorted(e["t"] for e in SPRAY["events"] if e["f"].get("eventcode") in ("4624", "4625"))
    assert evtx_times == siem_times
    # noisy: the beacon really is every ~5 minutes
    bea = sorted(e["t"] for e in NOISY["events"] if e["i"] == "proxy" and "real_beacon" in json.dumps(e))
    assert all(295 <= secs(b) - secs(a) <= 305 for a, b in zip(bea, bea[1:]))


def test_hints_point_where_to_look_not_at_the_answer():
    for q in NEW:
        for s in q.get("suggestq", []):
            assert "|" not in s and "=" in s and len(s.split()) <= 2, (q["id"], s)       # just a place to start: an index (and sourcetype)
        blob = " ".join(q.get("suggest", []))
        for bad in ("203.0.113.88", "UNION", "4444", "203.0.113.140", "jmarsh", "winupdsvc"):
            assert bad not in blob, (q["id"], bad)


# ---------- engines: never throw, right answers ----------
def test_log_shell_pipeline_answers_and_rejects_bad_input(site):
    w, p, _ = begin(site, fast(SSH))
    c = SSH["tools"]["authlog"]
    run = lambda cmd: p.evaluate("([c,s])=>window.SOCSIM.tools.shell(c,s)", [c, cmd])  # noqa: E731
    assert run("grep Failed /var/log/auth.log | grep 203.0.113.88 | wc -l")["out"] == ["38"]
    top = run("grep Failed /var/log/auth.log | awk '{print $(NF-3)}' | sort | uniq -c | sort -rn")["out"]
    assert top[0].split() == ["38", "203.0.113.88"] and top[1].split() == ["2", "10.30.0.44"]
    users = run("grep 203.0.113.88 auth.log | grep Failed | awk '{print $(NF-5)}' | sort -u")["out"]
    assert sorted(users) == ["admin", "deploy", "root"], users
    assert run("grep -c Accepted /var/log/auth.log")["out"] == [str(sum("Accepted" in l for l in c["lines"]))]
    assert run("cat /var/log/auth.log | cut -d ' ' -f 3 | head -n 2")["out"] == [c["lines"][0].split(" ")[2], c["lines"][1].split(" ")[2]]
    assert "authlog:acc" in run("grep Accepted /var/log/auth.log")["facts"] and "authlog:uniq" in run("cat auth.log | uniq -c")["facts"]
    assert run("last")["out"][0].startswith("deploy") and len(run("lastb | wc -l")["out"]) == 1
    for bad in ("rm -rf /", "cat /etc/shadow", "grep Failed /var/log/auth.log ; id", "grep 'x /var/log/auth.log", "awk '{system(\"id\")}' auth.log",
                "cat auth.log > /tmp/x", "grep", "sort -z auth.log", "cat auth.log | | wc -l", "$(id)", "`id`", "x" * 300):
        r = run(bad)
        assert r.get("err") and not r.get("out"), bad
    base = pane(p, "authlog")
    p.fill("#st-sh", "grep Failed /var/log/auth.log | wc -l"); p.press("#st-sh", "Enter")
    assert p.inner_text(base + " .st-sho").endswith("40")
    p.fill("#st-sh", "nmap 10.0.0.1"); p.press("#st-sh", "Enter")
    assert "isn't in this log shell" in p.inner_text(base + " .st-err")
    p.click(base + " button:has-text('Show the raw log')")
    assert p.locator(base + " .st-raw .st-w-bad").count() >= 40 and p.locator(base + " .st-raw .st-w-ok").count() >= 1


def test_kql_parser_matches_and_never_throws(site):
    w, p, _ = begin(site, fast(NOISY))
    count = lambda s: p.evaluate("([q,s])=>{var r=window.SOCSIM.tools.kqlParse(s);return r.err?('ERR '+r.err):q.events.filter(e=>window.SOCSIM.tools.kqlMatch(r.tree,e)).length}", [NOISY, s])  # noqa: E731
    ev = NOISY["events"]
    assert count("") == len(ev)
    assert count("index:itsm") == sum(e["i"] == "itsm" for e in ev)
    assert count("index:proxy and dest:update-cdn.example") == sum(e["i"] == "proxy" and e["f"].get("dest") == "update-cdn.example" for e in ev)
    assert count("index:fw and not src_ip:10.10.5.20") == sum(e["i"] == "fw" and e["f"].get("src_ip") != "10.10.5.20" for e in ev)
    assert count('index:itsm and "old one"') == sum(e["i"] == "itsm" and "old one" in e["raw"].lower() for e in ev) == 1
    assert count("host:ACCT-1*") == sum(e["f"].get("host", "").lower().startswith("acct-1") for e in ev)
    assert count("index:dns or index:proxy") == sum(e["i"] in ("dns", "proxy") for e in ev)
    for bad in ("(((", "host:", "bytes_out >= abc", '"open', "and", ")", "a:b:c" * 40, "not"):
        assert str(count(bad)).startswith("ERR"), bad
    base = pane(p, "kql")
    p.fill("#st-kq", "index:itsm"); p.press("#st-kq", "Enter")
    assert p.locator(base + " .st-doc").count() == sum(e["i"] == "itsm" for e in ev)
    p.fill("#st-kq", "index:itsm and id:T*"); p.press("#st-kq", "Enter")
    p.click(base + " .st-fd summary:has-text('id')")
    p.click(base + " .st-fd button[aria-label='Filter for id TKT-7730']")
    assert p.locator(base + " .st-doc").count() == 1 and "TKT-7730" in p.inner_text(base + " .st-docs")
    p.fill("#st-kq", "host:"); p.press("#st-kq", "Enter")
    assert "Search problem" in p.inner_text(base + " .st-err")
    assert p.locator(base + " .st-hb").count() == 12


def test_event_viewer_filter_group_and_xml(site):
    w, p, _ = begin(site, fast(SPRAY))
    base = pane(p, "evtx")
    total = len(SPRAY["tools"]["evtx"]["evs"])
    assert p.locator(base + " .st-scroll tbody tr").first.is_visible()
    p.fill("#st-ev-ids", "4625"); p.select_option("#st-ev-fk", "IpAddress"); p.fill("#st-ev-fv", "203.0.113.140"); p.click(base + " button:has-text('Apply')")
    assert "Showing 26 of %d events." % total in p.inner_text(base)
    p.select_option("#st-ev-g", "TargetUserName")
    assert p.locator(base + " .st-box table tbody tr").count() == 26
    p.fill("#st-ev-ids", "46x5"); p.click(base + " button:has-text('Apply')")
    assert "not an event ID" in p.inner_text(base + " .st-err")
    p.fill("#st-ev-ids", "4624"); p.click(base + " button:has-text('Apply')")
    p.click(base + " .st-no >> nth=0")
    p.click(base + " button:has-text('Show XML view')")
    assert "<EventID>4624</EventID>" in p.inner_text(base + " pre[aria-label='Event XML']")
    det = p.inner_text(base + " .st-det")
    assert "LogonType" in det and "SubStatus" not in det and "NetworkCleartext" not in det    # the viewer shows the number, like the real one
    acts = [a["s"] for a in sx(p)["act"] if a["k"] == "x"]
    assert "evtx|group|TargetUserName" in acts and "evtx|xml|" in acts and any(a.startswith("evtx|filter|4625") for a in acts)


def test_web_log_decode_compare_and_waf(site):
    w, p, _ = begin(site, fast(WEB))
    base = pane(p, "weblog")
    p.fill("#st-wl-p", "UNION"); p.click(base + " button:has-text('Apply')")
    rows = p.locator(base + " tbody tr")
    assert rows.count() == 3
    p.click(base + " button:has-text('Decode URLs')")
    assert "UNION SELECT username,password" in p.inner_text(base + " tbody")
    p.click(base + " .st-no >> nth=1")
    assert "far bigger than normal" in p.inner_text(base + " .st-det")
    p.click(base + " .st-bar button:has-text('WAF events')")
    assert p.locator(base + " tbody tr").count() == len(WEB["tools"]["weblog"]["waf"])
    assert "weblog|decode|" in [a["s"] for a in sx(p)["act"]]


def test_firewall_dashboard_chips_and_rule_scope(site):
    w, p, _ = begin(site, fast(BREAK))
    base = pane(p, "fw")
    p.click(base + " .st-barrow[aria-label^='Filter Top destination ports (bytes): 4444']")
    n44 = sum(f["dp"] == 4444 for f in BREAK["tools"]["fw"]["flows"])
    assert "Showing %d of 16 connections" % n44 in p.inner_text(base) and p.locator(base + " button:has-text('Port: 4444 ×')").count() == 1
    q = BREAK

    def grade(rules):
        pick = {"px": {"fw": {"r%d" % i: r for i, r in enumerate(rules)}}}
        return p.evaluate("([q,pk])=>window.SOCSIM.parts(q,{ro:[],pick:Object.assign({el:0,tab:'al',lq:'',lr:'all',up:0,own:{},sub:{},r:{},act:[],sel:''},pk)}).filter(x=>x.t.indexOf('block rule')>=0).map(x=>x.ok)[0]", [q, pick])
    # v2.139: the task names WS-22, so the rule must name it too ("any" would cut every host's traffic to that address)
    assert grade(["out|any|203.0.113.80|any|any"]) is False
    assert grade(["out|10.30.2.22|203.0.113.80|any|any"]) is True
    assert grade(["out|10.30.2.22/32|203.0.113.80|4444|any"]) is True
    assert grade(["out|10.30.2.22|203.0.113.80|4444|TCP"]) is True
    assert grade(["out|10.30.2.0/24|203.0.113.80|4444|TCP"]) is False                # whole subnet
    assert grade(["out|10.30.2.22|203.0.113.80|any|any", "out|any|203.0.113.80|any|any"]) is False  # plus a wide one
    assert grade(["out|any|203.0.113.0/24|any|any"]) is False                     # too wide
    assert grade(["out|any|203.0.113.80|any|any", "out|any|any|any|any"]) is False  # blocks everything
    assert grade(["in|any|203.0.113.80|any|any"]) is False                          # wrong direction
    assert grade([]) is False
    p.fill("#st-fw-t", "203.0.113.80"); p.click(base + " button:has-text('Add block rule')")
    assert "matched %d of the 16 connections" % n44 in p.inner_text(base + " .st-rules")
    p.fill("#st-fw-t", "not-an-ip"); p.click(base + " button:has-text('Add block rule')")
    assert "must be an IP" in p.inner_text(base + " .st-err")
    assert sx(p)["px"]["fw"]["r0"] == "out|any|203.0.113.80|any|any"


def test_firewall_rule_can_be_filled_without_typing(site):
    """v2.139: CG computers open the site read-only, so the rule fills from the chart filters (Use my filters)."""
    w, p, _ = begin(site, fast(BREAK))
    base = pane(p, "fw")
    p.evaluate("()=>document.querySelectorAll('input[type=text],input:not([type]),textarea').forEach(e=>{e.readOnly=true;})")
    p.click(base + " #st-fw-use")
    assert "Pick a source" in p.inner_text(base + " .st-err")
    p.click(base + " .st-barrow[aria-label^='Filter Top sources (bytes): 10.30.2.22']")
    p.click(base + " .st-barrow[aria-label^='Filter Top destinations (bytes): 203.0.113.80']")
    p.click(base + " .st-barrow[aria-label^='Filter Top destination ports (bytes): 4444']")
    p.click(base + " #st-fw-use")
    p.click(base + " button:has-text('Add block rule')")
    assert sx(p)["px"]["fw"]["r0"] == "out|10.30.2.22|203.0.113.80|4444|any"
    it = p.evaluate("()=>JSON.parse(localStorage.getItem('cgcp.mx.run')).items[0]")
    ok = p.evaluate("([q,it])=>window.SOCSIM.parts(q,it).filter(x=>x.t.indexOf('block rule')>=0).map(x=>x.ok)[0]", [BREAK, it])
    assert ok is True


# ---------- layout, accessibility, motion ----------
@pytest.mark.parametrize("device", ["desktop", "iphone13", "small320"])
@pytest.mark.parametrize("q", NEW, ids=IDS)
def test_every_new_pane_renders_on_every_device(site, q, device):
    w, p, _ = begin(site, fast(q), device=device)
    names = [CORE_INT.get(x, x) for x in q["panes"]]
    assert p.locator(".ss-tab").evaluate_all("els=>els.map(e=>e.dataset.p)") == names
    assert p.is_visible("#ss-p-" + names[0]), "the lead pane opens first"
    for n in names:
        sel = pane(p, n)
        assert p.is_visible(sel) and p.locator(sel + " .ss-body > *").count() > 0, (n, device)
        no_sideways_scroll(p)
    if device != "desktop":
        tab(p, q["lead"])
        small = p.evaluate("()=>[...document.querySelectorAll('.ss button,.ss select,.ss input')].filter(e=>e.offsetParent&&e.type!=='hidden').map(e=>[e.className||e.id,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<40)")
        assert not small, small


@pytest.mark.parametrize("q", NEW, ids=IDS)
def test_axe_and_no_animation_in_lite(site, q):
    from test_a11y import _axe, _check
    w, p, _ = begin(site, fast(q))
    anim = p.evaluate("()=>[...document.querySelectorAll('#ss-p-%s *')].filter(e=>{var s=getComputedStyle(e);return s.animationName!=='none'||parseFloat(s.transitionDuration)>0}).length" % q["lead"])
    assert anim == 0
    bad = [v for v in _axe(p) if v["where"] != ["#mx-tbtn"]]
    _check(bad, "socsim-" + q["lead"])


# ---------- scoring ----------
def perfect(q):
    r, sub = {}, {}
    for i, a in enumerate(q["alerts"]):
        an = a["ans"]
        rep = {"c": "tp" if an["tp"] else "fp", "s": "", "e": "y" if an.get("esc", {}).get("v", an["tp"]) else "n", "t": "", "h": "", "i": {"ip": "", "domain": "", "hash": "", "file": ""}, "a": "", "n": "perfect", "d": 1}
        if an["tp"]:
            rep["s"] = an["sev"]["v"]; rep["t"] = an["tech"]["v"]; rep["a"] = an["act"]["v"]
            h = an["host"]["v"]; rep["h"] = h[0] if isinstance(h, list) else h
            for c in an["iocs"]:
                if c.get("need") != 0:
                    rep["i"][c["k"]] = (rep["i"][c["k"]] + " " + c["v"]).strip()
        rep.update(rep_fields(an)); r[a["id"]] = rep; sub[a["id"]] = 10 + i
    act = [{"k": "q", "s": "index=%s\u0001all" % i} for i in sorted({e["i"] for e in q["events"]})]   # searches first, so order checks pass
    act += tool_acts(q)
    act += [{"k": "c", "s": c["run"][0]} for c in q.get("cmds", [])] + [{"k": "t", "s": t["ind"]} for t in q.get("ti", [])]
    act += [{"k": "d", "s": "url:AAAA"}]
    return {"el": 60, "own": {a["id"]: 1 for a in q["alerts"]}, "sub": sub, "r": r, "act": act, "sel": q["alerts"][0]["id"], "px": ask_answers(q)}


@pytest.mark.parametrize("q", NEW, ids=IDS)
def test_perfect_run_scores_full_and_a_blank_one_scores_nothing(site, q):
    q = fast(q)
    pick = perfect(q)
    w, p, _ = begin(site, q, pick=pick)
    full = lambda pk: "([q,pick])=>window.SOCSIM.parts(q,{ro:[],pick:Object.assign({tab:'al',lq:'',lr:'all',up:0},pick)})"  # noqa: E731
    miss = p.evaluate(full(pick) + ".filter(x=>!x.ok).map(x=>x.t)", [q, pick])
    assert miss == [], miss
    rec = finish(p)
    assert rec["s"] == 1, rec
    blank = {"el": 0, "tab": "al", "px": {}, "sel": "", "own": {}, "sub": {}, "act": [], "r": {}, "up": 0, "lq": "", "lr": "all"}
    assert p.evaluate("([q,pick])=>window.SOCSIM.parts(q,{ro:[],pick:pick}).filter(x=>x.ok).length", [q, blank]) == 0


# ---------- keyboard only ----------
def kb_pick(p, sel, value):
    """Choose an option with the arrow keys only (typing words with spaces into a select is not reliable)."""
    p.focus(sel)
    for _ in range(10):
        if p.input_value(sel) == value:
            return
        p.keyboard.press("ArrowDown")
    assert p.input_value(sel) == value, (sel, value)


@pytest.mark.parametrize("q", NEW, ids=IDS)
def test_each_scenario_can_be_finished_by_keyboard(site, q):
    q = fast(q)
    w, p, _ = begin(site, q)
    lead = q["lead"]
    if lead == "authlog":
        p.focus("#st-sh"); p.keyboard.type("grep Accepted /var/log/auth.log | grep -v publickey"); p.keyboard.press("Enter")
        assert "deploy from 203.0.113.88" in p.inner_text("#ss-p-authlog .st-sho")
        p.focus("#st-ask-authlog-fails"); p.keyboard.type("38")
        kb_pick(p, "#st-ask-authlog-users", "3")
    elif lead == "weblog":
        p.focus("#st-wl-p"); p.keyboard.type("shadow"); p.keyboard.press("Enter")
        p.focus("#ss-p-weblog .st-no"); p.keyboard.press("Enter")
        assert "403" in p.inner_text("#ss-p-weblog .st-det")
        kb_pick(p, "#st-ask-weblog-norm", "5"); kb_pick(p, "#st-ask-weblog-shadow", "no403")
        a3 = [a for a in q["tools"]["weblog"]["asks"] if a.get("line")][0]
        p.focus("#st-ask-weblog-%s [data-n='%s']" % (a3["id"], a3["ans"])); p.keyboard.press("Enter")
    elif lead == "kql":
        p.focus("#st-kq"); p.keyboard.type("index:itsm"); p.keyboard.press("Enter")
        kb_pick(p, "#st-ask-kql-every", "300"); kb_pick(p, "#st-ask-kql-tkt", "TKT-7730")
    elif lead == "fw":
        p.focus("#st-fw-s"); p.keyboard.press("Control+A"); p.keyboard.type("10.30.2.22")
        p.focus("#st-fw-t"); p.keyboard.type("203.0.113.80"); p.keyboard.press("Enter")
        kb_pick(p, "#st-ask-fw-gap", "240")
    else:
        p.focus("#st-ev-ids"); p.keyboard.type("4625"); p.keyboard.press("Enter")
        kb_pick(p, "#st-ev-g", "IpAddress")
        kb_pick(p, "#st-ask-evtx-kind", "spray"); kb_pick(p, "#st-ask-evtx-ltype", "8")
    st = sx(p)["px"][lead]
    asks = q["tools"][lead].get("asks", [])
    assert all(st.get(a["id"]) == a["ans"] for a in asks), (st, [a["ans"] for a in asks])
    kb_alerts(p, q)
    it = p.evaluate("()=>JSON.parse(localStorage.getItem('cgcp.mx.run')).items[0]")
    parts = p.evaluate("([q,it])=>window.SOCSIM.parts(q,it).map(x=>[x.t,x.ok])", [q, it])
    want = {a["t"] for a in asks} | ({q["tools"]["fw"]["rule"]["t"]} if lead == "fw" else set())
    assert [t for t, ok in parts if t in want and not ok] == [] and len([t for t, ok in parts if t in want]) == len(want), parts
    assert set(it["pick"]["sub"]) == {a["id"] for a in q["alerts"]}, "every alert got a case report"
