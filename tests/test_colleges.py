"""v2.127: the Colleges page uses the vendor page's list (schools grouped by what you pay after TA, facts open in place),
and the vendor page's motion (rows arrive one by one, facts grow out of the row, a hex burst on the wins)."""
import json

import pytest

WALLET = json.dumps([{"c": "A+", "y": 2025, "m": 6, "ce": []}, {"c": "Network+", "y": 2025, "m": 11, "ce": []}])
PATH = json.dumps({"exp": "mid", "goal": "20 year career", "have": ["A+", "Network+"], "hpw": 10, "wgu": "wgu"})
SAVED = "try{localStorage.setItem('cgcp.wallet',%r);localStorage.setItem('cgcp.mypath',%r)}catch(e){}" % (WALLET, PATH)
ROW = '.cl-row[data-col="%s"]'


def open_colleges(p):
    p.evaluate("document.querySelectorAll('.crest')[7].click()")
    p.wait_for_selector("#cl-list .cl-row", timeout=15000)
    p.wait_for_timeout(700)


def open_dets(p):
    return p.evaluate("document.querySelectorAll('#cl-list .vp-det:not([hidden])').length")


def test_schools_are_grouped_by_what_you_pay(site):
    p = site("iphone13", wait=3000).page
    open_colleges(p)
    heads = p.evaluate("Array.from(document.querySelectorAll('#cl-list .vp-gh .lab')).map(function(e){return e.textContent})")
    assert heads == ["$0 tuition · 9", "You pay some · 2"], heads
    assert p.locator("#cl-list .cl-row").count() == 11
    assert p.evaluate("!document.querySelector('#cols,.cert.col,.col-ta,#seg')")      # the old list is gone
    assert "Colleges" in p.inner_text("#p-title")
    head = p.inner_text(".vp-hd")
    assert "9 cost $0 after TA" in head and "6 with Coast Guard ties" in head and "Checked" in head
    assert "$250" in p.inner_text(".cl-ta") and "$4,500" in p.inner_text(".cl-ta")
    assert p.evaluate("!document.querySelector('#cl-pin')")                            # nothing saved: no pinned school
    assert p.inner_text(ROW % "psu" + " .cl-pay") .startswith("$140")
    assert p.evaluate("document.querySelector('#panel').scrollWidth<=document.querySelector('#panel').clientWidth")


def test_a_school_opens_in_place_and_closes(site):
    p = site("iphone13", wait=3000).page
    open_colleges(p)
    p.evaluate("document.querySelector('%s .vp-r').click()" % (ROW % "umgc"))
    p.wait_for_selector(ROW % "umgc" + " .vp-det:not([hidden]) .vp-tiles")
    assert p.get_attribute(ROW % "umgc" + " .vp-r", "aria-expanded") == "true"
    text = p.inner_text(ROW % "umgc" + " .vp-det")
    low = text.lower()
    assert "military rate" in low and "official links" in low and "checked" in low
    assert p.locator(ROW % "umgc" + " .vp-det .col-links a").count() >= 2
    p.evaluate("document.querySelector('%s .vp-r').click()" % (ROW % "wgu"))             # opening another closes this one
    p.wait_for_selector(ROW % "wgu" + " .vp-det:not([hidden]) .col-wgu")
    p.wait_for_timeout(400)
    assert open_dets(p) == 1
    tiles = p.inner_text(ROW % "wgu" + " .vp-tiles")
    assert "3" in tiles and "degrees linked" in tiles                                    # WGU's degrees live in WGU_DEG
    p.evaluate("document.querySelector('%s .vp-r').click()" % (ROW % "wgu"))             # tapping it again closes it
    p.wait_for_timeout(400)
    assert open_dets(p) == 0


def test_filters_and_sort(site):
    p = site("iphone13", wait=3000).page
    open_colleges(p)
    for flt, n in (("zero", 9), ("cg", 6), ("certs", 1), ("all", 11)):
        p.evaluate("document.querySelector('[data-clf=%s]').click()" % flt)
        assert p.locator("#cl-list .cl-row").count() == n, flt
        assert p.get_attribute("[data-clf=%s]" % flt, "aria-pressed") == "true"
    p.evaluate("document.querySelector('#cl-cyc').click()")                               # by cost -> A to Z
    names = p.evaluate("Array.from(document.querySelectorAll('#cl-list .vp-nm')).map(function(e){return e.textContent})")
    assert names[0] == "American Public University" and names[-1] == "Western Governors University" and len(names) == 11, names
    assert p.locator("#cl-list .vp-g").count() == 1 and "A to Z" in p.inner_text("#cl-cyc")


def test_your_school_is_pinned_and_held_certs_are_marked(site):
    p = site("iphone13", wait=3000).page
    p.evaluate(SAVED)
    p.reload()
    p.wait_for_timeout(3000)
    open_colleges(p)
    assert "Western Governors University" in p.inner_text("#cl-pin")
    assert "YOUR SCHOOL" in p.inner_text(ROW % "wgu")
    p.evaluate("document.querySelector('#cl-pin').click()")
    p.wait_for_selector(ROW % "wgu" + " .vp-det:not([hidden]) .col-wgu")
    held = p.evaluate("Array.from(document.querySelectorAll('.col-cert.held')).map(function(e){return e.dataset.colcert})")
    assert set(held) == {"A+", "Network+"}, held
    assert "You already hold 2" in p.inner_text(".cl-held")


def test_laptop_shows_the_picked_school_beside_the_list(site):
    p = site("desktop", wait=3000).page
    open_colleges(p)
    assert p.is_visible("#cl-side .vp-dh h3")
    first = p.inner_text("#cl-list .vp-nm >> nth=0")
    assert first in p.inner_text("#cl-side h3")
    p.click(ROW % "psu" + " .vp-r")
    assert "Penn State" in p.inner_text("#cl-side h3")
    assert p.get_attribute(ROW % "psu" + " .vp-r", "aria-pressed") == "true"
    lefts = p.evaluate("Array.from(document.querySelectorAll('#cl-list .vp-g:first-child .cl-row')).slice(0,3).map(function(e){return Math.round(e.getBoundingClientRect().left)})")
    assert len(set(lefts)) == 3, lefts                                                    # three cards per row


def test_lite_has_no_motion(site):
    p = site("iphone13", wait=3000, lite=True).page
    open_colleges(p)
    p.evaluate("document.querySelector('%s .vp-r').click()" % (ROW % "tesu"))
    assert open_dets(p) == 1                                                              # open at once
    p.evaluate("document.querySelector('%s .vp-r').click()" % (ROW % "tesu"))
    assert open_dets(p) == 0                                                              # closed at once, no fold
    assert p.evaluate("!document.querySelector('.hx-burst')")


@pytest.mark.xdist_group("3d")
def test_normal_mode_rows_arrive_and_facts_fold(site):
    p = site("iphone13", wait=3500, lite=False).page
    if "lite" in p.evaluate("document.documentElement.className"):
        pytest.skip("this browser fell back to the still version")
    p.evaluate("document.querySelectorAll('.crest')[0].click()")
    p.wait_for_selector("#vp-list .vp-row", timeout=20000)
    p.wait_for_timeout(2600)
    p.evaluate("document.querySelector('[data-vpf=dod]').click()")
    assert p.evaluate("document.querySelector('#vp-list .vp-row').getAnimations().length") >= 1     # rows come in after a filter
    p.wait_for_timeout(900)
    row = '.vp-row[data-cert="Security+"]'
    p.evaluate("document.querySelector('%s .vp-r').click()" % row)
    assert p.evaluate("document.querySelector('%s .vp-det').getAnimations().length" % row) >= 1    # facts grow out of the row
    p.wait_for_timeout(600)
    p.evaluate("document.querySelector('%s .vp-r').click()" % row)
    assert p.evaluate("!document.querySelector('%s .vp-det').hidden" % row)                         # still folding
    p.wait_for_timeout(600)
    assert p.evaluate("document.querySelector('%s .vp-det').hidden" % row)
