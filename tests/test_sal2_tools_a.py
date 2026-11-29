"""Tier 2 SOC Simulator screens (v2.108, SAL2-A): "fleet" (EDR search across every host, with how often a program ran and
where), "signin" (cloud sign-in logs with filters, per-user locations and an MFA prompt view) and "art" (a forensic
artifact collection per host: tasks, services, Run keys, LSASS access, recent programs, with an optional graded
"mark what doesn't belong" task).

Used in SAL2: sal2-sc-1 leads with Fleet EDR + a timeline with a decoy, sal2-sc-2 with Artifacts + containment, sal2-sc-3
with an Artifacts marking task, sal2-sc-5 with Sign-in logs + a user chat. All four have a graded report on every alert,
SLAs and fresh lab values on every attempt.

Covers: the bank checker (and bad data it must refuse); fleet search, host filter and prevalence; sign-in filters,
locations and MFA counts; artifact views and graded marking; perfect runs; per-attempt values; three devices, axe, no
animation and keyboard use."""
import copy, json, pathlib, re, sys, time

import pytest
from conftest import open_guide
from test_socsim import no_sideways_scroll, tab
from test_sal2_sec1_banks import scen_item
from test_socsim_tools import CORE_INT, ask_answers, facts_of, fast, pane, sx, tool_acts

ROOT = pathlib.Path(__file__).resolve().parent.parent
SAL2 = json.loads((ROOT / "qbank" / "sal2.json").read_text(encoding="utf8"))
SCEN = {q["id"]: q for q in SAL2["q"] if q.get("kind") == "socsim"}
MOVE, CRED, PERS, CLOUD = (SCEN[k] for k in ("sal2-sc-1", "sal2-sc-2", "sal2-sc-3", "sal2-sc-5"))
NEW = [MOVE, CRED, PERS, CLOUD]
DS = {d["n"]: d for d in SAL2["domains"]}


def begin(site, q, device="desktop", pick=None):
    """Open a SAL2 exam holding just this scenario (the SAL2 bank, so its own domains and objectives apply)."""
    w = site(device, lite=True, service_workers="block")
    p = w.page
    bank = copy.deepcopy(SAL2)
    bank["q"] = [q if x["id"] == q["id"] else x for x in bank["q"]]
    p.route("**/qbank/sal2.json", lambda r: r.fulfill(body=json.dumps(bank), content_type="application/json"))
    base = {"el": 0, "tab": CORE_INT.get(q.get("lead", "al"), q.get("lead", "al")), "px": {}, "sel": "", "own": {}, "sub": {}, "act": [], "r": {}, "up": 0, "lq": "", "lr": "all"}
    base.update(pick or {})
    p.evaluate("r=>localStorage.setItem('cgcp.mx.run',JSON.stringify(r))", {"v": 1, "gid": "sal2", "cert": "SAL2", "kind": "full", "src": "bank", "ver": "cur", "title": "Current exam",
                                                                           "items": [{"id": q["id"], "ro": [], "pick": base}], "i": 0, "dur": 9000, "used": 0, "t": int(time.time() * 1000)})
    open_guide(p, "sal2")
    p.click('#mxp [data-mx="resume"]')
    p.wait_for_selector("#mx-body .ss")
    return w, p, None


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


# ---------- data rules ----------
def test_bank_checker_accepts_the_tier2_screens_and_rejects_bad_data():
    cs = checker()
    for q in NEW:
        assert cs.check_new_pbq(q, DS) == [], q["id"]
        assert q.get("vary") == 1 and q["lead"] in q["panes"] and len(q["panes"]) <= 6
        assert q["start"]["kind"] == "page"
        for a in q["alerts"]:
            rp = a["ans"].get("rep")
            assert rp and a.get("sla"), (q["id"], a["id"])
            assert ("when" in rp) == bool(a["ans"]["tp"])
    assert [q["lead"] for q in NEW] == ["fleet", "art", "art", "signin"]
    for q in NEW:                                    # the graded SLA is the one the alert text states
        for a in q["alerts"]:
            m = re.search(r"within (\d+) min", a["desc"])
            assert m and a["sla"] == int(m.group(1)) * 60, (q["id"], a["id"])
    evs = [a["ans"]["rep"]["ev"] for q in NEW for a in q["alerts"]]
    assert len({tuple(e[2] for e in ev) for ev in evs}) >= 5, "true and false statements are not always in the same order"
    t = [len(e[1]) for ev in evs for e in ev if e[2]]; f = [len(e[1]) for ev in evs for e in ev if not e[2]]
    assert abs(sum(t) / len(t) - sum(f) / len(f)) < 10, "true statements are not longer than false ones"
    asks = [a for q in NEW for c in q["tools"].values() for a in c.get("asks", [])]
    pos = [[o[0] for o in a["opts"]].index(a["ans"]) for a in asks]
    assert len(set(pos)) >= 3, "the right option is not always in the same place"
    for a in asks:                                   # and it is never the longest by a clear margin
        ln = sorted((len(o[1]) for o in a["opts"]), reverse=True)
        key = len([o for o in a["opts"] if o[0] == a["ans"]][0][1])
        assert key < ln[0] or key - ln[1] <= 4, (a["id"], ln)
    assert len(json.dumps(SAL2)) < 600 * 1024

    def bad(q, f):
        x = copy.deepcopy(q); f(x)
        return cs.check_new_pbq(x, DS)
    assert bad(MOVE, lambda x: x["tools"]["fleet"]["procs"][0].update(h="NOPE-99"))           # a process on a host that isn't listed
    assert bad(MOVE, lambda x: x["tools"]["fleet"]["procs"][0].update(sha="not-a-hash"))
    assert bad(MOVE, lambda x: x["tools"]["fleet"].update(hosts=x["tools"]["fleet"]["hosts"][:1]))
    assert bad(CLOUD, lambda x: x["tools"]["signin"]["rows"][0].update(res="maybe"))
    assert bad(CLOUD, lambda x: x["tools"]["signin"]["mfa"][0].update(res="sort of"))
    assert bad(PERS, lambda x: x["tools"]["art"]["ans"].append("zz9"))                        # marks an entry that doesn't exist
    assert bad(PERS, lambda x: x["tools"]["art"]["hosts"][0]["cats"].update(prefetch=[]))     # an unknown artifact type
    assert bad(CRED, lambda x: x["tools"]["art"]["hosts"][0]["cats"]["lsass"][0].update(sig="maybe"))


# ---------- fleet EDR ----------
def test_fleet_search_host_filter_and_prevalence(site):
    w, p, _ = begin(site, fast(MOVE))
    base = pane(p, "fleet")
    c = MOVE["tools"]["fleet"]
    p.fill("#st-fl-q", "up"); p.click(base + " .st-filter button[type=submit]")
    assert "at least 3" in p.inner_text(base + " .st-err")
    p.fill("#st-fl-q", "upd8"); p.click(base + " .st-filter button[type=submit]")
    want = [x for x in c["procs"] if "upd8" in (x["img"] + x["cmd"]).lower()]
    assert "%d matches across the fleet" % len(want) in p.inner_text(base)
    db = [x for x in c["procs"] if x.get("fx") == "proc_db"][0]
    p.click(base + " button[aria-label='Open process event %d']" % db["n"])
    det = p.inner_text(base + " .st-det")
    assert "explorer.exe" in det and "This hash ran 2 times on 2 hosts: FS-02, DB-01." in det
    assert sx(p)["px"]["fleet"]["s"] == str(db["n"])
    assert "fleet|proc|%d" % db["n"] in facts_of(p, MOVE)
    p.click(base + " button[aria-label='Show processes on WS-212']")
    assert "on WS-212" in p.inner_text(base + " [role=status]") and p.locator(base + " .st-tab").nth(1).locator("tbody tr").count() == sum(x["h"] == "WS-212" for x in c["procs"])
    st = sx(p)["px"]["fleet"]
    assert st["f"] == "WS-212" and st["q"] == ""
    tools = [x for x in parts(p, MOVE, {"px": {"fleet": ask_answers(MOVE)["fleet"]}}) if x[2] == "Fleet EDR"]
    assert len(tools) == 2 and all(t[1] for t in tools)


# ---------- sign-in logs ----------
def test_signin_filters_locations_and_mfa_counts(site):
    w, p, _ = begin(site, fast(CLOUD))
    base = pane(p, "signin")
    c = CLOUD["tools"]["signin"]
    assert "Showing %d of %d sign-ins." % (len(c["rows"]), len(c["rows"])) in p.inner_text(base)
    p.select_option("#st-si-u", "tbrooks"); p.click(base + " .st-evf button[type=submit]")
    box = p.inner_text(base + " .st-box")
    assert "where tbrooks signs in from" in box.lower() and "Romania · 203.0.113.50" in box
    tb = [r for r in c["rows"] if r["user"] == "tbrooks"]
    assert "Showing %d of" % len(tb) in p.inner_text(base)
    p.select_option("#st-si-u", ""); p.select_option("#st-si-c", "Germany"); p.click(base + " .st-evf button[type=submit]")
    assert all("mwalker" in r for r in p.locator(base + " .st-tab tbody tr").all_inner_texts())
    p.click(base + " .st-bar button:has-text('MFA prompts')")
    p.select_option("#st-si-mu", "tbrooks")
    per = p.locator(base + " .st-box .st-tab tbody tr").all_inner_texts()
    assert len(per) == 1 and per[0].split("\t")[:3] == ["tbrooks", "13", "1"], per
    assert sx(p)["px"]["signin"]["v"] == "m"
    tools = [x for x in parts(p, CLOUD, {"px": {"signin": ask_answers(CLOUD)["signin"]}}) if x[2] == "Sign-in logs"]
    assert len(tools) == 2 and all(t[1] for t in tools)


# ---------- forensic artifacts ----------
def test_artifact_views_and_graded_marking(site):
    w, p, _ = begin(site, fast(PERS))
    base = pane(p, "art")
    c = PERS["tools"]["art"]
    assert c["t"] in p.inner_text(base)
    p.click(base + " [aria-label=Hosts] button:has-text('APP-09')")
    assert "APP-09: 2 entries" in p.inner_text(base + " [role=status]")
    p.click(base + " button[aria-label=\"Doesn't belong: APP-09 OneDriveSyncCheck\"]")
    assert sx(p)["px"]["art"]["m"] == "t4"
    assert p.get_attribute(base + " button[aria-label=\"Doesn't belong: APP-09 OneDriveSyncCheck\"]", "aria-pressed") == "true"
    assert "1 entry marked across all hosts" in p.inner_text(base + " [role=status]")
    p.click(base + " [aria-label=Hosts] button:has-text('WS-422')")
    p.click(base + " [aria-label='Artifact types'] button:has-text('Run keys')")
    assert "art|view|WS-422|run" in facts_of(p, PERS) and "UpdHelper (HKCU)" in p.inner_text(base)
    good = ",".join(c["ans"])
    assert ok_of(p, PERS, {"px": {"art": {"m": good}}}, c["t"]) is True
    assert ok_of(p, PERS, {"px": {"art": {"m": ",".join(c["ans"][:-1])}}}, c["t"]) is False                  # missed one
    assert ok_of(p, PERS, {"px": {"art": {"m": good + ",t3"}}}, c["t"]) is False                              # marked the approved patch task
    assert ok_of(p, PERS, {"px": {"art": {}}}, c["t"]) is False
    w2, p2, _ = begin(site, fast(CRED))
    b2 = pane(p2, "art")
    p2.click(b2 + " [aria-label='Artifact types'] button:has-text('LSASS access')")
    assert "Program that opened LSASS" in p2.inner_text(b2) and "0x1010" in p2.inner_text(b2)


def test_perfect_runs_on_the_remade_scenarios_score_full(site):
    for q in NEW:
        q = fast(q)
        pick = scen_item(q)["pick"]                    # the SAL2 bank test's model answer: tool steps, then "after" re-checks last
        assert pick["px"] == ask_answers(q) and all(a in pick["act"] for a in tool_acts(q))
        w, p, _ = begin(site, q, pick=pick)
        miss = p.evaluate("([q,pick])=>window.SOCSIM.parts(q,{ro:[],pick:Object.assign({tab:'al',lq:'',lr:'all',up:0},pick)}).filter(x=>!x.ok).map(x=>x.t)", [q, pick])
        assert miss == [], (q["id"], miss)
        tools = {x[2] for x in parts(p, q, pick)}
        assert {"Case reports", "Queue and SLAs"} <= tools, (q["id"], tools)
        blank = {"el": 0, "tab": "al", "px": {}, "sel": "", "own": {}, "sub": {}, "act": [], "r": {}, "up": 0, "lq": "", "lr": "all"}
        assert p.evaluate("([q,pick])=>window.SOCSIM.parts(q,{ro:[],pick:pick}).filter(x=>x.ok).length", [q, blank]) == 0


# ---------- fresh lab values ----------
def _run_with(site, sv):
    w = site("desktop", lite=True, service_workers="block")
    p = w.page
    item = {"id": "sal2-sc-1", "ro": [], "pick": {"el": 0, "tab": "fleet", "px": {}, "sel": "", "own": {}, "sub": {}, "act": [], "r": {}, "up": 0, "lq": "", "lr": "all"}}
    if sv:
        item["sv"] = sv
    p.evaluate("r=>localStorage.setItem('cgcp.mx.run',JSON.stringify(r))", {"v": 1, "gid": "sal2", "cert": "SAL2", "kind": "full", "src": "bank", "ver": "cur", "title": "Current exam",
                                                                           "items": [item], "i": 0, "dur": 9000, "used": 0, "t": int(time.time() * 1000)})
    open_guide(p, "sal2")
    p.click('#mxp [data-mx="resume"]')
    p.wait_for_selector("#mx-body .ss")
    return p


def _db_ip(p):
    tab(p, "fleet")
    rows = [r.split("\t") for r in p.locator("#ss-p-fleet .st-tab").first.locator("tbody tr").all_inner_texts()]
    return [r[1] for r in rows if r[0].startswith("DB-")][0]


def test_fleet_values_change_per_attempt_and_stay_consistent(site):
    p0 = _run_with(site, None)
    assert _db_ip(p0) == "10.10.12.30"
    p1 = _run_with(site, 424242)
    ip1 = _db_ip(p1)
    assert ip1 != "10.10.12.30" and ip1.startswith("10.10.12."), ip1
    assert "10.10.12.30" not in p1.inner_text("#mx-body"), "the old address is gone everywhere, VM and SIEM included"
    p2 = _run_with(site, 424242)
    assert _db_ip(p2) == ip1


# ---------- layout, a11y, keyboard ----------
@pytest.mark.parametrize("device", ["desktop", "iphone13", "small320"])
@pytest.mark.parametrize("q,pn", [(MOVE, "fleet"), (CLOUD, "signin"), (PERS, "art")], ids=["fleet", "signin", "art"])
def test_tier2_screens_render_on_every_device(site, q, pn, device):
    w, p, _ = begin(site, fast(q), device=device)
    sel = pane(p, pn)
    assert p.is_visible(sel)
    if pn == "fleet":
        p.fill("#st-fl-q", "upd8"); p.click(sel + " .st-filter button[type=submit]")
    no_sideways_scroll(p)
    if device != "desktop":
        small = p.evaluate("(s)=>[...document.querySelectorAll(s+' button,'+s+' input:not([type=checkbox]),'+s+' select')].filter(e=>e.offsetParent).map(e=>[e.className||e.id,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<40)", sel)
        assert not small, small


@pytest.mark.parametrize("q,pn", [(MOVE, "fleet"), (CLOUD, "signin"), (PERS, "art"), (CRED, "art")], ids=["fleet", "signin", "art-mark", "art"])
def test_tier2_screens_axe_and_no_animation(site, q, pn):
    from test_a11y import _axe, _check
    w, p, _ = begin(site, fast(q))
    if pn == "signin":
        p.click("#ss-p-signin .st-bar button:has-text('MFA prompts')")
    anim = p.evaluate("(s)=>[...document.querySelectorAll(s+' *')].filter(e=>{var c=getComputedStyle(e);return c.animationName!=='none'||parseFloat(c.transitionDuration)>0}).length", "#ss-p-" + pn)
    assert anim == 0
    bad = [v for v in _axe(p) if v["where"] != ["#mx-tbtn"]]
    _check(bad, "socsim-sal2a-" + pn)


def test_tier2_screens_by_keyboard(site):
    w, p, _ = begin(site, fast(MOVE))
    tab(p, "fleet")
    p.focus("#st-fl-q"); p.keyboard.type("svc-adm"); p.keyboard.press("Enter")
    assert sx(p)["px"]["fleet"]["q"] == "svc-adm"
    first = p.locator("#ss-p-fleet button[aria-label^='Open process event']").first
    first.focus(); p.keyboard.press("Enter")
    assert sx(p)["px"]["fleet"]["s"]
    w, p, _ = begin(site, fast(PERS))
    tab(p, "art")
    p.focus("#ss-p-art button[aria-label=\"Doesn't belong: WS-422 OneDriveSyncCheck\"]"); p.keyboard.press("Enter")
    assert sx(p)["px"]["art"]["m"] == "t1"
    assert p.evaluate("document.activeElement.getAttribute('aria-label')") == "Doesn't belong: WS-422 OneDriveSyncCheck", "focus stays on the button"
    w, p, _ = begin(site, fast(CLOUD))
    tab(p, "signin")
    p.focus("#ss-p-signin .st-bar button:has-text('MFA prompts')"); p.keyboard.press("Enter")
    assert p.is_visible("#st-si-mu")
