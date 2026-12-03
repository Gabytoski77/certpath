"""v2.125: the dock. A strip of icons on the left edge (two on the phone home screen, a full strip on inner pages and
on wide screens) and Explore opening from the left. The bottom Explore tab is gone, so the home fills the screen.
In Lite the still globe is sized so its vendor planets never sit on a home control.
v2.128: the slide-out drawer menu, the header's search box and four-dot button, and Explore's own search icon are gone;
the arrows at the bottom of the strip open Explore, and Explore closes with one white Close button."""
import json

import pytest

EXAM = json.dumps({"c": "Security+", "d": "2099-02-01", "t": "09:00", "w": [1, 3, 5], "h": 1.5, "done": []})

RECT = """s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect();
  return {l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, vis: getComputedStyle(e).visibility !== 'hidden' && b.width > 0}; }"""


def rect(p, sel):
    return p.evaluate(RECT, sel)


def is_open(p):
    return p.evaluate("document.querySelector('#sheet').classList.contains('is-open')")


def test_phone_home_has_two_icons_and_fills_the_screen(site):
    p = site("iphone13").page
    assert p.locator("#dk-mini button").count() == 2
    mini, rail, app = rect(p, "#dk-mini"), rect(p, "#dk-rail"), rect(p, "#app")
    assert mini["vis"] and mini["l"] == 0 and mini["w"] <= 46, mini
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


MORE = "#dk-rail .dk-more"
GONE = "#dk-menu,[data-dk=menu],#hdr-search,#hdr-explore,.hdr-r,.ed-srch,#sheet [data-search]"


def test_drawer_and_extra_buttons_are_gone_and_the_arrows_open_explore(site):
    p = site("desktop").page
    assert p.evaluate("!document.querySelector(%r)" % GONE), "a removed menu or search button is back"
    assert p.get_attribute(MORE, "aria-expanded") == "false"
    p.click(MORE)
    p.wait_for_timeout(700)
    assert is_open(p) and p.get_attribute(MORE, "aria-expanded") == "true"
    # Explore has one way out in its header: a white button that says Close, big enough to tap
    assert p.locator("#sheet .ed-acts button").count() == 1
    x = rect(p, "#sheet .ed-x")
    assert x["vis"] and x["h"] >= 44 and x["w"] >= 80, x
    assert p.inner_text("#sheet .ed-x").strip() == "Close"
    assert p.get_attribute("#sheet .ed-x", "aria-label") == "Close Explore"
    p.click("#sheet .ed-x")
    p.wait_for_timeout(600)
    assert not is_open(p) and p.get_attribute(MORE, "aria-expanded") == "false"
    assert p.evaluate("document.activeElement === document.querySelector(%r)" % MORE), "focus didn't go back to the button that opened Explore"
    # the same arrows close it again
    p.click(MORE)
    p.wait_for_timeout(700)
    assert is_open(p)
    p.click(MORE)
    p.wait_for_timeout(600)
    assert not is_open(p)


def test_arrows_leave_a_vendor_page_for_explore(site):
    p = site("iphone13").page
    p.evaluate("document.querySelectorAll('.crest')[0].click()")
    p.wait_for_selector("#vp-list .vp-row", timeout=15000)
    p.wait_for_timeout(600)
    p.click(MORE)
    p.wait_for_timeout(1500)
    assert is_open(p) and p.evaluate("document.querySelector('#panel').hidden")


def test_ctrl_k_still_opens_search_without_the_header_box(site):
    p = site("desktop").page
    # Ctrl+K does nothing while the launch splash is up, which can last past the 2.5 s load wait on a slow CI runner
    p.wait_for_selector("#splash", state="detached", timeout=60000)
    p.keyboard.press("Control+k")
    p.wait_for_selector("#srch.on", timeout=10000)
    p.keyboard.press("Escape")
    p.wait_for_selector("#srch.on", state="detached", timeout=10000)
    p.click("#dk-rail [data-dk=search]")
    p.wait_for_selector("#srch.on", timeout=10000)
    assert p.locator("#srch.on").count() == 1


@pytest.mark.parametrize("device", ["iphone13", "small320"])
def test_close_button_fits_beside_every_explore_title_on_a_phone(site, device):
    p = site(device).page
    p.click("#dk-mini [data-dk=explore]")
    p.wait_for_timeout(700)
    iw = p.evaluate("innerWidth")
    for go in ("home", "mine", "wallet", "paths", "dod", "cool", "compare", "exam", "out", "lab", "settings"):
        if go != "home":
            p.click("#dk-rail [data-dk-go=%s]" % go)
            p.wait_for_timeout(500)
        x, t = rect(p, "#sheet .ed-x"), p.evaluate("""() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#ed-title'));
            const b = r.getBoundingClientRect(); return {l: b.left, r: b.right}; }""")
        assert x["vis"] and x["r"] <= iw - 4 and x["h"] >= 44, (go, x)
        assert t["r"] <= x["l"] + 1, "%s on %s: the title runs under the Close button (%s vs %s)" % (go, device, t, x)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), go


def test_days_badge_shows_on_countdown(site):
    s = site("desktop", wait=500)
    p = s.page
    p.evaluate("localStorage.setItem('cgcp.exam', %r)" % EXAM)
    p.reload()
    p.wait_for_timeout(2500)
    assert p.locator("[data-dk-days]").count() >= 1
    assert p.evaluate("[...document.querySelectorAll('[data-dk-days]')].every(x => !x.hidden && /^\\d+\\+?d?$/.test(x.textContent))"), "no days badge on Countdown"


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


def test_lite_explore_shows_at_once(site):
    p = site("desktop", lite=True).page
    p.click(MORE)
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
    assert g["gr"] >= 30, g   # v2.137: keeping the wordmark readable comes first (wordRoom), down to 30 px; it was 44 before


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


# ---------- v2.130: pull the strip out on a phone's home screen; a guide's section bar; the Passed band ----------
OUT = "document.documentElement.classList.contains('dk-out')"


def _drag(p, sel, dx):
    b = p.locator(sel).bounding_box()
    x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
    p.mouse.move(x, y)
    p.mouse.down()
    for k in range(1, 7):
        p.mouse.move(x + dx * k / 6, y + 1)
    p.mouse.up()
    p.wait_for_timeout(450)


def test_drag_the_tab_to_pull_the_strip_out_and_push_it_back(site):
    p = site("iphone13").page
    assert not rect(p, "#dk-rail")["vis"] and not p.evaluate(OUT)
    _drag(p, "#dk-mini", 70)
    rail, app, push = rect(p, "#dk-rail"), rect(p, "#app"), rect(p, "#dk-push")
    assert p.evaluate(OUT) and rail["vis"] and rail["l"] == 0, rail
    assert app["l"] == 0, "the home moved when the strip came out"
    assert push["vis"] and abs(push["l"] - rail["r"]) <= 1, push
    assert not is_open(p) and p.locator("#srch.on").count() == 0, "the drag was treated as a tap"
    assert p.evaluate("document.querySelector('#dk-rail [aria-current=page]').getAttribute('aria-label')") == "Home"
    # a small nudge back does not close it; a real push does
    _drag(p, "#dk-push", -10)
    assert p.evaluate(OUT)
    _drag(p, "#dk-push", -40)
    assert not p.evaluate(OUT) and not rect(p, "#dk-rail")["vis"] and rect(p, "#dk-mini")["vis"]
    # a short drag that stops before halfway tucks it back
    _drag(p, "#dk-mini", 14)
    assert not p.evaluate(OUT)
    # the white tab, a tap on the home, and Esc all put it away
    _drag(p, "#dk-mini", 70)
    p.click("#dk-push")
    assert not p.evaluate(OUT)
    _drag(p, "#dk-mini", 70)
    p.click(".top .mark")
    assert not p.evaluate(OUT)
    _drag(p, "#dk-mini", 70)
    p.keyboard.press("Escape")
    assert not p.evaluate(OUT)
    # a page picked from the pulled-out strip opens, and the strip stays where it is
    _drag(p, "#dk-mini", 70)
    p.click("#dk-rail [data-dk-go=cool]")
    p.wait_for_timeout(900)
    assert is_open(p) and p.evaluate("!document.querySelector('#sv-cool').hidden") and rect(p, "#dk-rail")["vis"]
    assert not p.evaluate(OUT) and not rect(p, "#dk-push")["vis"]


def test_a_tap_on_the_tab_still_opens_explore_and_search(site):
    p = site("iphone13").page
    p.click("#dk-mini [data-dk=explore]")
    p.wait_for_timeout(700)
    assert is_open(p) and not p.evaluate(OUT)
    p.click("#sheet .ed-x")
    p.wait_for_timeout(600)
    p.click("#dk-mini [data-dk=search]")
    p.wait_for_timeout(500)
    assert p.locator("#srch.on").count() == 1


def test_wide_screens_have_no_pull_tab(site):
    p = site("desktop").page
    assert not rect(p, "#dk-push")["vis"] and not rect(p, "#dk-mini")["vis"] and rect(p, "#dk-rail")["vis"]


def test_guide_bar_names_the_section_on_a_phone_and_keeps_the_strip_on_a_laptop(site):
    p = site("iphone13", path="#guide/cysa").page
    p.wait_for_selector("#g-nav-cur", state="attached", timeout=20000)
    p.wait_for_timeout(1200)
    assert not rect(p, "#g-nav")["vis"], "the sideways section strip still shows on a phone"
    assert " ".join(p.inner_text("#g-nav-cur").split()) == "01 Objectives"
    p.click("#gj-btn")
    p.click('#gj-list [data-sec="res"]')
    p.wait_for_timeout(1800)
    assert " ".join(p.inner_text("#g-nav-cur").split()) == "03 Resources"
    cur, nav, iw = rect(p, "#g-nav-cur"), rect(p, ".g-nav"), p.evaluate("innerWidth")
    assert cur["vis"] and cur["r"] <= iw and p.evaluate("document.documentElement.scrollWidth <= innerWidth"), (cur, nav)
    d = site("desktop", path="#guide/cysa").page
    d.wait_for_selector("#g-nav [data-sec]", timeout=20000)
    assert rect(d, "#g-nav")["vis"] and not rect(d, "#g-nav-cur")["vis"]


def test_my_certs_card_says_passed(site):
    s = site("iphone13", wait=500)
    p = s.page
    p.evaluate("localStorage.setItem('cgcp.wallet', JSON.stringify([{c:'Security+',y:2026,m:11,ce:[]}]))")
    p.reload()
    p.wait_for_timeout(2500)
    p.click("#dk-mini [data-dk=explore]")
    p.wait_for_timeout(700)
    p.click("#dk-rail [data-dk-go=wallet]")
    p.wait_for_selector(".wal-card .wal-pass")
    band, card = rect(p, ".wal-card .wal-pass"), rect(p, ".wal-card")
    assert " ".join(p.inner_text(".wal-card .wal-pass").lower().split()) == "passed nov 2026"
    assert abs(band["t"] - card["t"]) <= 2 and band["w"] >= card["w"] - 6, (band, card)
