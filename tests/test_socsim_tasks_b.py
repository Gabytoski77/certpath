"""SOC Simulator shift tasks (v2.107, PR 3b): graded case reports (start time + supporting evidence, q.alerts[].ans.rep),
alert SLAs (q.alerts[].sla), final outputs (the "out" screen: a block list or a pick list), timeline decoys, threat hunts
(start kind "hunt" + the "hunt" screen; a hunt needs no true-positive alert) and fresh lab values on every attempt
(q.vary + run item sv, src/app.html socVary).

Used in SAL1: every alert has a graded report; sal-sc-6 is a 12-alert flood with SLAs and a shift handover; sal-sc-4 a
block list; sal-sc-5 a manager summary; sal-sc-7's timeline has a decoy; the new sal-sc-9 is a threat hunt.

Covers: the bank checker; report fields in the form, saved and graded (time tolerance, a list of right times, evidence
as an exact set); SLA countdown and grading; both output kinds; decoys; the hunt; per-attempt values (stored seed,
consistent and different from the bank, stable on reload); layout on three devices, axe and keyboard use."""
import copy, json, pathlib, re, sys, time

import pytest
from conftest import open_guide
from test_socsim import no_sideways_scroll, tab
from test_socsim_tools import SAL1, SCEN, begin, fast, pane, sx

ROOT = pathlib.Path(__file__).resolve().parent.parent
PHISH, BEA, WEB, NOISY, BRK, SPR, HUNT = (SCEN[k] for k in ("sal-sc-1", "sal-sc-4", "sal-sc-5", "sal-sc-6", "sal-sc-7", "sal-sc-8", "sal-sc-9"))
DS = {d["n"]: d for d in SAL1["domains"]}


def checker():
    sys.path.insert(0, str(ROOT / ".github" / "scripts"))
    import check_site
    return check_site


def parts(p, q, pick):
    base = {"el": 0, "tab": "al", "lq": "", "lr": "all", "up": 0, "own": {}, "sub": {}, "r": {}, "act": [], "sel": ""}
    base.update(pick)
    return p.evaluate("([q,pk])=>window.SOCSIM.parts(q,{ro:[],pick:pk}).map(x=>[x.t,x.ok,x.tool])", [q, base])


def ok_of(p, q, pick, title):
    hit = [x for x in parts(p, q, pick) if x[0] == title]
    assert len(hit) == 1, (title, [x[0] for x in parts(p, q, pick)])
    return hit[0][1]


def blank_r(**kw):
    r = {"c": "", "s": "", "e": "", "t": "", "h": "", "i": {"ip": "", "domain": "", "hash": "", "file": ""}, "a": "", "n": "", "d": 1, "w": "", "v": ""}
    r.update(kw)
    return r


# ---------- data rules ----------
def test_bank_checker_accepts_the_shift_tasks_and_rejects_bad_data():
    cs = checker()
    for q in SCEN.values():
        assert cs.check_new_pbq(q, DS) == [], q["id"]
        assert q.get("vary") == 1
        hunt = (q.get("start") or {}).get("kind") == "hunt"
        for a in q["alerts"]:
            rp = a["ans"].get("rep")
            assert rp, (q["id"], a["id"], "every SAL1 alert has a graded report")
            assert ("when" in rp) == bool(a["ans"]["tp"])
        assert hunt == (q["id"] == "sal-sc-9")
    assert len(NOISY["alerts"]) == 12 and all(a.get("sla") for a in NOISY["alerts"])
    assert HUNT["d"] == "5.0" and not any(a["ans"]["tp"] for a in HUNT["alerts"])
    assert len(json.dumps(SAL1)) < 600 * 1024

    def bad(q, f):
        x = copy.deepcopy(q); f(x)
        return cs.check_new_pbq(x, DS)
    assert bad(PHISH, lambda x: x["alerts"][1]["ans"]["rep"].update(when="09:30:00"))          # a false positive has no start time
    assert bad(PHISH, lambda x: x["alerts"][0]["ans"]["rep"].pop("when"))
    assert bad(PHISH, lambda x: x["alerts"][0]["ans"]["rep"].update(ev=[[e[0], e[1], 1] for e in x["alerts"][0]["ans"]["rep"]["ev"]]))   # all true = nothing to get wrong
    assert bad(NOISY, lambda x: x["alerts"][0].update(sla=5))
    assert bad(BEA, lambda x: x["tools"]["out"].update(kind="essay"))
    assert bad(WEB, lambda x: x["tools"]["out"].update(opts=[o[:2] + [1] for o in x["tools"]["out"]["opts"]]))
    assert bad(HUNT, lambda x: x.update(panes=[p for p in x["panes"] if p != "hunt"], lead="al"))   # a hunt needs its notebook
    assert bad(BRK, lambda x: [i.update(decoy=1) for i in x["tools"]["tl"]["items"][:6]])        # more than 2 decoys


# ---------- graded case report ----------
def test_report_fields_are_in_the_form_saved_and_graded(site):
    q = fast(SPR)
    w, p, _ = begin(site, q)
    tab(p, "al")
    p.click('.ss-ab[data-id="w1"]'); p.click("#ss-p-al [data-take=w1]")
    tab(p, "rp")
    rp = [a for a in q["alerts"] if a["id"] == "w1"][0]["ans"]["rep"]
    assert p.is_visible("#ss-w") and p.locator("#ss-p-rp .ss-ev input[type=checkbox]").count() == len(rp["ev"])
    p.select_option("#ss-c", "tp"); p.select_option("#ss-e", "y")
    p.fill("#ss-w", "9:3")
    p.click(".ss-f button[type=submit]")
    assert "HH:MM" in p.inner_text("#ss-m"), "a bad time is refused before submit"
    p.fill("#ss-w", rp["when"][:5])
    for e in rp["ev"]:
        if e[2]:
            p.check("#ss-p-rp [data-v='%s']" % e[0])
    p.click(".ss-f button[type=submit]")
    r = sx(p)["r"]["w1"]
    assert r["w"] == rp["when"][:5] and sorted(r["v"].split(",")) == sorted(e[0] for e in rp["ev"] if e[2]) and r["d"] == 1
    assert p.locator("#ss-p-rp .ss-ev input:disabled").count() == len(rp["ev"]), "submitted reports are locked"
    nm = [a for a in q["alerts"] if a["id"] == "w1"][0]["name"]
    nm = (nm if len(nm) <= 48 else nm[:46] + "…") + ": "
    good = ",".join(e[0] for e in rp["ev"] if e[2])
    hh, mm = int(rp["when"][:2]), int(rp["when"][3:5])
    near = "%02d:%02d" % divmod(hh * 60 + mm + 2, 60)
    far = "%02d:%02d" % divmod(hh * 60 + mm + 3, 60)
    assert ok_of(p, q, {"r": {"w1": blank_r(w=near)}, "own": {"w1": 1}}, nm + "report: when it started") is True
    assert ok_of(p, q, {"r": {"w1": blank_r(w=far)}, "own": {"w1": 1}}, nm + "report: when it started") is False
    assert ok_of(p, q, {"r": {"w1": blank_r(v=good)}, "own": {"w1": 1}}, nm + "report: supporting evidence") is True
    assert ok_of(p, q, {"r": {"w1": blank_r(v=good + ",e3")}, "own": {"w1": 1}}, nm + "report: supporting evidence") is False
    assert ok_of(p, q, {"r": {"w1": blank_r(v="")}, "own": {"w1": 1}}, nm + "report: supporting evidence") is False
    w3 = [a for a in q["alerts"] if a["id"] == "w3"][0]
    nm3 = (w3["name"] if len(w3["name"]) <= 48 else w3["name"][:46] + "…") + ": report: when it started"
    for t in w3["ans"]["rep"]["when"]:                          # either right time counts
        assert ok_of(p, q, {"r": {"w3": blank_r(w=t[:5])}, "own": {"w3": 1}}, nm3) is True


# ---------- SLA ----------
def test_sla_counts_down_in_the_queue_and_is_graded(site):
    q = fast(NOISY)
    w, p, _ = begin(site, q)
    tab(p, "al")
    b1 = [a for a in q["alerts"] if a["id"] == "b1"][0]
    t0 = p.inner_text('[data-sla="b1"]')
    assert re.fullmatch(r"SLA \d+:\d\d", t0), t0
    p.wait_for_timeout(2200)
    assert p.inner_text('[data-sla="b1"]') != t0, "the SLA clock ticks"
    nm = (b1["name"] if len(b1["name"]) <= 48 else b1["name"][:46] + "…") + ": worked within its SLA"
    assert ok_of(p, q, {"sub": {"b1": b1["sla"] - 5}, "r": {"b1": blank_r()}}, nm) is True
    assert ok_of(p, q, {"sub": {"b1": b1["sla"] + 5}, "r": {"b1": blank_r()}}, nm) is False
    assert ok_of(p, q, {}, nm) is False
    assert [x[2] for x in parts(p, q, {}) if x[0] == nm] == ["Queue and SLAs"]
    late = fast(NOISY); [a.update(sla=60) for a in late["alerts"]]
    w2, p2, _ = begin(site, late, pick={"el": 65})
    tab(p2, "al")
    assert "SLA missed" in p2.inner_text('[data-sla="b1"]') and "out" in p2.get_attribute('[data-sla="b1"]', "class")


# ---------- final outputs ----------
def test_block_list_output(site):
    w, p, _ = begin(site, fast(BEA))
    base = pane(p, "out")
    c = BEA["tools"]["out"]
    for v in c["want"]:
        p.fill("#st-out-in", v.replace(".", "[.]", 1)); p.press("#st-out-in", "Enter")      # defanged input is refanged
    p.fill("#st-out-in", c["want"][0]); p.press("#st-out-in", "Enter")
    assert "already on the list" in p.inner_text(base + " .st-err")
    p.fill("#st-out-in", "two words"); p.press("#st-out-in", "Enter")
    assert "one indicator" in p.inner_text(base + " .st-err")
    st = sx(p)["px"]["out"]
    assert [st["b0"], st["b1"]] == c["want"]
    assert ok_of(p, BEA, {"px": {"out": {"b0": c["want"][0], "b1": c["want"][1]}}}, c["t"]) is True
    assert ok_of(p, BEA, {"px": {"out": {"b0": c["want"][0], "b1": c["want"][1], "b2": c["avoid"][0]}}}, c["t"]) is False
    assert ok_of(p, BEA, {"px": {"out": {"b0": c["want"][0]}}}, c["t"]) is False
    p.click(base + " button[aria-label='Remove %s']" % c["want"][0])
    assert sx(p)["px"]["out"]["b0"] == c["want"][1]


@pytest.mark.parametrize("q", [NOISY, WEB], ids=["handover", "manager"])
def test_pick_list_output(site, q):
    w, p, _ = begin(site, fast(q))
    base = pane(p, "out")
    c = q["tools"]["out"]
    assert c["title"].lower() in p.inner_text(base).lower()
    good = [o[0] for o in c["opts"] if o[2]]
    boxes = p.locator(base + " .st-pick input")
    for k, o in enumerate(c["opts"]):
        if o[2]:
            boxes.nth(k).check()
    assert sorted(sx(p)["px"]["out"]["p"].split(",")) == sorted(good)
    assert ok_of(p, q, {"px": {"out": {"p": ",".join(good)}}}, c["t"]) is True
    bad1 = [o[0] for o in c["opts"] if not o[2]][0]
    assert ok_of(p, q, {"px": {"out": {"p": ",".join(good + [bad1])}}}, c["t"]) is False
    assert ok_of(p, q, {"px": {"out": {"p": ""}}}, c["t"]) is False


# ---------- timeline decoy ----------
def test_timeline_decoy_must_be_left_out(site):
    w, p, _ = begin(site, fast(BRK))
    base = pane(p, "tl")
    c = BRK["tools"]["tl"]
    real = [x["id"] for x in c["items"] if not x.get("decoy")]
    dec = [x for x in c["items"] if x.get("decoy")][0]
    order = ",".join(x["id"] for x in c["items"])
    assert ok_of(p, BRK, {"px": {"tl": {"o": order, "x": dec["id"]}}}, c["t"]) is True
    assert ok_of(p, BRK, {"px": {"tl": {"o": order}}}, c["t"]) is False                       # the decoy was kept in
    assert ok_of(p, BRK, {"px": {"tl": {"o": order, "x": dec["id"] + "," + real[0]}}}, c["t"]) is False
    p.focus(base + " button[aria-label='Not part of this attack: %s']" % dec["t"]); p.keyboard.press("Enter")
    assert sx(p)["px"]["tl"]["x"] == dec["id"] and p.locator(base + " .st-tli.off").count() == 1
    assert p.evaluate("document.activeElement.getAttribute('aria-pressed')") == "true"
    assert "Some steps may not belong" in p.inner_text(base)


# ---------- threat hunt ----------
def test_hunt_opens_on_the_notebook_without_a_true_positive(site):
    w, p, _ = begin(site, fast(HUNT))
    assert "threat hunt: no alert has fired" in p.inner_text(".ss-s-hunt").lower()
    assert p.is_visible("#ss-p-hunt") and HUNT["tools"]["hunt"]["hyp"] in p.inner_text("#ss-p-hunt")
    assert p.evaluate("([q])=>window.SOCSIM.valid(q,{'1.0':1,'2.0':1,'3.0':1,'4.0':1,'5.0':1})", [HUNT]) is True
    x = copy.deepcopy(HUNT); x["start"]["kind"] = "intel"
    assert p.evaluate("([q])=>window.SOCSIM.valid(q,{'5.0':1})", [x]) is False, "without the hunt start, a scenario still needs a true positive"
    p.select_option("#st-ask-hunt-host", "WS-47"); p.select_option("#st-ask-hunt-fake", "path"); p.fill("#st-ask-hunt-dom", "cdn-metrics.test")
    st = sx(p)["px"]["hunt"]
    tools = [x for x in parts(p, HUNT, {"px": {"hunt": st}}) if x[2] == "Hunt notebook"]
    assert len(tools) == 3 and all(t[1] for t in tools)
    base = pane(p, "evtx")
    p.fill("#st-ev-ids", "4698"); p.click(base + " button:has-text('Apply')")
    p.select_option("#st-ev-g", "Computer")
    assert p.locator(base + " .st-box table tbody tr").count() == 6


# ---------- fresh lab values on each attempt ----------
def _run_with(site, sv):
    w = site("desktop", lite=True, service_workers="block")
    p = w.page
    item = {"id": "sal-sc-8", "ro": [], "pick": {"el": 0, "tab": "evtx", "px": {}, "sel": "", "own": {}, "sub": {}, "act": [], "r": {}, "up": 0, "lq": "", "lr": "all"}}
    if sv:
        item["sv"] = sv
    p.evaluate("r=>localStorage.setItem('cgcp.mx.run',JSON.stringify(r))", {"v": 1, "gid": "sal1", "cert": "SAL1", "kind": "full", "src": "bank", "ver": "cur", "title": "Current exam",
                                                                           "items": [item], "i": 0, "dur": 7200, "used": 0, "t": int(time.time() * 1000)})
    open_guide(p, "sal1")
    p.click('#mxp [data-mx="resume"]')
    p.wait_for_selector("#mx-body .ss")
    return p


def test_new_attempts_store_a_seed_and_change_lab_values_consistently(site):
    w = site("desktop", lite=True, service_workers="block")
    p = w.page
    open_guide(p, "sal1")
    p.click('#mxp [data-mx="full"]')
    p.wait_for_selector("#mx[open]")
    run = p.evaluate("JSON.parse(localStorage.getItem('cgcp.mx.run'))")
    sc = [it for it in run["items"] if it["id"].startswith("sal-sc-")]
    assert len(sc) == 5 and all(isinstance(it.get("sv"), int) and it["sv"] > 0 for it in sc)
    assert not any("sv" in it for it in run["items"] if not it["id"].startswith("sal-sc-"))
    def attacker(pg):
        tab(pg, "evtx")
        pg.fill("#st-ev-ids", "4625"); pg.select_option("#st-ev-fk", "IpAddress"); pg.fill("#st-ev-fv", "203.0.113."); pg.click("#ss-p-evtx button:has-text('Apply')")
        pg.select_option("#st-ev-g", "IpAddress")
        rows = pg.locator("#ss-p-evtx .st-box table tbody tr").all_inner_texts()
        return [r.split("\t") for r in rows]
    p0 = _run_with(site, None)
    assert attacker(p0) == [["203.0.113.140", "26"]]
    p1 = _run_with(site, 424242)
    got = attacker(p1)
    assert len(got) == 1 and got[0][1] == "26" and got[0][0] != "203.0.113.140" and got[0][0].startswith("203.0.113."), got
    text1 = p1.inner_text("#mx-body")
    assert "203.0.113.140" not in text1, "the old address is gone everywhere"
    p2 = _run_with(site, 424242)
    assert attacker(p2) == got and p2.inner_text("#mx-body") == text1, "the same seed gives the same values (resume is stable)"
    p3 = _run_with(site, 7)
    assert attacker(p3) != got, "a different attempt gets different values"


# ---------- layout, a11y, keyboard ----------
@pytest.mark.parametrize("device", ["desktop", "iphone13", "small320"])
@pytest.mark.parametrize("q,pn", [(BEA, "out"), (NOISY, "out"), (HUNT, "hunt"), (BRK, "tl")], ids=["block", "handover", "hunt", "decoy"])
def test_new_screens_render_on_every_device(site, q, pn, device):
    w, p, _ = begin(site, fast(q), device=device)
    sel = pane(p, pn)
    assert p.is_visible(sel)
    no_sideways_scroll(p)
    if device != "desktop":
        small = p.evaluate("(s)=>[...document.querySelectorAll(s+' button,'+s+' input:not([type=checkbox]),'+s+' select')].filter(e=>e.offsetParent).map(e=>[e.className||e.id,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<40)", sel)
        assert not small, small


@pytest.mark.parametrize("q,pn", [(BEA, "out"), (WEB, "out"), (HUNT, "hunt"), (SPR, "rp")], ids=["block", "pick", "hunt", "report"])
def test_new_screens_axe_and_no_animation(site, q, pn):
    from test_a11y import _axe, _check
    w, p, _ = begin(site, fast(q))
    if pn == "rp":
        tab(p, "al"); p.click('.ss-ab[data-id="w1"]'); p.click("#ss-p-al [data-take=w1]")
    anim = p.evaluate("(s)=>[...document.querySelectorAll(s+' *')].filter(e=>{var c=getComputedStyle(e);return c.animationName!=='none'||parseFloat(c.transitionDuration)>0}).length", "#ss-p-" + pn)
    assert anim == 0
    bad = [v for v in _axe(p) if v["where"] != ["#mx-tbtn"]]
    _check(bad, "socsim-3b-" + pn)


def test_report_and_outputs_by_keyboard(site):
    w, p, _ = begin(site, fast(PHISH))
    tab(p, "al")
    p.focus('.ss-ab[data-id="p2"]'); p.keyboard.press("Enter")
    p.focus("#ss-p-al [data-take=p2]"); p.keyboard.press("Enter")
    tab(p, "rp")
    p.focus("#ss-p-rp [data-v='e1']"); p.keyboard.press("Space")
    assert sx(p)["r"]["p2"]["v"] == "e1"
    w, p, _ = begin(site, fast(BEA))
    p.focus("#st-out-in"); p.keyboard.type(BEA["tools"]["out"]["want"][0]); p.keyboard.press("Enter")
    assert sx(p)["px"]["out"]["b0"] == BEA["tools"]["out"]["want"][0]
    w, p, _ = begin(site, fast(WEB))
    p.focus("#ss-p-out .st-pick input >> nth=0"); p.keyboard.press("Space")
    assert sx(p)["px"]["out"]["p"] == WEB["tools"]["out"]["opts"][0][0]
