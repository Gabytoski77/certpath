"""SOC Simulator investigation tasks (v2.106, PR 3a): four new task screens in vendor/socsim-tools.js (chat with the
user, containment console, ATT&CK map, timeline builder), "click the evidence" questions (an ask with a line), twist
alerts that let you reopen an earlier case (q.alerts[].reopens, vendor/socsim.js), and score by tool on the results.

Used in SAL1: sal-sc-1 (chat), sal-sc-2 (ATT&CK map), sal-sc-3 (click the -enc flag), sal-sc-4 (twist: a second host
raises WS-318's severity), sal-sc-5 (click the response size), sal-sc-7 (timeline), sal-sc-8 (containment).

Covers: the bank checker accepts them and rejects bad task data; each screen works and is graded the way it says;
twist reopen keeps the first submit time; every new screen renders on desktop, iphone13 and small320; axe; no animation;
keyboard-only use; and the results screen shows a score for each tool."""
import copy, pathlib, sys

import pytest
from test_socsim import no_sideways_scroll, tab
from test_socsim_tools import SAL1, SCEN, begin, fast, pane, sx

ROOT = pathlib.Path(__file__).resolve().parent.parent
PHISH, SSH, PSH, BEA, WEB, BRK, SPR = (SCEN[k] for k in ("sal-sc-1", "sal-sc-2", "sal-sc-3", "sal-sc-4", "sal-sc-5", "sal-sc-7", "sal-sc-8"))
DS = {d["n"]: d for d in SAL1["domains"]}
TASKS = [(PHISH, "chat"), (SSH, "att"), (BRK, "tl"), (SPR, "cont")]


def checker():
    sys.path.insert(0, str(ROOT / ".github" / "scripts"))
    import check_site
    return check_site


def parts(p, q, pick):
    base = {"el": 0, "tab": "al", "lq": "", "lr": "all", "up": 0, "own": {}, "sub": {}, "r": {}, "act": [], "sel": ""}
    base.update(pick)
    return p.evaluate("([q,pk])=>window.SOCSIM.parts(q,{ro:[],pick:pk}).map(x=>[x.t,x.ok,x.tool])", [q, base])


def part(p, q, pick, title):
    hit = [x for x in parts(p, q, pick) if x[0] == title]
    assert len(hit) == 1, (title, parts(p, q, pick))
    return hit[0][1]


# ---------- data rules ----------
def test_bank_checker_accepts_the_tasks_and_rejects_bad_task_data():
    cs = checker()
    for q in (PHISH, SSH, PSH, BEA, WEB, BRK, SPR):
        assert cs.check_new_pbq(q, DS) == [], q["id"]
        assert len(q["panes"]) <= 6 and q["panes"][-1] == "rep"
    assert [a for a in BEA["alerts"] if a.get("reopens") == "d1"]
    assert [a for a in PSH["tools"]["edr"]["asks"] if a.get("line")] and [a for a in WEB["tools"]["weblog"]["asks"] if a.get("line")]

    def bad(q, f):
        x = copy.deepcopy(q); f(x)
        return cs.check_new_pbq(x, DS)
    assert bad(BEA, lambda x: [a.update(reopens="zz") for a in x["alerts"] if a["id"] == "d3"])
    assert bad(BEA, lambda x: [(a.pop("after"), a.pop("at")) for a in x["alerts"] if a["id"] == "d3"])   # a twist must arrive later
    assert bad(SSH, lambda x: x["tools"]["att"]["ans"].append("T9999"))
    assert bad(BRK, lambda x: x["tools"]["tl"].update(start=[i["id"] for i in x["tools"]["tl"]["items"]]))               # already in order
    assert bad(PHISH, lambda x: x["tools"]["chat"]["never"]["ids"].append("nope"))
    assert bad(SPR, lambda x: x["tools"]["cont"].update(acts=[a for a in x["tools"]["cont"]["acts"] if a["kind"] != "bad"]))
    assert bad(WEB, lambda x: [a.update(ans="99") for a in x["tools"]["weblog"]["asks"] if a.get("line")])
    assert bad(WEB, lambda x: x["tools"]["weblog"]["asks"].append(dict(x["tools"]["weblog"]["asks"][0], id="four")))      # at most 3 asks


# ---------- chat ----------
def test_chat_answers_once_and_grades_what_you_asked(site):
    w, p, _ = begin(site, fast(PHISH))
    base = pane(p, "chat")
    c = PHISH["tools"]["chat"]
    assert c["intro"] in p.inner_text(base)
    n = p.locator(base + " .st-qs button").count()
    p.click(base + " .st-qs button:has-text('click the link')")
    assert "forwarded it to you right away" in p.inner_text(base + " .st-chat")
    assert p.locator(base + " .st-qs button").count() == n - 1, "a question can't be asked twice"
    assert {"k": "x", "s": "chat|q|click"} in sx(p)["act"]
    need, never = c["need"]["t"], c["never"]["t"]
    assert part(p, PHISH, {"px": {"chat": {"l": "click"}}}, need) is True
    assert part(p, PHISH, {"px": {"chat": {"l": "click"}}}, never) is True
    assert part(p, PHISH, {"px": {"chat": {"l": "click,pw"}}}, never) is False
    assert part(p, PHISH, {"px": {"chat": {"l": "peer"}}}, need) is False
    assert part(p, PHISH, {"px": {"chat": {}}}, never) is False            # asking nothing earns no "didn't ask" credit


# ---------- containment ----------
def test_containment_actions_are_final_show_their_effect_and_are_graded(site):
    w, p, _ = begin(site, fast(SPR))
    base = pane(p, "cont")
    c = SPR["tools"]["cont"]
    p.click(base + " button[aria-label^='Apply: Disable every account']")
    assert "help desk phones light up" in p.inner_text(base)
    assert p.locator(base + " button[aria-label^='Apply: Disable every account']").is_disabled(), "an applied action can't be undone"
    good, bad2 = c["good"]["t"], c["bad"]["t"]
    allgood = {"a" + a["id"]: "1" for a in c["acts"] if a["kind"] == "good"}
    assert part(p, SPR, {"px": {"cont": allgood}}, good) is True and part(p, SPR, {"px": {"cont": allgood}}, bad2) is True
    assert part(p, SPR, {"px": {"cont": dict(allgood, amfa="1")}}, bad2) is True                      # an "ok" action is fine
    assert part(p, SPR, {"px": {"cont": dict(allgood, aoff="1")}}, bad2) is False
    assert part(p, SPR, {"px": {"cont": {"apwdj": "1"}}}, good) is False                              # the forwarding rule still leaks mail
    assert part(p, SPR, {"px": {"cont": {}}}, bad2) is False


# ---------- ATT&CK map ----------
def test_attack_map_toggles_and_needs_the_exact_set(site):
    w, p, _ = begin(site, fast(SSH))
    base = pane(p, "att")
    c = SSH["tools"]["att"]
    for t in c["ans"]:
        p.click(base + " [data-t='%s']" % t)
    p.click(base + " [data-t='T1053.003']"); p.click(base + " [data-t='T1053.003']")   # on, then off again
    assert p.locator(base + " .st-attt[aria-pressed=true]").count() == len(c["ans"])
    assert sorted(sx(p)["px"]["att"]["s"].split(",")) == sorted(c["ans"])
    assert part(p, SSH, {"px": {"att": {"s": ",".join(c["ans"])}}}, c["t"]) is True
    assert part(p, SSH, {"px": {"att": {"s": ",".join(c["ans"] + ["T1053.003"])}}}, c["t"]) is False
    assert part(p, SSH, {"px": {"att": {"s": ",".join(c["ans"][:-1])}}}, c["t"]) is False


# ---------- timeline ----------
def test_timeline_moves_by_keyboard_and_grades_the_order(site):
    q0 = copy.deepcopy(BRK)                                  # v2.107 added a decoy step; this test is about ordering only
    c = q0["tools"]["tl"]
    c["items"] = [x for x in c["items"] if not x.get("decoy")]
    c["start"] = [i for i in c["start"] if i in {x["id"] for x in c["items"]}]
    w, p, _ = begin(site, fast(q0))
    base = pane(p, "tl")
    want = [x["id"] for x in c["items"]]
    labels = {x["id"]: x["t"] for x in c["items"]}
    assert part(p, q0, {"px": {"tl": {}}}, c["t"]) is False                        # untouched = not ordered
    for k, i in enumerate(want):                                                 # selection sort with the arrow buttons only
        while True:
            cur = [labels_inv for labels_inv in p.locator(base + " .st-tlt").all_inner_texts()]
            pos = cur.index(labels[i])
            if pos == k:
                break
            p.focus(base + " button[aria-label='Move up: %s']" % labels[i]); p.keyboard.press("Enter")
    assert sx(p)["px"]["tl"]["o"] == ",".join(want)
    assert part(p, q0, {"px": {"tl": {"o": ",".join(want)}}}, c["t"]) is True
    assert part(p, q0, {"px": {"tl": {"o": ",".join(want[1:] + want[:1])}}}, c["t"]) is False
    assert "no times on purpose" in p.inner_text(base) and not any(":" in x["t"] for x in c["items"])


# ---------- click the evidence ----------
@pytest.mark.parametrize("q,pn", [(PSH, "edr"), (WEB, "weblog")], ids=["edr-enc", "weblog-bytes"])
def test_click_the_evidence_marks_one_word_and_grades_it(site, q, pn):
    w, p, _ = begin(site, fast(q))
    base = pane(p, pn)
    a = [x for x in q["tools"][pn]["asks"] if x.get("line")][0]
    word = a["line"].split(" ")[int(a["ans"])]
    assert word == ("-enc" if pn == "edr" else str([r for r in q["tools"]["weblog"]["reqs"] if r.get("fx") == "sqli_ok"][0]["b"]))
    row = base + " #st-ask-%s-%s" % (pn, a["id"])
    p.click(row + " [data-n='0']"); p.click(row + " [data-n='%s']" % a["ans"])
    assert p.locator(row + " [aria-pressed=true]").count() == 1
    assert sx(p)["px"][pn][a["id"]] == a["ans"]
    assert part(p, q, {"px": {pn: {a["id"]: a["ans"]}}}, a["t"]) is True
    assert part(p, q, {"px": {pn: {a["id"]: "0"}}}, a["t"]) is False


# ---------- twist ----------
def test_twist_alert_lets_you_reopen_and_keeps_the_first_submit_time(site):
    q = fast(BEA)
    w, p, _ = begin(site, q)
    tab(p, "al")
    p.click('.ss-ab[data-id="d1"]'); p.click("#ss-p-al [data-take=d1]")
    tab(p, "rp")
    p.select_option("#ss-c", "tp"); p.select_option("#ss-e", "y"); p.select_option("#ss-s", "medium")
    p.click(".ss-f button[type=submit]")
    first = sx(p)["sub"]["d1"]
    assert p.locator(".ss-tw").count() == 0, "no reopen offer before the twist alert arrives"
    p.wait_for_selector('.ss-ab[data-id="d3"]', timeout=15000)
    tab(p, "al")
    p.click('.ss-ab[data-id="d1"]')
    assert "new evidence" in p.inner_text('.ss-ab[data-id="d1"]')
    tab(p, "rp")
    assert p.is_visible(".ss-tw") and "Second host" in p.inner_text(".ss-tw")
    p.focus("[data-reopen=d1]"); p.keyboard.press("Enter")
    assert "Reopened" in p.inner_text('.ss-ab[data-id="d1"]')
    p.select_option("#ss-s", "high")
    p.click(".ss-f button[type=submit]")
    st = sx(p)
    assert st["r"]["d1"]["s"] == "high" and st["r"]["d1"]["d"] == 1 and st["sub"]["d1"] == first, "resubmitting keeps the first submit time"
    sev = [x for x in parts(p, q, st) if x[0].endswith("severity") and x[0].startswith("Regular outbound")][0]
    assert sev[1] is True


# ---------- tool labels and the results screen ----------
def test_every_part_names_its_tool_and_results_show_score_by_tool(site):
    import test_sal1_bank as T
    w, p, _ = begin(site, fast(SPR))
    tools = {x[2] for x in parts(p, SPR, {})}
    assert {"Case reports", "Investigation steps", "Event log viewer", "Containment console"} <= tools
    items = [T.mcq_item(x, True) for x in T.MCQ[:20]] + [T.scen_item(x) for x in T.SCEN[:5]]
    p2 = T.resume(site, items)
    rec = T.score_of(p2)
    names = [x[0] for x in rec["tl"]]
    assert {"Case reports", "Phishing inbox", "Linux log shell", "Chat with the user", "ATT&CK map"} <= set(names), names
    text = p2.inner_text("#mx-body")
    assert "score by tool" in text.lower() and "Chat with the user" in text
    shown = p2.locator(".mx-tl li span").all_inner_texts()
    pct = [x[1] / x[2] for x in sorted(rec["tl"], key=lambda x: x[1] / x[2])]
    assert len(shown) == len(rec["tl"]) and pct == sorted(pct)


# ---------- layout, accessibility, motion ----------
@pytest.mark.parametrize("device", ["desktop", "iphone13", "small320"])
@pytest.mark.parametrize("q,pn", TASKS, ids=[t[1] for t in TASKS])
def test_task_screens_render_on_every_device(site, q, pn, device):
    w, p, _ = begin(site, fast(q), device=device)
    sel = pane(p, pn)
    assert p.is_visible(sel) and p.locator(sel + " .ss-body > *").count() > 0
    no_sideways_scroll(p)
    if device != "desktop":
        small = p.evaluate("(s)=>[...document.querySelectorAll(s+' button,'+s+' select,'+s+' input')].filter(e=>e.offsetParent).map(e=>[e.className||e.id,Math.round(e.getBoundingClientRect().height),Math.round(e.getBoundingClientRect().width)]).filter(x=>x[1]<40||x[2]<40)", sel)
        assert not small, small


@pytest.mark.parametrize("q,pn", TASKS + [(WEB, "weblog")], ids=[t[1] for t in TASKS] + ["tok"])
def test_task_screens_axe_and_no_animation(site, q, pn):
    from test_a11y import _axe, _check
    w, p, _ = begin(site, fast(q))
    anim = p.evaluate("(s)=>[...document.querySelectorAll(s+' *')].filter(e=>{var c=getComputedStyle(e);return c.animationName!=='none'||parseFloat(c.transitionDuration)>0}).length", "#ss-p-" + pn)
    assert anim == 0
    bad = [v for v in _axe(p) if v["where"] != ["#mx-tbtn"]]
    _check(bad, "socsim-" + pn)


def test_task_screens_by_keyboard_only(site):
    w, p, _ = begin(site, fast(PHISH))
    p.focus("#ss-p-chat .st-qs button"); p.keyboard.press("Enter")
    assert len(sx(p)["px"]["chat"]["l"].split(",")) == 1 and p.evaluate("document.activeElement.closest('.st-qs')!==null")
    w, p, _ = begin(site, fast(SPR))
    p.focus("#ss-p-cont button[aria-label^='Apply: Block']"); p.keyboard.press("Enter")
    assert sx(p)["px"]["cont"]["ablk"] == "1"
    w, p, _ = begin(site, fast(SSH))
    p.focus("#ss-p-att [data-t='T1078']"); p.keyboard.press("Space")
    assert sx(p)["px"]["att"]["s"] == "T1078" and p.evaluate("document.activeElement.dataset.t") == "T1078", "focus stays on the toggled technique"
    w, p, _ = begin(site, fast(BRK))
    first = p.locator("#ss-p-tl .st-tlt").first.inner_text()
    p.focus("#ss-p-tl button[aria-label='Move down: %s']" % first); p.keyboard.press("Enter")
    assert p.locator("#ss-p-tl .st-tlt").nth(1).inner_text() == first
    assert p.evaluate("document.activeElement.getAttribute('aria-label')").endswith(first), "focus follows the moved step"
