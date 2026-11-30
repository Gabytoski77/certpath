"""v2.118: single-screen mode ("solo") for the SOC Simulator (vendor/socsim.js) and the Pentest Lab (vendor/pentestlab.js).

A solo item is one tool screen with 1-3 graded parts: no alert queue, case report, brief, report, tabs or clock. The
TryHackMe study guides (SAL1, SAL2, SEC1, PT1) use them for their PBQ practice. Here: the real engines accept every
guide solo PBQ and still accept every full scenario in the exam banks, they reject a solo item that mixes in full-scenario
parts or has too many graded parts, and in the page each one shows one screen, no tabs and no clock, and Check scores it."""
import json, os, pathlib, shutil, subprocess

import pytest

from test_guide_pbqs import GUIDES, open_pbqs
import check_site

ROOT = pathlib.Path(__file__).resolve().parent.parent
THM = [g for g in GUIDES if g[0] in check_site.THM_GUIDES]

JS = r"""
global.window = {};
global.document = {documentElement: {classList: {contains: () => false}}, createElement: () => ({}), head: {appendChild() {}}, getElementById: () => null};
const V = process.env.VENDOR;
require(V + '/socsim.js'); require(V + '/socsim-tools.js'); require(V + '/pentestlab.js');
const S = window.SOCSIM, P = window.PENTESTLAB, sets = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const E = q => q.kind === 'socsim' ? S : P, out = {bad: [], parts: {}};
for (const s of sets) for (const q of s.q) {
  if (!E(q).valid(q, s.ds)) out.bad.push(s.name + ' ' + q.id);
  else if (q.solo !== undefined) out.parts[q.id] = E(q).parts(q, E(q).newItem(q)).length;
}
const g = sets.find(s => s.solo && s.q.some(q => q.kind === 'socsim')), ss = g.q.find(q => q.kind === 'socsim');
const pg = sets.find(s => s.solo && s.q.some(q => q.kind === 'pentestlab')), pl = pg.q.find(q => q.kind === 'pentestlab');
const tool = ss.tools[ss.solo], many = Object.assign({}, tool, {asks: [1, 2, 3, 4].map(n => ({id: 'z' + n, t: 'Pick', opts: [['a', 'A'], ['b', 'B']], ans: 'a', why: 'w'}))});
out.rules = {
  ssAlerts: S.valid(Object.assign({}, ss, {alerts: []}), g.ds),
  ssPanes: S.valid(Object.assign({}, ss, {panes: ['al', 'rep', ss.solo]}), g.ds),
  ssTwoTools: S.valid(Object.assign({}, ss, {tools: Object.assign({chef: {samples: []}}, ss.tools)}), g.ds),
  ssTooMany: S.valid(Object.assign({}, ss, {tools: {[ss.solo]: many}}), g.ds),
  plFindings: P.valid(Object.assign({}, pl, {findings: []}), pg.ds),
  plBadPane: P.valid(Object.assign({}, pl, {solo: 'ms'}), pg.ds),
  ssAnsweredBlank: S.answered(ss, S.newItem(ss)),
  plTab: P.newItem(pl).pick.tab === pl.solo
};
console.log(JSON.stringify(out));
"""


def _sets():
    out, banks = [], {}
    for f in sorted((ROOT / "qbank").glob("*.json")):
        b = json.loads(f.read_text(encoding="utf8"))
        if b.get("kind") != "qbank":
            continue
        ds = {d["n"]: d for d in b["domains"]}
        banks["qbank/" + f.name] = ds
        q = [x for x in b["q"] if x.get("t") == "pbq" and x.get("kind") in ("socsim", "pentestlab")]
        if q:
            out.append({"name": f.name, "ds": ds, "q": q, "solo": any("solo" in x for x in q)})
    for f in sorted((ROOT / "guides").glob("*.json")):
        if f.name.startswith("_"):
            continue
        g = json.loads(f.read_text(encoding="utf8"))
        q = [x for x in g.get("pbqs") or [] if x.get("kind") in ("socsim", "pentestlab")]
        if q:
            ds = {}
            for path in (g.get("mock") or {}).values():
                ds.update(banks.get(path, {}))
            out.append({"name": "guide " + f.name, "ds": ds, "q": q, "solo": True})
    return out


def test_engines_accept_every_scenario_and_enforce_single_screen_rules():
    sets = _sets()
    assert sum(len(s["q"]) for s in sets if s["name"].startswith("guide")) == 8, "the 4 TryHackMe guides hold 2 single-screen PBQs each"
    r = subprocess.run([shutil.which("node"), "-e", JS], input=json.dumps(sets), capture_output=True, text=True, timeout=60,
                       env=dict(os.environ, VENDOR=str(ROOT / "vendor")))
    assert r.returncode == 0, r.stderr
    res = json.loads(r.stdout)
    assert res["bad"] == [], "the page would silently leave these out: " + ", ".join(res["bad"])
    assert all(1 <= n <= 3 for n in res["parts"].values()), res["parts"]
    assert res["rules"] == {"ssAlerts": False, "ssPanes": False, "ssTwoTools": False, "ssTooMany": False, "plFindings": False,
                            "plBadPane": False, "ssAnsweredBlank": 0, "plTab": True}, res["rules"]


def _answer_something(p):
    """Do one thing on the screen that counts as an answer: a question's pick list, a word to click, a picked command + Run,
    or else the screen's first pick list and first button (by mouse, as on a CG PC where typing is blocked)."""
    if p.locator("#g-pbqv .pl-pane.on [data-rq]").count():   # request editor: pick a captured request, then Send
        p.locator("#g-pbqv .pl-pane.on [data-rq]").first.click()
        p.locator("#g-pbqv .pl-pane.on #pl-rq-go, #g-pbqv .pl-pane.on .pl-rq-go").first.click()
        p.wait_for_timeout(300)
        return
    for sel, act in (("#g-pbqv .st-asks select", "pick"), ("#g-pbqv .st-asks .st-tok", "click"), ("#g-pbqv .pl-pane.on .pl-rsel", "run"),
                     ("#g-pbqv .px select:not([disabled]):visible", "pick"), ("#g-pbqv .px .ss-pane button:not([disabled]):visible, #g-pbqv .pl-pane.on button:not([disabled]):visible", "click")):
        loc = p.locator(sel)
        if not loc.count():
            continue
        if act == "pick":
            loc.last.select_option(index=1)
        elif act == "click":
            loc.first.click()
        else:
            loc.first.select_option(index=1)
            p.locator("#g-pbqv .pl-pane.on .pl-rgo").first.click()
        p.wait_for_timeout(300)
        return


@pytest.mark.parametrize("name,gid", THM)
def test_single_screen_guide_pbqs_show_one_screen_and_score(site, name, gid):
    w, p = open_pbqs(site, gid)
    for k in (0, 1):
        p.click('#g-ptabs [data-p="%d"]' % k)
        p.wait_for_selector("#g-pbqv .ss-solo, #g-pbqv .pl-pane.on", timeout=20000)
        # one screen: no visible tab bar, alert queue, case report, clock or countdown
        vis = p.evaluate("""() => [...document.querySelectorAll('#g-pbqv .ss-tabs, #g-pbqv .pl-tabs, #g-pbqv #ss-cd, #g-pbqv .pl-bar, #g-pbqv [data-p=al], #g-pbqv [data-p=rp], #g-pbqv [data-p=br]')]
                                 .filter(e => e.offsetParent !== null).length""")
        assert vis == 0, name + ": a single-screen PBQ must not show tabs, a clock, alerts, a brief or a report"
        assert p.locator("#g-pbqv .pl-pane.on, #g-pbqv .ss-solo .ss-pane").count() == 1
        p.click('#g-pbqv [data-pa="check"]')
        assert "Nothing answered yet" in p.text_content("#g-pmsg")
        # answer the first pick list on the screen, then Check scores every part (1-3) and explains it
        _answer_something(p)
        p.click('#g-pbqv [data-pa="check"]')
        msg = p.text_content("#g-pmsg")
        assert "of" in msg or "Perfect" in msg, msg
        n = p.locator("#g-prev li.ok, #g-prev li.no").count()
        assert 1 <= n <= 3, name + ": a single-screen PBQ has 1-3 graded parts, shows %d" % n
        p.click('#g-pbqv [data-pa="reset"]')
        p.wait_for_selector("#g-pbqv .ss-solo, #g-pbqv .pl-pane.on")
        assert p.locator("#g-prev").is_hidden()


def test_lab_commands_wait_for_their_clue(site):
    """v2.118: a Pentest Lab command can wait for a fact (cmds[].need). PT1's terminal PBQ hides the port-47200 version
    scan until a full port scan has found 47200, so the pick list never hands out the answer."""
    w, p = open_pbqs(site, "pt1")
    p.click('#g-ptabs [data-p="1"]')
    p.wait_for_selector("#g-pbqv .pl-pane.on .pl-rsel")
    menu = lambda: p.evaluate("[...document.querySelectorAll('#g-pbqv .pl-pane.on .pl-rsel option')].map(o => o.textContent).join('|')")  # noqa: E731
    assert "47200" not in menu() and "exports" not in menu(), "nothing in the pick list may name the port or folder before they are found"
    p.fill("#g-pbqv #pl-in-tm", "nmap -p- 10.10.42.15")
    p.press("#g-pbqv #pl-in-tm", "Enter")
    p.wait_for_timeout(2500)
    p.dispatch_event("#g-pbqv .pl-pane.on .pl-rsel", "focus")
    assert "-p 47200" in menu(), "the version scan should appear once the full scan found port 47200"
    assert ":47200/exports" not in menu()


@pytest.mark.parametrize("name,gid", THM)
def test_single_screen_pbqs_have_no_new_accessibility_problems(site, name, gid):
    """axe-core (WCAG 2.1 A/AA) on both single-screen PBQs of each TryHackMe guide, same rules as test_a11y.py."""
    from test_a11y import _axe, _check
    w, p = open_pbqs(site, gid)
    for k in (0, 1):
        p.click('#g-ptabs [data-p="%d"]' % k)
        p.wait_for_selector("#g-pbqv .ss-solo, #g-pbqv .pl-pane.on", timeout=20000)
        _check(_axe(p), "guide")
