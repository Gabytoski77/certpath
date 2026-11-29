"""SAL2-B and SEC1 (v2.109): three new SOC Simulator screens and guided mode.

- "dlp" (DLP console): every read, upload, export, mail, print and copy; filter by who and what; a bar chart per time
  bin (with the same numbers as a table) and totals.
- "audit" (Audit log console): an app or cloud audit trail with each role's allowed actions; filter to actions outside
  the user's role.
- "board" (Case board): sort the shift's alerts into columns (one attack / routine) and mark the card to work first.
- guided mode (q.guided = 1, vendor/socsim.js): the scenario's own investigation steps as a checklist that ticks as you go.

Used in SAL2 sc-4 (dlp + block list), sc-6 (board + containment), sc-7 (audit + timeline), and in SEC1 sc-1..sc-4 (guided,
with the phishing inbox, the Linux log shell, the process tree and the firewall dashboard). Every alert in all 7 SAL2
scenarios and the 4 SEC1 SOC scenarios now has a graded report and an SLA.

Covers: the bank checkers (and bad data they must refuse); filters, chart, totals, role flags, board grading, the guided
checklist ticking; perfect runs; three devices, axe, no animation and keyboard use."""
import copy, json, pathlib, re, sys, time

import pytest
from conftest import open_guide
from test_sal2_sec1_banks import scen_item
from test_socsim import no_sideways_scroll, tab
from test_socsim_tools import CORE_INT, ask_answers, facts_of, fast, pane, sx, tool_acts

ROOT = pathlib.Path(__file__).resolve().parent.parent
BANK = {g: json.loads((ROOT / "qbank" / f"{g}.json").read_text(encoding="utf8")) for g in ("sal2", "sec1")}
SCEN = {q["id"]: q for g in BANK for q in BANK[g]["q"] if q.get("kind") == "socsim"}
DLP, BOARD, AUDIT = SCEN["sal2-sc-4"], SCEN["sal2-sc-6"], SCEN["sal2-sc-7"]
PHISH, VPN, TEMP, SCAN = (SCEN["sec1-sc-%d" % i] for i in range(1, 5))
NEW = [DLP, BOARD, AUDIT, PHISH, VPN, TEMP, SCAN]
CFG = {"sal2": ("SAL2", 9000), "sec1": ("SEC1", 5400)}


def gid(q):
    return q["id"].split("-")[0]


def begin(site, q, device="desktop", pick=None):
    """Open an exam of q's own bank holding just this scenario (its own domains and objectives apply)."""
    g = gid(q)
    w = site(device, lite=True, service_workers="block")
    p = w.page
    bank = copy.deepcopy(BANK[g])
    bank["q"] = [q if x["id"] == q["id"] else x for x in bank["q"]]
    p.route("**/qbank/%s.json" % g, lambda r: r.fulfill(body=json.dumps(bank), content_type="application/json"))
    base = {"el": 0, "tab": CORE_INT.get(q.get("lead", "al"), q.get("lead", "al")), "px": {}, "sel": "", "own": {}, "sub": {}, "act": [], "r": {}, "up": 0, "lq": "", "lr": "all"}
    base.update(pick or {})
    p.evaluate("r=>localStorage.setItem('cgcp.mx.run',JSON.stringify(r))", {"v": 1, "gid": g, "cert": CFG[g][0], "kind": "full", "src": "bank", "ver": "cur", "title": "Current exam",
                                                                           "items": [{"id": q["id"], "ro": [], "pick": base}], "i": 0, "dur": CFG[g][1], "used": 0, "t": int(time.time() * 1000)})
    open_guide(p, g)
    p.click('#mxp [data-mx="resume"]')
    p.wait_for_selector("#mx-body .ss")
    return w, p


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
def test_bank_checker_accepts_the_new_screens_and_rejects_bad_data():
    cs = checker()
    ds = {g: {d["n"]: d for d in BANK[g]["domains"]} for g in BANK}
    for q in NEW:
        assert cs.check_new_pbq(q, ds[gid(q)]) == [], q["id"]
        assert q.get("vary") == 1 and q["lead"] in q["panes"] and q["start"]["kind"] == "page"
    for q in SCEN.values():
        if q["id"].startswith(("sal2-", "sec1-")):
            for a in q["alerts"]:
                rp = a["ans"].get("rep")
                assert rp and a.get("sla"), (q["id"], a["id"])
                assert ("when" in rp) == bool(a["ans"]["tp"]) and (rp.get("when") is None or isinstance(rp["when"], list))
                m = re.search(r"within (\d+) min", a["desc"])
                assert m and a["sla"] == int(m.group(1)) * 60, (q["id"], a["id"])
    assert all(q.get("guided") == 1 for q in (PHISH, VPN, TEMP, SCAN))
    for g in BANK:
        assert len(json.dumps(BANK[g])) < 600 * 1024
        evs = [a["ans"]["rep"]["ev"] for q in BANK[g]["q"] if q.get("kind") == "socsim" for a in q["alerts"]]
        assert len({tuple(e[2] for e in ev) for ev in evs}) >= 5, g
        t = [len(e[1]) for ev in evs for e in ev if e[2]]; f = [len(e[1]) for ev in evs for e in ev if not e[2]]
        assert abs(sum(t) / len(t) - sum(f) / len(f)) < 10, g
        assert not [e[1] for ev in evs for e in ev if not e[2] and re.search(r"\blike\b|same way", e[1])], "false lines use no comparison wording"
        asks = [a for q in BANK[g]["q"] if q.get("kind") == "socsim" for c in q.get("tools", {}).values() for a in c.get("asks", []) if "opts" in a]
        assert len({[o[0] for o in a["opts"]].index(a["ans"]) for a in asks}) >= 2, g
        for a in asks:
            ln = sorted((len(o[1]) for o in a["opts"]), reverse=True)
            key = len([o for o in a["opts"] if o[0] == a["ans"]][0][1])
            assert key < ln[0] or key - ln[1] <= 4, (a["id"], ln)

    def bad(q, f):
        x = copy.deepcopy(q); f(x)
        return cs.check_new_pbq(x, ds[gid(q)])
    assert bad(DLP, lambda x: x["tools"]["dlp"]["rows"][0].update(act="teleport"))
    assert bad(DLP, lambda x: x["tools"]["dlp"].update(bin=7))
    assert bad(AUDIT, lambda x: x["tools"]["audit"]["recs"][0].update(role="ghost"))       # a role with no entry in allow
    assert bad(BOARD, lambda x: x["tools"]["board"]["ans"].pop("b4"))                     # a card that isn't placed
    assert bad(BOARD, lambda x: x["tools"]["board"]["first"].update(ans="zz"))
    assert bad(BOARD, lambda x: x["tools"]["board"].update(ans={k: "case" for k in x["tools"]["board"]["ans"]}))
    assert bad(PHISH, lambda x: x.update(guided=2))
    assert bad(PHISH, lambda x: x.update(checks=x["checks"][:1]))


def test_engine_refuses_bad_screen_data(site):
    w, p = begin(site, fast(DLP))
    ds = {d["n"]: 1 for d in BANK["sal2"]["domains"]}
    ok = lambda q: p.evaluate("([q,ds])=>window.SOCSIM.valid(q,ds)", [q, ds])  # noqa: E731
    assert ok(DLP) and ok(BOARD) and ok(AUDIT)
    for q, f in ((DLP, lambda x: x["tools"]["dlp"]["rows"][0].update(unit="GB")),
                 (AUDIT, lambda x: x["tools"]["audit"].update(allow=[])),
                 (BOARD, lambda x: x["tools"]["board"]["cols"].pop()),
                 (BOARD, lambda x: x["tools"]["board"]["cards"][0].update(id="Bad Id"))):
        x = copy.deepcopy(q); f(x)
        assert ok(x) is False


# ---------- DLP console ----------
def test_dlp_filters_chart_and_totals(site):
    w, p = begin(site, fast(DLP))
    base = pane(p, "dlp")
    c = DLP["tools"]["dlp"]
    assert "Showing %d of %d events." % (len(c["rows"]), len(c["rows"])) in p.inner_text(base)
    assert "Pick one action" in p.inner_text(base), "mixed units are not charted together"
    p.select_option("#st-dl-w", "ebrooks"); p.select_option("#st-dl-a", "upload"); p.click(base + " .st-evf button[type=submit]")
    tot = [r.split("\t") for r in p.locator(base + " .st-box", has_text="Totals").locator("tbody tr").all_inner_texts()]
    assert ["ebrooks", "upload", "upload.datavault-s3.test", "1,987 MB"] in tot and ["ebrooks", "upload", "upload.datavault-s3.test", "12 KB"] in tot
    assert "Pick one action" in p.inner_text(base), "MB and KB still mix"
    p.select_option("#st-dl-a", "read"); p.click(base + " .st-evf button[type=submit]")
    bars = p.locator(base + " .st-hist .st-hb").count()
    rows = [r.split("\t") for r in p.locator(base + " .st-box").first.locator("tbody tr").all_inner_texts()]
    assert bars == len(rows) == 4 and sum(int(r[1].replace(",", "")) for r in rows) == 3812
    assert "files per 5 minutes" in p.inner_text(base + " .st-box >> nth=0").lower()
    up = [r for r in c["rows"] if r.get("fx") == "upload"][0]
    p.select_option("#st-dl-a", ""); p.click(base + " .st-evf button[type=submit]")
    p.click(base + " button[aria-label='Open event %d']" % up["n"])
    assert "Upload to a storage domain first seen today" in p.inner_text(base + " .st-det")
    assert "dlp|row|%d" % up["n"] in facts_of(p, DLP)
    assert sx(p)["px"]["dlp"]["w"] == "ebrooks"
    tools = [x for x in parts(p, DLP, {"px": {"dlp": ask_answers(DLP)["dlp"]}}) if x[2] == "DLP console"]
    assert len(tools) == 2 and all(t[1] for t in tools)


# ---------- audit log console ----------
def test_audit_role_flags_and_roles_panel(site):
    w, p = begin(site, fast(AUDIT))
    base = pane(p, "audit")
    c = AUDIT["tools"]["audit"]
    p.check("#st-au-x"); p.click(base + " .st-evf button[type=submit]")
    rows = [r.split("\t") for r in p.locator(base + " .st-tab").nth(1).locator("tbody tr").all_inner_texts()]
    assert {r[2] for r in rows} == {"rhall"} and len(rows) == 4 and "outside their role" in p.inner_text(base + " [role=status]")
    assert "audit|f|||1" in facts_of(p, AUDIT)
    exp = [r for r in c["recs"] if r.get("fx") and "hrexp" in r["fx"]][0]
    p.click(base + " button[aria-label='Open record %d']" % exp["n"])
    assert "No: the role doesn't allow export on personnel_records" in p.inner_text(base + " .st-det")
    assert not p.is_visible("#st-au-roles")
    p.click(base + " button:has-text('Show what each role may do')")
    assert p.is_visible("#st-au-roles") and "nothing in this system" in p.inner_text("#st-au-roles")
    assert p.get_attribute(base + " button:has-text('Show what each role may do')", "aria-expanded") == "true"
    tools = [x for x in parts(p, AUDIT, {"px": {"audit": ask_answers(AUDIT)["audit"]}}) if x[2] == "Audit log console"]
    assert len(tools) == 2 and all(t[1] for t in tools)


# ---------- case board ----------
def test_board_columns_first_card_and_grading(site):
    w, p = begin(site, fast(BOARD))
    base = pane(p, "board")
    c = BOARD["tools"]["board"]
    assert "0 of 7 cards placed" in p.inner_text(base)
    p.select_option("#st-bd-b4", "close")
    p.select_option("#st-bd-b1", "case")
    p.click("#st-bf-b1")
    st = sx(p)["px"]["board"]
    assert sorted(st["a"].split(",")) == ["b1:case", "b4:close"] and st["f"] == "b1"
    assert "2 of 7 cards placed. One card marked to work first." in p.inner_text(base)
    assert p.get_attribute("#st-bf-b1", "aria-pressed") == "true"
    good = ",".join("%s:%s" % kv for kv in c["ans"].items())
    assert ok_of(p, BOARD, {"px": {"board": {"a": good}}}, c["t"]) is True
    assert ok_of(p, BOARD, {"px": {"board": {"a": good.replace("b5:close", "b5:case")}}}, c["t"]) is False
    assert ok_of(p, BOARD, {"px": {"board": {"a": "b1:case"}}}, c["t"]) is False
    assert ok_of(p, BOARD, {"px": {"board": {"f": "b1"}}}, c["first"]["t"]) is True
    assert ok_of(p, BOARD, {"px": {"board": {"f": "b7"}}}, c["first"]["t"]) is False
    assert [x[2] for x in parts(p, BOARD, {}) if x[0] == c["t"]] == ["Case board"]


# ---------- guided mode ----------
def test_guided_steps_tick_as_you_work(site):
    w, p = begin(site, fast(PHISH))
    steps = [c for c in PHISH["checks"] if "lacks" not in c]
    assert "team chat" in p.inner_text(".ss-s-page").lower()
    assert "0 of %d steps done" % len(steps) in p.inner_text("#ss-guide")
    assert p.locator("#ss-guide li").count() == len(steps) and p.locator("#ss-guide li.on").count() == 0
    base = pane(p, "mail")
    p.locator(base + " .st-hd", has_text="Authentication-Results").click()
    assert "1 of %d steps done" % len(steps) in p.inner_text("#ss-guide")
    assert p.locator("#ss-guide li.on").count() == 1 and "(done)" in p.text_content("#ss-guide li.on")
    w, p = begin(site, fast(DLP))
    assert p.locator("#ss-guide").count() == 0, "only guided scenarios show the checklist"


def test_perfect_runs_score_full_on_every_remade_scenario(site):
    for q in NEW:
        q = fast(q)
        pick = scen_item(q)["pick"]
        assert pick["px"] == ask_answers(q) and all(a in pick["act"] for a in tool_acts(q))
        w, p = begin(site, q, pick=pick)
        miss = p.evaluate("([q,pick])=>window.SOCSIM.parts(q,{ro:[],pick:Object.assign({tab:'al',lq:'',lr:'all',up:0},pick)}).filter(x=>!x.ok).map(x=>x.t)", [q, pick])
        assert miss == [], (q["id"], miss)
        blank = {"el": 0, "tab": "al", "px": {}, "sel": "", "own": {}, "sub": {}, "act": [], "r": {}, "up": 0, "lq": "", "lr": "all"}
        assert p.evaluate("([q,pick])=>window.SOCSIM.parts(q,{ro:[],pick:pick}).filter(x=>x.ok).length", [q, blank]) == 0


# ---------- layout, a11y, keyboard ----------
@pytest.mark.parametrize("device", ["desktop", "iphone13", "small320"])
@pytest.mark.parametrize("q,pn", [(DLP, "dlp"), (AUDIT, "audit"), (BOARD, "board"), (SCAN, "fw")], ids=["dlp", "audit", "board", "guided"])
def test_new_screens_render_on_every_device(site, q, pn, device):
    w, p = begin(site, fast(q), device=device)
    sel = pane(p, pn)
    assert p.is_visible(sel)
    if pn == "audit":
        p.click(sel + " button:has-text('Show what each role may do')")
    no_sideways_scroll(p)
    if device != "desktop":
        small = p.evaluate("(s)=>[...document.querySelectorAll(s+' button,'+s+' input:not([type=checkbox]),'+s+' select')].filter(e=>e.offsetParent).map(e=>[e.className||e.id,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<40)", sel)
        assert not small, small


@pytest.mark.parametrize("q,pn", [(DLP, "dlp"), (AUDIT, "audit"), (BOARD, "board"), (PHISH, "mail")], ids=["dlp", "audit", "board", "guided"])
def test_new_screens_axe_and_no_animation(site, q, pn):
    from test_a11y import _axe, _check
    w, p = begin(site, fast(q))
    if pn == "audit":
        p.click("#ss-p-audit button:has-text('Show what each role may do')")
    for s in ("#ss-p-" + pn, "#ss-guide"):
        anim = p.evaluate("(s)=>[...document.querySelectorAll(s+' *')].filter(e=>{var c=getComputedStyle(e);return c.animationName!=='none'||parseFloat(c.transitionDuration)>0}).length", s)
        assert anim == 0, s
    bad = [v for v in _axe(p) if v["where"] != ["#mx-tbtn"]]
    _check(bad, "socsim-sal2b-" + pn)


def test_new_screens_by_keyboard(site):
    w, p = begin(site, fast(BOARD))
    tab(p, "board")
    p.focus("#st-bd-b5"); p.keyboard.press("ArrowDown"); p.keyboard.press("ArrowDown")
    assert sx(p)["px"]["board"]["a"] == "b5:close"
    assert p.evaluate("document.activeElement.id") == "st-bd-b5", "focus stays on the card's column picker"
    p.focus("#st-bf-b1"); p.keyboard.press("Enter")
    assert sx(p)["px"]["board"]["f"] == "b1" and p.evaluate("document.activeElement.id") == "st-bf-b1"
    w, p = begin(site, fast(AUDIT))
    tab(p, "audit")
    p.focus("#st-au-x"); p.keyboard.press("Space")
    p.focus("#ss-p-audit .st-evf button[type=submit]"); p.keyboard.press("Enter")
    assert sx(p)["px"]["audit"]["x"] == "1"
    w, p = begin(site, fast(DLP))
    tab(p, "dlp")
    p.focus("#ss-p-dlp button[aria-label^='Open event']"); p.keyboard.press("Enter")
    assert sx(p)["px"]["dlp"]["o"]
