"""v2.121: the exam-day checklist under the countdown (Countdown tab), and Ready to book's Step 3 that leads to it."""
import json

import pytest
from test_ready_to_book import _past, _take


def _countdown(site, cert="Security+", days=3, device="desktop", extra=None):
    w = site(device, lite=True)
    p = w.page
    p.evaluate("""([c,d,extra])=>{var t=new Date(Date.now()+d*86400000);
      var iso=t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
      localStorage.setItem('cgcp.exam',JSON.stringify({c:c,d:iso,t:'09:30',w:[1,2,3,4,5,6],h:1.5,done:[]}));
      if(extra) localStorage.setItem('cgcp.exday',JSON.stringify(extra));}""", [cert, days, extra])
    p.reload()
    p.wait_for_timeout(2500)
    p.click(".st-card[data-st='exam']")
    p.wait_for_selector("#exd", state="attached")
    p.wait_for_timeout(400)
    return p


def _text(p):
    return p.inner_text("#exd")


def test_comptia_center_and_online(site):
    p = _countdown(site)
    assert p.evaluate("document.getElementById('exd').open")        # the last week: opens by itself
    t = _text(p)
    assert "Two original, unexpired IDs" in t and "CAC" not in t and "OnVUE system test" not in t
    assert p.get_attribute('[data-exdm="center"]', "aria-pressed") == "true"
    p.click('[data-exdm="online"]')
    p.wait_for_timeout(300)
    t = _text(p)
    assert "CAC or any U.S. military ID" in t and "personal computer, not a CG laptop" in t and "Two original" not in t
    assert "no breaks" in t                                          # CompTIA only
    assert json.loads(p.evaluate("localStorage.getItem('cgcp.exday')"))["m"] == "online"


def test_ticks_are_saved_and_reset_with_a_new_date(site):
    p = _countdown(site)
    n0 = p.inner_text("#exd-n")
    p.click('[data-exd="conf"]')
    assert p.get_attribute('[data-exd="conf"]', "aria-checked") == "true"
    assert p.inner_text("#exd-n").startswith("1 of ")
    assert n0.startswith("0 of ")
    p.reload()
    p.wait_for_timeout(2500)
    p.click(".st-card[data-st='exam']")
    p.wait_for_selector("#exd", state="attached")
    assert p.get_attribute('[data-exd="conf"]', "aria-checked") == "true"
    # a new exam date starts the ticks over (the saved key no longer matches)
    d = json.loads(p.evaluate("localStorage.getItem('cgcp.exday')"))
    d["k"] = "Security+|2020-01-01"
    p = _countdown(site, extra=d)
    assert p.inner_text("#exd-n").startswith("0 of ")


def test_isc2_is_test_center_only(site):
    p = _countdown(site, cert="CISSP")
    assert p.locator(".exd-mode").count() == 0
    t = _text(p)
    assert "test center only" in t and "30 minutes early" in t and "palm vein" in t and "CAC" not in t
    assert p.get_attribute("#exd a", "href") == "https://www.isc2.org/exams/exam-day"


def test_tryhackme_has_its_own_list(site):
    p = _countdown(site, cert="SAL1 · Security Analyst L1")
    t = _text(p)
    lists = " ".join(p.locator(".exd-list").all_inner_texts())
    assert "online on TryHackMe" in t and "Pearson" not in lists and "MyCG Ed" in lists


def test_far_off_exam_starts_closed(site):
    p = _countdown(site, days=40)
    assert not p.evaluate("document.getElementById('exd').open")
    p.click("#exd > summary")
    assert p.evaluate("document.getElementById('exd').open")


@pytest.mark.parametrize("device", ["small320", "iphone13"])
def test_fits_small_screens(site, device):
    p = _countdown(site, device=device)
    p.click('[data-exdm="online"]')
    p.wait_for_timeout(300)
    over = p.evaluate("""()=>{var r=document.getElementById('exd').getBoundingClientRect();
      return [...document.querySelectorAll('#exd *')].filter(e=>e.getBoundingClientRect().right>r.right+1).map(e=>e.className||e.tagName).slice(0,5);}""")
    assert not over, over


def test_ready_to_book_step_3_opens_the_countdown(site):
    p = _take(site, 18, [_past("full", 95)])
    assert p.evaluate("document.getElementById('rbook').open")
    p.click("#rb-day")
    p.wait_for_selector("#ex-c", state="visible")
    assert p.evaluate("document.getElementById('ex-c').value") == "Security+"
    assert not p.evaluate("document.getElementById('rbook').open")
