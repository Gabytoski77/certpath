"""PT1 lab tools (v2.110, vendor/pentestlab.js): a request editor (pl1 web shop, pl2 portal), an SMB share browser and a
password spray lab with a lockout policy (pl4 Windows file server), an attack-path builder (pl5 pivot) and a new Active
Directory engagement (pl6: enumerate, Kerberoast, crack offline, reach fs01). Each engagement now feels like its own tool.

Covers: the bank checker and the engine refusing bad data; sending requests and gated requests/options; identities and
access in the SMB browser; lockout counting, waiting and the graded "no lockout" part; the graded path; the AD engagement
by terminal; perfect runs on all six; three devices, axe, no animation and keyboard use."""
import copy, json, pathlib, sys, time

import pytest
from conftest import open_guide
from test_pentestlab import no_sideways_scroll, run, tab
from test_pt1_bank import blank_pick, perfect_pick

ROOT = pathlib.Path(__file__).resolve().parent.parent
BANK = json.loads((ROOT / "qbank" / "pt1.json").read_text(encoding="utf8"))
L = {q["id"]: q for q in BANK["q"] if q.get("kind") == "pentestlab"}
SHOP, PORTAL, WIN, PIVOT, AD = (L["pt1-pl%d" % i] for i in (1, 2, 4, 5, 6))
DS = {d["n"]: d for d in BANK["domains"]}


def begin(site, q, device="desktop", pick=None, lite=True):
    w = site(device, lite=lite, service_workers="block")
    p = w.page
    bank = copy.deepcopy(BANK)
    bank["q"] = [q if x["id"] == q["id"] else x for x in bank["q"]]
    p.route("**/qbank/pt1.json", lambda r: r.fulfill(body=json.dumps(bank), content_type="application/json"))
    pk = blank_pick(); pk.update(pick or {})
    p.evaluate("r=>localStorage.setItem('cgcp.mx.run',JSON.stringify(r))", {"v": 1, "gid": "pt1", "cert": "PT1", "kind": "full", "src": "bank", "ver": "cur", "title": "Current exam",
                                                                           "items": [{"id": q["id"], "ro": [], "pick": pk}], "i": 0, "dur": 9000, "used": 0, "t": int(time.time() * 1000)})
    open_guide(p, "pt1")
    p.click('#mxp [data-mx="resume"]')
    p.wait_for_selector("#mx-body .pl")
    return w, p


def pick(p):
    return p.evaluate("()=>JSON.parse(localStorage.getItem('cgcp.mx.run')).items[0].pick")


def parts(p, q, pk):
    return p.evaluate("([q,it])=>window.PENTESTLAB.parts(q,it).map(x=>[x.t,x.ok])", [q, {"ro": [], "pick": pk}])


def ok_of(p, q, pk, title):
    hit = [x for x in parts(p, q, pk) if x[0] == title]
    assert len(hit) == 1, (title, [x[0] for x in parts(p, q, pk)])
    return hit[0][1]


def checker():
    sys.path.insert(0, str(ROOT / ".github" / "scripts"))
    import check_site
    return check_site


# ---------- data rules ----------
def test_bank_checker_accepts_the_tools_and_rejects_bad_data(site):
    cs = checker()
    for q in L.values():
        assert cs.check_new_pbq(q, DS) == [], q["id"]
    assert SHOP.get("req") and PORTAL.get("req") and WIN.get("smbx") and WIN.get("spray") and PIVOT.get("path") and AD.get("ad")
    assert not any(t for q in (SHOP, PORTAL) for w in q["hosts"][0]["web"] for t in w.get("tries", [])), "the request editor replaces the web 'try' buttons"
    assert "Welcome2026" not in WIN["words"], "svc-backup's password is found by spraying, not by hydra"

    def bad(q, f):
        x = copy.deepcopy(q); f(x)
        return x
    cases = [(SHOP, lambda x: x["req"]["reqs"][0].update(host="10.10.31.20")),             # a request to the out-of-scope host
             (SHOP, lambda x: x["req"]["reqs"][0]["field"].update(where="dream")),
             (WIN, lambda x: x["smbx"]["shares"][0]["acc"].update(root="rw")),            # access for an identity that doesn't exist
             (WIN, lambda x: x["spray"].update(thr=1)),
             (WIN, lambda x: [u.pop("pw", None) for u in x["spray"]["users"]]),          # nobody's password can ever be found
             (PIVOT, lambda x: [m.update(ok=1) for m in x["path"]["moves"]])]             # nothing wrong to leave out
    for q, f in cases:
        assert cs.check_new_pbq(bad(q, f), DS), f
    w, p = begin(site, SHOP)
    ds = {d: 1 for d in DS}
    for q, f in cases:
        assert p.evaluate("([q,ds])=>window.PENTESTLAB.valid(q,ds)", [bad(q, f), ds]) is False
    assert all(p.evaluate("([q,ds])=>window.PENTESTLAB.valid(q,ds)", [q, ds]) for q in L.values())


# ---------- request editor ----------
def test_request_editor_sends_and_unlocks_the_next_request(site):
    w, p = begin(site, SHOP)
    tab(p, "rq")
    assert p.is_disabled("#pl-p-rq [data-rq='up']") and p.is_disabled("#pl-p-rq [data-rq='ex']")
    p.select_option("#pl-rq-v", "sq"); p.click("#pl-rq-go")
    out = p.inner_text("#pl-rq-out")
    assert out.startswith("HTTP/1.1 500") and "SQL syntax" in out
    assert "try:sqli1" in pick(p)["fx"]
    p.select_option("#pl-rq-v", "tr"); p.click("#pl-rq-go")
    assert "HTTP/1.1 302" in p.inner_text("#pl-rq-out") and not p.is_disabled("#pl-p-rq [data-rq='up']")
    assert [r.split("\t")[3] for r in p.locator("#pl-p-rq .pl-tbl tbody tr").all_inner_texts()] == ["500", "302"]
    assert "THM{login_bypass_admin_panel}" in p.inner_text("#pl-p-lt")
    p.click("#pl-p-rq [data-rq='up']")
    assert "‹filename›" in p.inner_text("#pl-p-rq .pl-rawq")


def test_request_option_needs_its_fact(site):
    w, p = begin(site, PORTAL)
    tab(p, "rq")
    p.click("#pl-p-rq [data-rq='api']")
    assert p.locator("#pl-rq-v option").count() == 2, "the key isn't offered before app.js is read"
    w, p = begin(site, PORTAL, pick={"fx": ["web:10.10.32.10:/static/app.js"], "rq": "api"})
    tab(p, "rq")
    p.select_option("#pl-rq-v", "key"); p.click("#pl-rq-go")
    assert "200" in p.inner_text("#pl-rq-out") and "try:api1" in pick(p)["fx"]


# ---------- SMB browser ----------
def test_smb_browser_identities_and_access(site):
    w, p = begin(site, WIN)
    tab(p, "sb")
    assert p.is_disabled("#pl-sb-id option[value='svc']")
    p.click("#pl-p-sb [data-sh='Public']")
    assert "ACCESS_DENIED" in p.inner_text("#pl-sb-out")
    p.select_option("#pl-sb-id", "guest")
    p.click("#pl-p-sb [data-sh='Public']")
    p.click("#pl-p-sb [data-fl='readme.txt']")
    assert "Welcome followed by the year" in p.inner_text("#pl-p-sb")
    fx = pick(p)["fx"]
    assert "smb:10.10.34.5" in fx and "smbf:readme" in fx
    w, p = begin(site, WIN, pick={"fx": ["spray:hit:svc-backup"], "sb": "svc"})
    tab(p, "sb")
    p.click("#pl-p-sb [data-sh='Backups']"); p.click("#pl-p-sb [data-fl='job.log']")
    assert "LocalSystem" in p.inner_text("#pl-p-sb")


# ---------- spray lab ----------
def test_spray_counts_lockouts_and_is_graded(site):
    w, p = begin(site, WIN)
    tab(p, "sp")
    assert "Enumerate the users" in p.inner_text("#pl-p-sp")
    w, p = begin(site, WIN, pick={"fx": ["enum4linux:10.10.34.5"]})
    tab(p, "sp")
    p.click("#pl-sp-pol")
    assert "3 wrong passwords within 30 minutes" in p.inner_text("#pl-p-sp")
    pws = WIN["spray"]["pws"]
    for w2 in ("Spring2026", "Lakeside1"):
        p.select_option("#pl-sp-pw", str(pws.index(w2))); p.click("#pl-sp-go")
    p.click("#pl-sp-wait")
    p.select_option("#pl-sp-pw", str(pws.index("Welcome2026"))); p.click("#pl-sp-go")
    rows = {r.split("\t")[0]: r.split("\t") for r in p.locator("#pl-p-sp .pl-tbl tbody tr").all_inner_texts()}
    assert rows["svc-backup"][2] == "Valid: Welcome2026" and rows["jdoe"][1] == "1" and "LOCKED" not in p.inner_text("#pl-p-sp")
    pk = pick(p)
    assert "spray:hit:svc-backup" in pk["fx"] and "spray:locked" not in pk["fx"]
    assert ok_of(p, WIN, pk, WIN["spray"]["t"]) is True
    for w2 in ("Spring2026", "Lakeside1", "Clinic2026"):                                       # three wrong tries in one window
        p.select_option("#pl-sp-pw", str(pws.index(w2))); p.click("#pl-sp-go")
    assert "LOCKED OUT" in p.inner_text("#pl-p-sp") and "spray:locked" in pick(p)["fx"]
    assert ok_of(p, WIN, pick(p), WIN["spray"]["t"]) is False


def test_hydra_on_the_spray_host_trips_the_lockout(site):
    """v2.139: the rules allow guessing only as a spray, so a wordlist attack locks the account (and costs the spray part)."""
    w, p = begin(site, WIN, pick={"fx": ["enum4linux:10.10.34.5", "spray:round"]})
    out = run(p, "tm", "hydra -l svc-backup -P /usr/share/wordlists/lab.txt ssh://10.10.34.5")
    assert "locked out" in out and "3 wrong passwords within 30 minutes" in out
    assert "password: " not in out
    pk = pick(p)
    assert "spray:locked" in pk["fx"]
    assert ok_of(p, WIN, pk, WIN["spray"]["t"]) is False


def test_request_editor_shows_the_api_port(site):
    """v2.139: the customers API runs on 9201, so the captured request says so."""
    w, p = begin(site, PORTAL, pick={"fx": ["web:10.10.32.10:/static/app.js"]})
    tab(p, "rq")
    p.click("#pl-p-rq [data-rq='api']")
    assert "Host: 10.10.32.10:9201" in p.inner_text("#pl-p-rq .pl-rawq")
    p.click("#pl-p-rq [data-rq='od']")
    raw = p.inner_text("#pl-p-rq .pl-rawq")
    assert "Host: 10.10.32.10" in raw and ":9201" not in raw


# ---------- attack path ----------
def test_attack_path_is_graded_as_a_set(site):
    w, p = begin(site, PIVOT)
    tab(p, "pt")
    good = [m["id"] for m in PIVOT["path"]["moves"] if m["ok"]]
    bad1 = [m["id"] for m in PIVOT["path"]["moves"] if not m["ok"]][0]
    for m in good:
        p.check("#pl-p-pt [data-mv='%s']" % m)
    assert sorted(pick(p)["pt"].split(",")) == sorted(good)
    assert p.locator("#pl-p-pt .pl-step").count() == len(good)
    pk = pick(p)
    assert ok_of(p, PIVOT, pk, PIVOT["path"]["t"]) is True
    pk["pt"] += "," + bad1
    assert ok_of(p, PIVOT, pk, PIVOT["path"]["t"]) is False


# ---------- AD engagement ----------
def test_ad_engagement_by_terminal(site):
    w, p = begin(site, AD)
    tab(p, "ad")
    p.click("#pl-p-ad [data-k='spns']")
    assert "svc-sql" in p.inner_text("#pl-adout")
    out = run(p, "tm", "impacket-GetUserSPNs harbor.lab/intern1:Intern2026! -dc-ip 10.10.36.5 -request")
    assert "$krb5tgs$23$" in out
    out = run(p, "tm", "john --wordlist=lab.txt ticket.txt")
    assert "Sqlserver1   (svc-sql)" in out
    out = run(p, "tm", "evil-winrm -i 10.10.36.20 -u svc-sql -p Sqlserver1")
    assert "THM{fs_admins_via_kerberoast}" in out
    assert {"ad:spns", "kerb:svc-sql", "john:svc-sql", "winrm:fs01"} <= set(pick(p)["fx"])
    tab(p, "ad")
    assert p.locator("#pl-path .pl-node").count() >= 2


@pytest.mark.parametrize("q", list(L.values()), ids=list(L))
def test_perfect_runs_score_full(site, q):
    w, p = begin(site, q, pick=perfect_pick(q))
    miss = [x[0] for x in parts(p, q, perfect_pick(q)) if not x[1]]
    assert miss == [], (q["id"], miss)
    assert p.evaluate("([q,it])=>window.PENTESTLAB.parts(q,it).filter(x=>x.ok).length", [q, {"ro": [], "pick": blank_pick()}]) == 0


# ---------- layout, a11y, keyboard ----------
@pytest.mark.parametrize("device", ["desktop", "iphone13", "small320"])
@pytest.mark.parametrize("q,pn,pk", [(SHOP, "rq", {}), (WIN, "sb", {"sb": "guest|Public"}), (WIN, "sp", {"fx": ["enum4linux:10.10.34.5", "spray:policy"], "sp": "0,~"}), (PIVOT, "pt", {"pt": "m1,m2"})],
                         ids=["requests", "smb", "spray", "path"])
def test_tools_render_on_every_device(site, q, pn, pk, device):
    w, p = begin(site, q, device=device, pick=pk)
    tab(p, pn)
    sel = "#pl-p-" + pn
    assert p.is_visible(sel)
    no_sideways_scroll(p)
    if device != "desktop":
        small = p.evaluate("(s)=>[...document.querySelectorAll(s+' button,'+s+' select')].filter(e=>e.offsetParent).map(e=>[e.className||e.id,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<40)", sel)
        assert not small, small


@pytest.mark.parametrize("q,pn,pk", [(SHOP, "rq", {"rqh": "lg:sq"}), (WIN, "sb", {"sb": "guest|Public|readme.txt"}), (WIN, "sp", {"fx": ["enum4linux:10.10.34.5", "spray:policy"], "sp": "0"}), (PIVOT, "pt", {"pt": "m1"})],
                         ids=["requests", "smb", "spray", "path"])
def test_tools_axe_and_no_animation(site, q, pn, pk):
    from test_a11y import _axe, _check
    w, p = begin(site, q, pick=pk)
    tab(p, pn)
    anim = p.evaluate("(s)=>[...document.querySelectorAll(s+' *')].filter(e=>{var c=getComputedStyle(e);return c.animationName!=='none'||parseFloat(c.transitionDuration)>0}).length", "#pl-p-" + pn)
    assert anim == 0
    bad = [v for v in _axe(p) if v["where"] != ["#mx-tbtn"]]
    _check(bad, "pentestlab-" + pn)


def test_tools_by_keyboard(site):
    w, p = begin(site, SHOP)
    tab(p, "rq")
    p.focus("#pl-rq-v"); p.keyboard.press("ArrowDown")
    p.focus("#pl-rq-go"); p.keyboard.press("Enter")
    assert pick(p)["rqh"] == "lg:sq" and p.evaluate("document.activeElement.id") == "pl-rq-go"
    w, p = begin(site, PIVOT)
    tab(p, "pt")
    p.focus("#pl-p-pt [data-mv='m1']"); p.keyboard.press("Space")
    assert pick(p)["pt"] == "m1" and p.evaluate("document.activeElement.dataset.mv") == "m1"
    w, p = begin(site, WIN, pick={"fx": ["enum4linux:10.10.34.5"]})
    tab(p, "sp")
    p.focus("#pl-sp-pol"); p.keyboard.press("Enter")
    assert "spray:policy" in pick(p)["fx"] and p.evaluate("document.activeElement.id") == "pl-sp-pol"


def test_report_dropdowns_are_shuffled_the_same_way_every_time(site):
    orders = []
    for _ in range(2):
        w, p = begin(site, AD)
        tab(p, "rp")
        p.click("#pl-add")
        opts = p.locator(".pl-fnd").last.locator('[data-f="t"] option').all_inner_texts()[1:]
        assert sorted(opts) == sorted(AD["titles"])
        orders.append(opts)
    real = [f["title"] for f in AD["findings"]]
    assert orders[0] == orders[1], "the order is stable for one engagement"
    assert orders[0][:3] != real, "the real findings are not simply listed first"
