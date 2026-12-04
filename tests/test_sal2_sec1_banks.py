"""SAL2 and SEC1 practice exams (v2.103): qbank/sal2.json (Tier 2 SOC Simulator scenarios) and qbank/sec1.json (beginner SOC
Simulator + Pentest Lab scenarios). Each attempt draws 20 multiple-choice questions + 5 scenarios, scored 200 + 800, pass 750.
Covers: bank shape and the "different from the real exam" notes, the draw (20 + 5, retakes differ), weighting (a perfect run is
1000 on each bank), the new ATT&CK ids in the SOC Simulator pick list, one SAL2 scenario and one SEC1 scenario of each kind
completed through the keyboard-reachable forms."""
import json, pathlib, time

import pytest
from conftest import open_guide, take_alert
from test_practice import _submit
from test_sal1_bank import perfect_pick as soc_perfect, mcq_item
from test_pt1_bank import perfect_pick as lab_perfect, blank_pick as lab_blank, type_in

ROOT = pathlib.Path(__file__).resolve().parent.parent
BANKS = {g: json.loads((ROOT / "qbank" / f"{g}.json").read_text(encoding="utf8")) for g in ("sal2", "sec1")}
CFG = {"sal2": dict(cert="SAL2", dur=9000, pre="sal2-sc-"), "sec1": dict(cert="SEC1", dur=5400, pre="sec1-sc-")}


def split(g):
    qs = BANKS[g]["q"]
    return [q for q in qs if q.get("t") != "pbq"], [q for q in qs if q.get("t") == "pbq"]


def scen_item(q, perfect=True):
    if q["kind"] == "pentestlab":
        return {"id": q["id"], "ro": [], "pick": lab_perfect(q) if perfect else lab_blank()}
    blank = {"el": 0, "tab": "al", "sel": "", "own": {}, "sub": {}, "act": [], "r": {}, "up": 0, "lq": "", "lr": "all"}
    if not perfect:
        return {"id": q["id"], "ro": [], "pick": blank}
    pick = soc_perfect(q)
    # "do B after A" checks: search again, at the very end, the sources that hold each B
    as_list = lambda v: v if isinstance(v, list) else [v]
    for c in q.get("checks", []):
        if "after" in c:
            want = set(as_list(c["after"]))
            of_idx = {e["i"] for e in q["events"] if set(as_list(c["of"])) & set(as_list(e.get("fx", [])))}
            for i in sorted({e["i"] for e in q["events"] if want & set(as_list(e.get("fx", [])))}, key=lambda i: (i not in of_idx, i)):
                pick["act"].append({"k": "q", "s": f"index={i}\u0001all"})
    assert len(pick["act"]) <= 110, q["id"]
    return {"id": q["id"], "ro": [], "pick": pick}


def resume(site, g, items):
    w = site("desktop", lite=True, service_workers="block")
    p = w.page
    run = {"v": 1, "gid": g, "cert": CFG[g]["cert"], "kind": "full", "src": "bank", "ver": "cur", "title": "Current exam",
           "items": items, "i": 0, "dur": CFG[g]["dur"], "used": 0, "t": int(time.time() * 1000)}
    p.evaluate("r=>localStorage.setItem('cgcp.mx.run',JSON.stringify(r))", run)
    open_guide(p, g)
    p.click('#mxp [data-mx="resume"]')
    p.wait_for_selector("#mx[open]")
    return p


def score_of(p, g):
    p.click('#mx button:has-text("Review")')
    p.click("#mx-submit")
    _submit(p)
    p.wait_for_selector("#mx-body .mx-res, #mx-body .mx-list", state="attached")
    return p.evaluate(f"JSON.parse(localStorage.getItem('cgcp.mx.{g}'))[0]")


@pytest.mark.parametrize("g", ["sal2", "sec1"])
def test_bank_shape_and_notes(g):
    mcq, scen = split(g)
    b = BANKS[g]
    assert b["format"]["n"] == 25 and b["format"]["pbq"] == 5 and b["format"]["pts"] == {"mcq": 200, "pbq": 800, "pass": 750}
    assert len(scen) == 7 and 57 <= len(mcq) <= 66, (len(scen), len(mcq))
    note = b["note"].lower()
    assert "not real exam questions" in note and "no multiple choice" in note
    guide = (ROOT / "guides" / f"{g}.json").read_text(encoding="utf8")
    assert f"qbank/{g}.json" in guide and "real exam" in guide.lower()
    if g == "sal2":
        assert "12 multi-stage" in note and all(q["kind"] == "socsim" and 5 <= len(q["alerts"]) <= 8 for q in scen)
    else:
        kinds = sorted(q["kind"] for q in scen)
        assert kinds == ["pentestlab"] * 3 + ["socsim"] * 4, kinds
        assert all(q["minutes"] <= 15 for q in scen)


def test_new_attack_ids_are_in_the_pick_list():
    src = (ROOT / "vendor" / "socsim.js").read_text(encoding="utf8")
    for t in ("T1558.003", "T1621", "T1114.003", "T1078.004", "T1550.002", "T1530", "T1560.001", "T1489", "T1039"):
        assert f'"{t}"' in src, t


@pytest.mark.parametrize("g", ["sal2", "sec1"])
def test_full_exam_draws_20_questions_and_5_scenarios_and_retakes_differ(site, g):
    w = site("desktop", lite=True, service_workers="block")
    p = w.page
    open_guide(p, g)
    draws = []
    for _ in range(3):
        p.click('#mxp [data-mx="full"]')
        p.wait_for_selector("#mx[open]")
        run = p.evaluate("JSON.parse(localStorage.getItem('cgcp.mx.run'))")
        ids = [it["id"] for it in run["items"]]
        assert len(ids) == 25 and len(set(ids)) == 25 and run["dur"] == CFG[g]["dur"]
        assert sum(i.startswith(CFG[g]["pre"]) for i in ids) == 5
        draws.append(set(ids))
        p.evaluate("localStorage.removeItem('cgcp.mx.run')")
        p.reload()
        open_guide(p, g)
    assert len({frozenset(d) for d in draws}) > 1, "three attempts drew the same 25 items"


@pytest.mark.parametrize("g", ["sal2", "sec1"])
@pytest.mark.parametrize("name,mcq_right,scen_perfect,pts", [
    ("perfect", True, True, 1000), ("scenarios only", False, True, 800), ("questions only", True, False, 200), ("blank", False, False, 0)])
def test_weighting_and_pass_mark(site, g, name, mcq_right, scen_perfect, pts):
    mcq, scen = split(g)
    # for SEC1 use a mix of both scenario kinds: 3 SOC + 2 labs
    pick = scen[:5] if g == "sal2" else [q for q in scen if q["kind"] == "socsim"][:3] + [q for q in scen if q["kind"] == "pentestlab"][:2]
    p = resume(site, g, [mcq_item(q, mcq_right) for q in mcq[:20]] + [scen_item(q, scen_perfect) for q in pick])
    rec = score_of(p, g)
    assert rec["pts"] == pts and rec["pass"] == 750 and rec["top"] == 1000, rec
    low = p.inner_text("#mx-body").lower()
    assert f"{pts} of 1000 points (pass 750)" in low
    assert ("reached the pass mark" in low or "above the pass mark" in low) == (pts >= 750)
    if name == "perfect":
        assert rec["s"] == 25


@pytest.mark.parametrize("g", ["sal2", "sec1"])
def test_every_scenario_scores_full_marks_from_its_answer_key(site, g):
    mcq, scen = split(g)
    for group in (scen[:5], scen[2:]):
        p = resume(site, g, [mcq_item(q, False) for q in mcq[:20]] + [scen_item(q) for q in group])
        assert score_of(p, g)["pts"] == 800, [q["id"] for q in group]


def _complete_soc_by_keyboard(site, g, q):
    w = site("desktop", lite=True, service_workers="block")
    p = w.page
    p.clock.install()
    p.evaluate("r=>localStorage.setItem('cgcp.mx.run',JSON.stringify(r))", {
        "v": 1, "gid": g, "cert": CFG[g]["cert"], "kind": "full", "src": "bank", "ver": "cur", "title": "Current exam",
        "items": [scen_item(q, False)], "i": 0, "dur": CFG[g]["dur"], "used": 0, "t": int(time.time() * 1000)})
    open_guide(p, g)
    p.click('#mxp [data-mx="resume"]')
    p.wait_for_selector("#mx-body .ss")
    # v2.113 CI: the fake clock still runs in real time, so on a slow runner a timed alert could arrive and redraw the
    # queue between focusing "Take this alert" and pressing Enter. Freeze it: only run_for() below moves time.
    p.clock.pause_at(p.evaluate("Date.now()") + 1)
    dyn = [a for a in q["alerts"] if a.get("after") or a.get("at")]
    for a in dyn:
        assert p.locator(f'.ss-ab[data-id="{a["id"]}"]').count() == 0, a["id"] + " is in the queue too early"
    done = set()
    while len(done) < len(q["alerts"]):
        a = next(x for x in q["alerts"] if x["id"] not in done and (not x.get("after") or x["after"] in done))
        if a in dyn:
            p.clock.run_for((a.get("at") or 0) * 1000 + 2000)
            p.wait_for_selector(f'.ss-ab[data-id="{a["id"]}"]', timeout=8000)
        take_alert(p, a["id"])   # retries if a queue redraw ate the key press (CI flake)
        an = a["ans"]
        p.select_option("#ss-c", "tp" if an["tp"] else "fp")
        p.select_option("#ss-e", "y" if an["esc"].get("v", an["tp"]) else "n")
        if an["tp"]:
            p.select_option("#ss-s", an["sev"]["v"]); p.select_option("#ss-a", an["act"]["v"]); p.select_option("#ss-t", an["tech"]["v"])
            h = an["host"]["v"]; p.fill("#ss-h", h[0] if isinstance(h, list) else h)
            for k in ("ip", "domain", "hash", "file"):
                v = " ".join(c["v"] for c in an.get("iocs", []) if c["k"] == k and c.get("need", 1))
                if v:
                    p.fill(f"[data-i={k}]", v)
        p.focus(".ss-f button[type=submit]"); p.keyboard.press("Enter")
        assert "Closed" in p.inner_text("#ss-p-al") or "Escalated" in p.inner_text("#ss-p-al")
        done.add(a["id"])
    rec = score_of(p, g)
    assert 0 < rec["s"] < 1   # every case report is right; the tool checks are not, nothing was searched


@pytest.mark.parametrize("g", ["sal2", "sec1"])
def test_one_soc_scenario_is_completable_by_keyboard(site, g):
    _, scen = split(g)
    _complete_soc_by_keyboard(site, g, next(q for q in scen if q["kind"] == "socsim"))


def test_sec1_pentest_lab_is_completable_by_keyboard_and_scores_full_marks(site):
    """sec1-sc-5 (scan one host): type the three Nmap commands, collect the flag, add the findings, submit."""
    q = next(x for x in BANKS["sec1"]["q"] if x["id"] == "sec1-sc-5")
    p = resume(site, "sec1", [{"id": q["id"], "ro": [], "pick": lab_blank()}])
    p.wait_for_selector("#mx-body .pl")
    for cmd in ("nmap 10.10.51.10", "nmap -sV 10.10.51.10", "nmap -sC 10.10.51.10", "nmap -p- 10.10.51.10"):
        type_in(p, "tm", cmd)
    if p.is_visible("#pl-t-lt"):
        p.focus("#pl-t-lt"); p.keyboard.press("Enter")
    loot = p.inner_text("#pl-p-lt")
    for l in q["loot"]:
        if l["k"] == "flag":
            assert l["v"] in loot, l["v"]
    if p.is_visible("#pl-t-rp"):
        p.focus("#pl-t-rp"); p.keyboard.press("Enter")
    for f in q["findings"]:
        p.focus("#pl-add"); p.keyboard.press("Enter")
        row = p.locator(".pl-fnd").last
        row.locator('[data-f="t"]').select_option(f["title"])
        row.locator('[data-f="h"]').select_option(f["host"])
        row.locator('[data-f="s"]').select_option(f["sev"])
        for e in f["ev"]:
            row.locator('[data-e="%s"]' % e).check()
        row.locator('[data-f="r"]').select_option(f["rem"])
    p.focus("#pl-sub"); p.keyboard.press("Enter")
    p.wait_for_function("()=>JSON.parse(localStorage.getItem('cgcp.mx.run')).items[0].pick.sub===1")
    _submit(p)
    p.wait_for_selector("#mx-body .mx-res, #mx-body .mx-list", state="attached")
    assert p.evaluate("JSON.parse(localStorage.getItem('cgcp.mx.sec1'))[0]")["s"] == 1
