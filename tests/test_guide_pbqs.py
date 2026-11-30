"""v2.112 (CompTIA), v2.113 (ISC2), v2.114 (Cisco), v2.117 (LPI, AWS, Azure) and v2.118 (TryHackMe, single-screen SOC
Simulator / Pentest Lab items): the study guides' "PBQ practice" uses the new PBQ types (the same engines as the practice exams).

Every one of those guides holds exactly 2 new-style PBQs, LPIC-1 4 (one pair per exam; check_site.py enforces the data). Here, in the page: both open,
Check scores and explains every part, Reset starts over, nothing old-style (table/match) is left, and the section fits a
phone and a Coast Guard laptop screen without sideways scrolling. One PBQ is finished with the mouse only, as on a CG PC
where typing is blocked."""
import json, pathlib, sys

import pytest

from conftest import DEVICES
from test_dropdowns import _click, _pk_open

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / ".github" / "scripts"))
import check_site  # noqa: E402

DEVICES.setdefault("cglaptop", dict(viewport={"width": 1093, "height": 520}, device_scale_factor=1.25))
IDX = check_site.inline_guides((ROOT / "index.html").read_text(encoding="utf8"))
GUIDES = [(n, IDX[n]["id"]) for n in check_site.NEW_STYLE_GUIDES]


def open_pbqs(site, gid, device="desktop"):
    w = site(device, path="#guide/%s/pbqs" % gid)
    p = w.page
    p.wait_for_selector("#g-pbqv .px", timeout=20000)
    return w, p


@pytest.mark.parametrize("name,gid", GUIDES)
def test_both_guide_pbqs_open_check_and_reset(site, name, gid):
    n = check_site.GUIDE_PBQ_COUNT.get(name, 2)
    w, p = open_pbqs(site, gid)
    assert p.locator("#g-ptabs [data-p]").count() == n, name + ": the guide must offer exactly %d PBQs" % n
    for k in range(n):
        p.click('#g-ptabs [data-p="%d"]' % k)
        p.wait_for_selector("#g-pbqv .px")
        assert p.locator("#g-pbqv .g-ftab, #g-pbqv .g-logs").count() == 0, name + ": an old-style PBQ is still there"
        p.click('#g-pbqv [data-pa="check"]')
        assert "Nothing answered yet" in p.inner_text("#g-pmsg")
        assert p.locator("#g-prev li").count() >= 2, name + ": Check must list every part with its answer and why"
        assert p.is_visible("#g-prev")
        p.click('#g-pbqv [data-pa="reset"]')
        p.wait_for_selector("#g-pbqv .px")
        assert not p.is_visible("#g-prev")


@pytest.mark.parametrize("device", ["iphone13", "cglaptop"])
@pytest.mark.parametrize("name,gid", GUIDES[:4] + [g for g in GUIDES if g[0] in ("LPIC-1", "Azure Administrator")] + GUIDES[-2:])
def test_guide_pbqs_fit_phone_and_cg_laptop(site, name, gid, device):
    w, p = open_pbqs(site, gid, device)
    for k in range(check_site.GUIDE_PBQ_COUNT.get(name, 2)):
        p.click('#g-ptabs [data-p="%d"]' % k)
        p.wait_for_selector("#g-pbqv .px")
        p.wait_for_timeout(300)
        assert p.evaluate("()=>{const b=document.getElementById('g-pbqv');return b.scrollWidth<=b.clientWidth+1}"), name + ": the PBQ scrolls sideways"


def test_term_guide_pbq_works_by_mouse_only(site):
    gid = next(g for n, g in GUIDES if any(q.get("kind") == "term" for q in json.loads((ROOT / "guides" / (g + ".json")).read_text(encoding="utf8"))["pbqs"]))
    pbqs = json.loads((ROOT / "guides" / (gid + ".json")).read_text(encoding="utf8"))["pbqs"]
    k = next(i for i, q in enumerate(pbqs) if q["kind"] == "term")
    w, p = open_pbqs(site, gid)
    p.click('#g-ptabs [data-p="%d"]' % k)
    p.wait_for_selector("#g-pbqv .px-rsel")
    p.evaluate("()=>document.querySelectorAll('#g-pbqv input').forEach(e=>e.readOnly=true)")
    _click(p, p.locator("#g-pbqv .px-rsel"))
    assert _pk_open(p)
    p.locator("#pk [role=option]").nth(2).click()
    p.wait_for_timeout(150)
    p.click("#g-pbqv .px-rgo")
    assert p.locator("#g-pbqv .px-scr .c").count() == 1, "the picked command must run"
    p.click('#g-pbqv [data-pa="check"]')
    assert "parts correct" in p.inner_text("#g-pmsg")


def test_term_suggestion_chips_must_be_real_commands():
    """v2.113: a chip runs exactly as written. 'ping -c 4 {ip}' (a raw placeholder) and 'whoami' (not in the lab)
    only ever answered 'Not available', so check_site.py now rejects any chip that isn't help or a defined command."""
    base = {"t": "pbq", "kind": "term", "d": "1.0", "title": "t", "scenario": "s",
            "cmds": [{"run": ["ping -c 4 {ip}"], "out": "ok"}, {"run": ["hostname"], "out": "h"}],
            "checks": [{"q": "a", "o": ["x", "y"], "a": 0, "why": "w"}, {"q": "b", "o": ["x", "y"], "a": 1, "why": "w"}]}
    def chip_errors(chips):
        return [m for m in check_site.check_new_pbq(dict(base, suggest=chips), {"1.0": {}}) if "suggestion" in m]
    assert chip_errors(["help", "hostname", "ping -c 4 10.60.2.5", "sudo hostname"]) == []
    assert len(chip_errors(["ping -c 4 {ip}", "whoami"])) == 2
