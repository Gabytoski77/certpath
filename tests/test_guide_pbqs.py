"""v2.112: the CompTIA study guides' "PBQ practice" uses the new PBQ types (the same engine as the practice exams).

Every CompTIA guide holds exactly 2 new-style PBQs (check_site.py enforces the data). Here, in the page: both open,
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
COMPTIA = [(n, IDX[n]["id"]) for n in check_site.COMPTIA_GUIDES]


def open_pbqs(site, gid, device="desktop"):
    w = site(device, path="#guide/%s/pbqs" % gid)
    p = w.page
    p.wait_for_selector("#g-pbqv .px", timeout=20000)
    return w, p


@pytest.mark.parametrize("name,gid", COMPTIA)
def test_both_guide_pbqs_open_check_and_reset(site, name, gid):
    w, p = open_pbqs(site, gid)
    assert p.locator("#g-ptabs [data-p]").count() == 2, name + ": the guide must offer exactly 2 PBQs"
    for k in (0, 1):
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
@pytest.mark.parametrize("name,gid", COMPTIA[:4])
def test_guide_pbqs_fit_phone_and_cg_laptop(site, name, gid, device):
    w, p = open_pbqs(site, gid, device)
    for k in (0, 1):
        p.click('#g-ptabs [data-p="%d"]' % k)
        p.wait_for_selector("#g-pbqv .px")
        p.wait_for_timeout(300)
        assert p.evaluate("()=>{const b=document.getElementById('g-pbqv');return b.scrollWidth<=b.clientWidth+1}"), name + ": the PBQ scrolls sideways"


def test_term_guide_pbq_works_by_mouse_only(site):
    gid = next(g for n, g in COMPTIA if any(q.get("kind") == "term" for q in json.loads((ROOT / "guides" / (g + ".json")).read_text(encoding="utf8"))["pbqs"]))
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
