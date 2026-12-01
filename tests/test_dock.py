"""v2.125: the dock. A strip of icons on the left edge (three on the phone home screen, a full strip on inner pages and
on wide screens), the full menu behind it, and Explore opening from the left. The bottom Explore tab is gone, so the
home fills the screen. In Lite the still globe is sized so its vendor planets never sit on a home control."""
import json

import pytest

EXAM = json.dumps({"c": "Security+", "d": "2099-02-01", "t": "09:00", "w": [1, 3, 5], "h": 1.5, "done": []})

RECT = """s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect();
  return {l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, vis: getComputedStyle(e).visibility !== 'hidden' && b.width > 0}; }"""


def rect(p, sel):
    return p.evaluate(RECT, sel)


def is_open(p):
    return p.evaluate("document.querySelector('#sheet').classList.contains('is-open')")


def test_phone_home_has_three_icons_and_fills_the_screen(site):
    p = site("iphone13").page
    assert p.locator("#dk-mini button").count() == 3
    mini, rail, app = rect(p, "#dk-mini"), rect(p, "#dk-rail"), rect(p, "#app")
    assert mini["vis"] and mini["l"] == 0 and mini["w"] <= 40, mini
    assert not rail["vis"], "the full strip shows on the phone home screen"
    assert p.evaluate("!document.querySelector('#sh-grab,.sh-handle')"), "the bottom Explore tab is still there"
    assert abs(app["b"] - p.evaluate("innerHeight")) <= 1 and app["l"] == 0, f"the home doesn't fill the screen {app}"
    # every strip button is a real, named button
    assert p.evaluate("[...document.querySelectorAll('#dk-mini button,#dk-rail button')].every(b => (b.getAttribute('aria-label')||'').length > 3)")


def test_wide_screens_keep_the_strip_and_the_home_moves_over(site):
    p = site("desktop").page
    rail, app = rect(p, "#dk-rail"), rect(p, "#app")
    assert rail["vis"] and rail["l"] == 0 and rail["w"] == 60 and rail["t"] == 0, rail
    assert app["l"] == 60, app
    assert not rect(p, "#dk-mini")["vis"]
    assert p.evaluate("document.querySelector('#dk-rail [aria-current=page]').getAttribute('aria-label')") == "Home"
    assert p.evaluate("document.querySelector('#dk-rail').scrollHeight <= document.querySelector('#dk-rail').clientHeight"), "the strip needs scrolling at 900 px tall"


@pytest.mark.parametrize("device", ["iphone13", "small320", "desktop"])
def test_explore_opens_from_the_left_beside_the_strip(site, device):
    p = site(device).page
    p.click("#dk-rail [data-dk-go=paths]" if device == "desktop" else "#dk-mini [data-dk=explore]")
    p.wait_for_timeout(700)
    assert is_open(p)
    sh, rail, iw, ih = rect(p, "#sheet"), rect(p, "#dk-rail"), p.evaluate("innerWidth"), p.evaluate("innerHeight")
    assert rail["vis"] and abs(sh["l"] - rail["r"]) <= 1 and sh["t"] == 0 and abs(sh["b"] - ih) <= 1, (sh, rail)
    if device == "desktop":
        assert sh["r"] < iw - 60, "on a wide screen the globe should still show beside Explore"
        assert p.evaluate("document.querySelector('#dk-rail [aria-current=page]').getAttribute('aria-label')") == "Paths"
    else:
        assert abs(sh["r"] - iw) <= 1
        assert p.evaluate("document.querySelector('#dk-rail [aria-current=page]').getAttribute('aria-label')") == "Overview"
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    # the strip switches pages; the page that is open is the marked one
    p.click("#dk-rail [data-dk-go=cool]")
    p.wait_for_timeout(600)
    assert p.evaluate("!document.querySelector('#sv-cool').hidden && document.querySelector('#sv-paths').hidden && document.querySelector('#sv-home').hidden")
    assert p.evaluate("document.querySelector('#dk-rail [aria-current=page]').getAttribute('aria-label')") == "Funding"
    p.click("#dk-rail [data-dk=home]")
    p.wait_for_timeout(600)
    assert not is_open(p)
    assert rect(p, "#dk-rail")["vis"] == (device == "desktop"), "on phones the strip tucks away with the panel"
    assert not rect(p, "#sheet")["vis"]


def test_the_full_menu_opens_closes_and_reaches_everything(site):
    p = site("iphone13").page
    p.click("#dk-mini [data-dk=menu]")
    p.wait_for_timeout(300)
    assert p.evaluate("document.querySelector('#dk-menu').open && document.querySelector('#dk-menu').contains(document.activeElement)")
    assert p.locator("#dk-vx button").count() == 8
    assert p.locator("#dk-menu .dk-t2").count() == 10 and p.locator("#dk-menu .dk-ac").count() == 4
    m = rect(p, "#dk-menu")
    assert m["l"] == 0 and m["r"] < p.evaluate("innerWidth") - 40, m
    assert p.locator("#dk-menu .dk-build").count() == 1 and p.locator("#dk-menu .dk-cont").count() == 0   # nothing saved yet
    assert not p.evaluate("document.querySelector('#dk-lite').hidden"), "the Lite tag is missing in Lite mode"
    p.keyboard.press("Escape")
    p.wait_for_timeout(300)
    assert p.evaluate("!document.querySelector('#dk-menu').open")
    # a page tile
    p.click("#dk-mini [data-dk=menu]")
    p.click("#dk-menu [data-dk-go=dod]")
    p.wait_for_timeout(700)
    assert p.evaluate("!document.querySelector('#dk-menu').open") and is_open(p)
    assert p.evaluate("!document.querySelector('#sv-dod').hidden")
    # a vendor chip, from inside Explore
    p.click("#dk-rail [data-dk=menu]")
    p.click('#dk-menu [data-dk-v="2"]')
    p.wait_for_selector("#vp-list .vp-row", timeout=15000)
    assert "Cisco" in p.inner_text("#p-title") and not is_open(p)
    # search, from the menu on a vendor page
    p.click("#dk-rail [data-dk=menu]")
    p.click("#dk-menu [data-dk=search]")
    p.wait_for_timeout(400)
    assert p.evaluate("document.querySelector('#srch').classList.contains('on') && !document.querySelector('#dk-menu').open")


def test_menu_shows_the_cert_being_studied(site):
    s = site("desktop", wait=500)
    p = s.page
    p.evaluate("localStorage.setItem('cgcp.exam', %r)" % EXAM)
    p.reload()
    p.wait_for_timeout(2500)
    assert p.evaluate("[...document.querySelectorAll('[data-dk-days]')].every(x => !x.hidden && /^\\d+\\+?d?$/.test(x.textContent))"), "no days badge on Countdown"
    p.click("#dk-rail [data-dk=menu]")
    p.wait_for_timeout(300)
    card = p.inner_text("#dk-menu .dk-cont").lower()
    assert "continue studying" in card and "security+" in card and "days" in card, card
    assert p.locator("#dk-menu .dk-build").count() == 0
    p.click("#dk-menu .dk-cont")
    p.wait_for_selector("#panel:not([hidden]) .g-nav", timeout=20000)   # its study guide
    assert "Security+" in p.inner_text("#panel")


@pytest.mark.parametrize("device", ["iphone13", "small320"])
def test_strip_stays_beside_the_vendor_page_and_guides(site, device):
    p = site(device).page
    p.evaluate("document.querySelectorAll('.crest')[0].click()")
    p.wait_for_selector("#vp-list .vp-row", timeout=15000)
    p.wait_for_timeout(600)
    rail, panel, iw = rect(p, "#dk-rail"), rect(p, "#panel"), p.evaluate("innerWidth")
    assert rail["vis"] and rail["w"] <= 48 and abs(panel["l"] - rail["r"]) <= 1 and abs(panel["r"] - iw) <= 1, (rail, panel)
    assert p.evaluate("!document.querySelector('#p-srch,#p-exp')"), "the top bar still has its own Search / Explore buttons"
    assert p.evaluate("!!document.querySelector('#p-back') && !!document.querySelector('#p-prev') && !!document.querySelector('#p-next')")
    over = "(() => { const q = document.querySelector('#panel'); return q.scrollWidth <= q.clientWidth && document.documentElement.scrollWidth <= innerWidth; })()"
    assert p.evaluate(over), "the vendor page scrolls sideways beside the strip"
    p.click("#vp-list .vp-go >> nth=3")
    p.wait_for_selector("#panel .g-nav", timeout=20000)
    p.wait_for_timeout(1200)
    assert p.evaluate(over), "the guide scrolls sideways beside the strip"
    assert rect(p, "#dk-rail")["vis"]
    # Home on the strip goes back to the globe, and the strip tucks away
    p.click("#dk-rail [data-dk=home]")
    p.wait_for_timeout(1500)
    assert p.evaluate("document.querySelector('#panel').hidden") and not rect(p, "#dk-rail")["vis"] and rect(p, "#dk-mini")["vis"]


def test_strip_page_button_leaves_the_vendor_page_for_explore(site):
    p = site("desktop").page
    p.evaluate("document.querySelectorAll('.crest')[1].click()")   # Lite: one click opens the vendor
    p.wait_for_selector("#vp-list .vp-row", timeout=15000)
    assert p.evaluate("!document.querySelector('#dk-rail [aria-current]')")   # a vendor page is none of the strip's pages
    p.click("#dk-rail [data-dk-go=exam]")
    p.wait_for_timeout(1500)
    assert is_open(p) and p.evaluate("document.querySelector('#panel').hidden && !document.querySelector('#sv-exam').hidden")


def test_lite_menu_and_explore_show_at_once(site):
    p = site("desktop", lite=True).page
    assert p.evaluate("getComputedStyle(document.querySelector('#dk-menu')).animationName") in ("none", "")
    p.click("#dk-rail [data-dk=menu]")
    assert p.evaluate("(() => { const d = document.querySelector('#dk-menu'); return d.open && getComputedStyle(d).animationName === 'none' && d.getBoundingClientRect().left === 0; })()")
    p.click("#dk-menu [data-dk-go=home]")
    # no wait: in Lite the panel is in place in the same step
    assert is_open(p) and abs(rect(p, "#sheet")["l"] - 60) <= 1


PLANETS = """() => { const app = document.getElementById('app'), ar = app.getBoundingClientRect(), gr = parseFloat(getComputedStyle(app).getPropertyValue('--gr'));
  const keep = [...document.querySelectorAll('.top .mark,.top .hdr-btn,.top .st-rt,#start .st-lead,#start .st-cool,#start .st-act,#start .st-ret,#start .st-links,#start .st-disc,.readout .ro-head,.readout .ro-pick,.crest,#cta,.bottom .foot,#dk-mini,#dk-rail')]
    .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; });
  const f = document.querySelector('.frame').getBoundingClientRect(), hits = []; let n = 0;
  document.querySelectorAll('.bl:not(.off):not(.front)').forEach(el => {
    const m = /translate\\(([-\\d.]+)px, ?([-\\d.]+)px\\)/.exec(el.style.transform); if (!m) return; n++;
    const x = ar.left + +m[1], y = ar.top + +m[2], pr = gr * .14;   /* the planet itself (the code also keeps a 6 px margin) */
    keep.forEach(k => { const b = k.getBoundingClientRect(), dx = x - Math.max(b.left, Math.min(x, b.right)), dy = y - Math.max(b.top, Math.min(y, b.bottom));
      if (dx * dx + dy * dy < pr * pr) hits.push((k.id || k.className) + ' at ' + Math.round(x) + ',' + Math.round(y)); });
    if (x - pr < f.left || x + pr > f.right || y - pr < f.top || y + pr > f.bottom) hits.push('frame at ' + Math.round(x) + ',' + Math.round(y)); });
  return {gr: gr, planets: n, hits: hits, pic: !!document.querySelector('#gpic img')}; }"""

# laptops and app windows he uses, plus the test phones
PLANET_SIZES = [(1920, 1080), (1536, 730), (1440, 900), (1280, 800), (1280, 620), (1100, 750), (390, 844), (390, 664), (320, 640)]


@pytest.mark.parametrize("w,h", PLANET_SIZES)
def test_lite_planets_never_touch_a_home_control(site, w, h):
    extra = dict(is_mobile=True, has_touch=True) if w < 500 else {}
    s = site(lite=True, viewport={"width": w, "height": h}, wait=500, **extra)
    p = s.page
    p.evaluate("localStorage.setItem('cgcp.exam', %r)" % EXAM)   # with a reminder card on the home, the tightest case
    p.reload()
    p.wait_for_timeout(3200)
    g = p.evaluate(PLANETS)
    assert g["pic"] and g["planets"] >= 4, g
    assert not g["hits"], f"{w}x{h}: a vendor planet sits on a home control: {g['hits']}"
    assert g["gr"] >= 44, g


@pytest.mark.parametrize("device", ["iphone13", "small320"])
@pytest.mark.parametrize("gid", ["az104", "ccstc"])
def test_guide_title_fits_beside_the_strip_on_a_phone(site, gid, device):
    """v2.126: the strip narrows a guide on a phone, so a title with one long word ("Administrator.", "Cybersecurity.")
    must still fit on the screen (PR #116 failed CI on this)."""
    p = site(device, path="#guide/%s" % gid).page
    p.wait_for_selector("#guide #p-title .w", state="attached", timeout=20000)
    p.wait_for_timeout(600)
    over = p.evaluate("""()=>{const v=document.documentElement.clientWidth;
      return [...document.querySelectorAll('#guide #p-title .w')].filter(e=>e.getBoundingClientRect().right>v+2).map(e=>e.textContent)}""")
    assert not over, "%s on %s: title word runs off the screen: %s" % (gid, device, over)
