"""v2.124: the vendor page is one list grouped by level (the swipe cards and the ranked list are gone)."""
import json

WALLET = json.dumps([{"c": "Network+", "y": 2025, "m": 11, "ce": []}])
EXAM = json.dumps({"c": "Security+", "d": "2099-02-01", "t": "09:00", "w": [1, 3, 5], "h": 1.5, "done": []})
SAVED = "try{localStorage.setItem('cgcp.wallet',%r);localStorage.setItem('cgcp.exam',%r)}catch(e){}" % (WALLET, EXAM)


def open_vendor(p, i=0):
    p.evaluate("document.querySelectorAll('.crest')[%d].click()" % i)
    p.wait_for_selector("#vp-list .vp-row", timeout=15000)
    p.wait_for_timeout(700)


def names(p):
    return p.evaluate("Array.from(document.querySelectorAll('#vp-list .vp-nm')).map(function(e){return e.textContent})")


def test_certs_are_grouped_by_level_and_the_old_cards_are_gone(site):
    p = site("iphone13", wait=3000).page
    open_vendor(p)
    heads = p.evaluate("Array.from(document.querySelectorAll('#vp-list .vp-gh .lab')).map(function(e){return e.textContent})")
    assert [h.split(" ")[0] for h in heads] == ["Entry", "Core", "Intermediate", "Advanced"], heads
    assert names(p)[:4] == ["A+", "Network+", "Project+", "Security+"]
    assert len(names(p)) == 11
    assert p.evaluate("!document.querySelector('#flex,.flex-fb,#certs,#s-hard')")
    assert "tap twice" not in p.inner_text("#p-body").lower()
    assert "CompTIA" in p.inner_text("#p-title")
    assert "11 certs" in p.inner_text(".vp-cnt")   # nothing saved: plain counts, no "next cert" row
    assert p.evaluate("!document.querySelector('#vp-next')")


def test_guide_button_opens_the_guide_in_one_tap(site):
    p = site("iphone13", wait=3000).page
    open_vendor(p)
    p.tap('.vp-row[data-cert="Security+"] .vp-go')
    p.wait_for_selector("#panel.in-guide", timeout=10000)
    assert "Security+" in p.inner_text("#p-title")


def test_tapping_a_row_opens_its_facts_in_place(site):
    p = site("iphone13", wait=3000).page
    open_vendor(p)
    row = '.vp-row[data-cert="Security+"]'
    p.tap(row + " .vp-r")
    p.wait_for_selector(row + " .vp-det:not([hidden]) .vp-tiles")
    assert p.get_attribute(row + " .vp-r", "aria-expanded") == "true"
    text = p.inner_text(row + " .vp-det")
    assert "study time" in text and "3 of 5" in text and "work roles" in text.lower() and "career tree" in text.lower()
    assert p.locator(row + " .vp-det .r8").count() >= 10          # the 8140 work-role chips are still here
    assert p.locator(row + " .vp-det .g-open").count() == 1 and p.locator(row + " [data-vpcmp]").count() == 1
    p.tap('.vp-row[data-cert="A+"] .vp-r')                       # opening another closes this one
    p.wait_for_selector('.vp-row[data-cert="A+"] .vp-det:not([hidden])')
    assert p.evaluate("document.querySelectorAll('.vp-det:not([hidden])').length") == 1
    p.tap('.vp-row[data-cert="A+"] .vp-r')                       # tapping it again closes it
    assert p.evaluate("document.querySelectorAll('.vp-det:not([hidden])').length") == 0


def test_filter_and_sort(site):
    p = site("iphone13", wait=3000).page
    open_vendor(p)
    assert p.is_disabled('[data-vpf="mine"]')                     # nothing saved yet
    p.tap('[data-vpf="dod"]')
    got = names(p)
    assert "Project+" not in got and "Security+" in got and len(got) == 8, got
    p.tap('[data-vpf="all"]')
    p.tap("#vp-cyc")                                              # path order -> easiest first
    diffs = p.evaluate("Array.from(document.querySelectorAll('#vp-list .vp-sub .vh')).map(function(e){return +e.textContent.replace(/\\D+(\\d).*/,'$1')})")
    assert diffs == sorted(diffs) and len(diffs) == 11, diffs
    assert "Easiest" in p.inner_text("#vp-cyc")
    p.tap("#vp-cyc")                                              # -> hardest first
    assert names(p)[0] == "SecurityX"


def test_held_studying_and_next_cert_come_from_saved_data(site):
    p = site("iphone13", wait=3000, lite=True).page
    p.evaluate(SAVED)
    p.reload()
    p.wait_for_timeout(3000)
    open_vendor(p)
    assert "HELD" in p.inner_text('.vp-row[data-cert="Network+"]')
    assert "STUDYING" in p.inner_text('.vp-row[data-cert="Security+"]')
    assert "1 held" in p.inner_text(".vp-cnt") and "1 studying" in p.inner_text(".vp-cnt")
    assert p.locator(".vp-tk i").count() == 11 and p.locator(".vp-tk i.h").count() == 1 and p.locator(".vp-tk i.n").count() == 1
    assert "Security+" in p.inner_text("#vp-next") and "days" in p.inner_text("#vp-next")
    p.tap('[data-vpf="mine"]')
    assert sorted(names(p)) == ["Network+", "Security+"]
    p.tap("#vp-next")
    p.wait_for_selector("#panel.in-guide", timeout=10000)


def test_wide_screen_shows_level_columns_and_a_facts_panel(site):
    p = site("desktop", wait=3000).page
    open_vendor(p)
    cols = p.evaluate("Array.from(document.querySelectorAll('#vp-list .vp-g')).map(function(e){return Math.round(e.getBoundingClientRect().left)})")
    assert len(set(cols)) == 4, cols                              # four level columns side by side
    assert "A+" in p.inner_text("#vp-side h3")                    # the first cert's facts show until one is picked
    p.click('.vp-row[data-cert="CySA+"] .vp-r')
    assert "CySA+" in p.inner_text("#vp-side h3")
    assert p.get_attribute('.vp-row[data-cert="CySA+"] .vp-r', "aria-pressed") == "true"
    p.click('.vp-row[data-cert="CySA+"] .vp-go')
    p.wait_for_selector("#panel.in-guide", timeout=10000)


def test_no_sideways_scroll_on_a_small_phone(site):
    p = site("small320", wait=3000).page
    for i in (0, 2, 6):                                           # CompTIA, Cisco (long names), Azure
        open_vendor(p, i)
        p.tap(".vp-row:nth-child(1) .vp-r")
        p.wait_for_timeout(300)
        over = p.evaluate("(function(){var b=document.querySelector('#p-body');return b.scrollWidth-b.clientWidth})()")
        assert over <= 0, (i, over)
        p.evaluate("document.querySelector('#p-back').click()")
        p.wait_for_timeout(2500)
