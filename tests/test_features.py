"""The main features work: search, guides, the Explore sheet tabs, privacy page and path sheet."""
import pytest

from conftest import open_guide, open_search


def test_search_acronym_meaning(site):
    p = site().page
    open_search(p, "siem")
    card = p.locator("#srch-list .sr-def")
    assert card.count() == 1
    assert "Security Information and Event Management" in card.inner_text()


def test_search_finds_cert(site):
    p = site().page
    open_search(p, "security+")
    first = p.locator("#srch-list .sr-opt").first
    assert "Security+" in first.inner_text()


@pytest.mark.parametrize("device", ["desktop", "iphone13", "small320"])
def test_security_plus_guide(site, device):
    w = site(device=device)
    p = w.page
    open_guide(p, "security+")
    for sec in ("#g-obj", "#g-plan", "#g-res", "#g-quiz", "#g-pbq", "#g-map", "#g-keep"):
        assert p.locator(sec).count() == 1, sec
    assert "Security+" in p.inner_text("#p-title")
    assert p.locator("#g-doms .g-dd, #g-doms > div").count() >= 5   # 5 exam domains
    over = p.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    assert over <= 1


@pytest.mark.parametrize("name", ["network+", "cissp", "ccna", "sal1", "lpic-1", "aws cloud practitioner"])
def test_other_guides_open(site, name):
    p = site().page
    open_guide(p, name)
    assert p.locator("#g-obj").count() == 1


def test_privacy_page_from_link(site):
    p = site(path="#privacy").page
    p.wait_for_selector("#privacy[open]")
    assert "cookies" in p.inner_text("#privacy").lower()


def test_path_sheet_from_link(site):
    p = site(path="#print").page
    p.wait_for_selector("#psheet[open]")
    assert p.locator("#ps-chips button, #ps-chips [role=checkbox], #ps-chips input").count() >= 1
    assert p.locator("#ps-doc table").count() >= 1


def test_explore_sheet_tabs(site):
    w = site()
    p = w.page
    p.click("[data-dk=explore]:visible")
    p.wait_for_timeout(800)
    assert p.locator("#sheet.is-open").count() == 1 and p.locator("[data-dk=explore][aria-expanded=true]").count() == 2
    # v2.130: Explore has no row of tabs; every page is a named button on the strip
    assert p.locator("#sheet .tabs").count() == 0
    labels = p.evaluate("[...document.querySelectorAll('#dk-rail [data-dk-go]')].map(b => b.getAttribute('aria-label'))")
    for page in ("Overview", "My path", "My certs", "Paths", "DoD 8140", "Funding", "Compare", "Getting out", "Code Lab", "Settings"):
        assert page in labels, (page, labels)


def test_guide_quiz_to_the_end(site):
    p = site().page
    open_guide(p, "security+")
    for _ in range(12):
        if not p.locator("#g-qgo").count():
            break
        p.locator("#g-qz .g-qo").first.click()
        p.click("#g-qgo")                        # check answer
        p.wait_for_timeout(120)
        if p.locator("#g-qgo").count() and "Check" not in p.inner_text("#g-qgo"):
            p.click("#g-qgo")                    # next question
            p.wait_for_timeout(120)
    text = p.inner_text("#g-qz")
    assert "/10" in text.replace(" ", "") and "Retake quiz" in text, text[:300]


@pytest.mark.parametrize("device", ["iphone13", "small320"])
def test_notch_safe_areas(site, device):
    """iPhone notch and home bar: the header stays below the top inset, and the home's last line and the dock strip's
    last button stay above the bottom one (v2.125: the bottom pull tab is gone, the home runs to the bottom)."""
    p = site(device=device).page
    p.evaluate("""() => { const s = document.documentElement.style;
        s.setProperty('--sat', '59px'); s.setProperty('--sab', '34px'); dispatchEvent(new Event('resize')); }""")
    p.wait_for_timeout(900)
    top = p.evaluate("document.querySelector('.top .mark').getBoundingClientRect().top")
    low = p.evaluate("Math.max(...[...document.querySelectorAll('#start,.readout,.bottom .foot,.crest')].map(e => e.getBoundingClientRect()).filter(r => r.height > 0).map(r => r.bottom))")
    h = p.evaluate("innerHeight")
    assert top >= 59, "header is under the notch (top %s px)" % top
    assert low <= h - 34 + 1, "the home's last line is under the home bar (bottom %s of %s px)" % (low, h)
    p.click("#dk-mini [data-dk=explore]")
    p.wait_for_timeout(600)
    strip = p.evaluate("(() => { const b = [...document.querySelectorAll('#dk-rail button')]; return [b[0].getBoundingClientRect().top, b[b.length - 1].getBoundingClientRect().bottom, document.querySelector('#ed-title').getBoundingClientRect().top]; })()")
    assert strip[0] >= 59 and strip[2] >= 59, "the strip or the Explore title is under the notch %s" % strip
    assert strip[1] <= h - 34 + 1, "the strip's last button is under the home bar %s" % strip


def test_security_plus_v8_official_objectives(site):
    """v2.55: Security+ V8 launched Nov 17, 2026; its guide shows CompTIA's 27 numbered SY0-801 objectives."""
    from conftest import open_guide
    w = site()
    p = w.page
    open_guide(p, "security+")
    seg = p.locator('#guide .g-vseg [data-ver="v8"]')
    if seg.count():
        seg.first.click()
        p.wait_for_timeout(500)
    text = p.inner_text("#guide")
    stat = p.eval_on_selector("#g-vstat", "e => e.textContent")
    assert "SY0-801" in stat and "Launched Nov 17, 2026" in stat, stat
    obj = p.inner_text("#g-obj")
    for num, words in (("1.1", "Explain security concepts and controls"),
                       ("2.1", "characteristics of threats and vulnerabilities"),
                       ("2.6", "artificial intelligence (AI) usage"),
                       ("4.8", "support a security investigation"),
                       ("5.6", "security awareness concepts")):
        assert num in obj and words in obj, f"{num} {words!r} missing"
    assert "Official numbering is in the V8 objectives PDF" not in text
