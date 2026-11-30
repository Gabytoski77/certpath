"""Recheck of the certs moved to the new PBQ types (v2.112 CompTIA, v2.113 ISC2, v2.114 Cisco): every guide and every question of
every practice exam of those certs, in the page.

- Each guide opens on a phone and on a Coast Guard laptop screen (1093x520), every section is there, and nothing
  scrolls sideways.
- Each practice exam (all 13 CompTIA versions, the 5 ISC2 exams and the 8 Cisco exams) is walked from the first item to the last: every question and PBQ renders,
  PBQs are only new-style ones, and no page error happens (the site fixture fails the test on any)."""
import json, pathlib, sys

import pytest

from conftest import DEVICES

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / ".github" / "scripts"))
import check_site  # noqa: E402

DEVICES.setdefault("cglaptop", dict(viewport={"width": 1093, "height": 520}, device_scale_factor=1.25))
IDX = check_site.inline_guides((ROOT / "index.html").read_text(encoding="utf8"))
GUIDES = [(n, IDX[n]["id"]) for n in check_site.NEW_STYLE_GUIDES]
EXAMS = [(n, IDX[n]["id"], ver, path) for n in check_site.NEW_STYLE_GUIDES for ver, path in (IDX[n].get("mock") or {}).items()]
SECTIONS = ["obj", "plan", "res", "quiz", "pbq", "map", "keep"]


@pytest.mark.parametrize("device", ["iphone13", "cglaptop"])
@pytest.mark.parametrize("name,gid", GUIDES)
def test_guide_opens_whole_and_fits(site, name, gid, device):
    w = site(device, path="#guide/%s" % gid)
    p = w.page
    p.wait_for_selector("#guide #g-obj", state="attached", timeout=20000)
    p.wait_for_timeout(600)
    have = p.evaluate("[...document.querySelectorAll('#guide .g-sec[data-sec]')].map(s=>s.dataset.sec)")
    for s in SECTIONS:
        assert s in have, "%s: section %s is missing (%s)" % (name, s, have)
    for s in have:   # scroll through every section, then check nothing is wider than the screen
        p.evaluate("s=>document.querySelector('#guide .g-sec[data-sec=\"'+s+'\"]').scrollIntoView()", s)
        p.wait_for_timeout(120)
    wide = p.evaluate("""()=>{const v=document.documentElement.clientWidth;return [...document.querySelectorAll('#guide *')]
      .filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>v+2&&getComputedStyle(e).position!=='fixed'&&!e.closest('.g-nav-in,.tabs,.g-road,pre,.g-ptabs,[style*=overflow]')&&getComputedStyle(e.parentElement).overflowX==='visible'})
      .slice(0,4).map(e=>e.tagName+'.'+String(e.className).slice(0,30))}""")
    assert not wide, "%s on %s: wider than the screen: %s" % (name, device, wide)


@pytest.mark.parametrize("name,gid,ver,path", EXAMS)
def test_every_item_of_the_exam_renders(site, name, gid, ver, path):
    w = site(path="#guide/%s" % gid)
    p = w.page
    p.wait_for_selector('#mxp [data-mx="full"][data-ver="%s"]' % ver, state="attached", timeout=20000)
    p.evaluate("v=>document.querySelector('#mxp [data-mx=\"full\"][data-ver=\"'+v+'\"]').click()", ver)
    p.wait_for_selector("#mx[open]")
    run = p.evaluate("JSON.parse(localStorage.getItem('cgcp.mx.run'))")
    n = len(run["items"])
    kinds = []
    for i in range(n):
        p.wait_for_function("()=>{const b=document.getElementById('mx-body');return b&&b.innerText.trim().length>20}", timeout=10000)
        k = p.evaluate("()=>document.querySelector('#mx-body .px')?'new':document.querySelector('#mx-body .g-ftab,#mx-body .g-logs,#mx-body .mx-pbq')?'old':'mcq'")
        kinds.append(k)
        if i < n - 1:
            p.evaluate("()=>document.getElementById('mx-next').click()")
            p.wait_for_timeout(60)
    assert "old" not in kinds, "%s %s: an old-style PBQ is still in the exam" % (name, ver)
    want = json.loads((ROOT / path).read_text(encoding="utf8"))["format"]["pbq"]   # CC has none on purpose
    assert kinds.count("new") == want, "%s %s: the exam drew %d new-style PBQs, its format says %d" % (name, ver, kinds.count("new"), want)
