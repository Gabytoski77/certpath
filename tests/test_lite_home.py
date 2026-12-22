"""v2.85: Lite and home fixes.

- One click or tap on a cert card opens it in Lite (it used to need a double-click).
- Choosing a vendor in Lite never shows two globes, and never leaves none.
- The title doesn't react to the mouse in Lite (it redrew the whole word every frame on slow PCs).
- The globe stays on its spot and the bottom bar stays inside the window at laptop and app-window sizes, including
  when the window changes size after the page has loaded.
- Balanced graphics hold the globe still until you drag it.
"""
import json
import pathlib
import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
EXAM = json.dumps({"c": "Security+", "d": "2099-02-01", "t": "09:00", "w": [1, 3, 5], "h": 1.5, "done": []})
SIZES = [(1536, 730), (1280, 620), (1100, 750), (880, 600)]   # 1080p at 125% and 150%, a Claude-app-like window, 125% of that window


def open_vendor(p, i=0):
    p.evaluate("document.querySelectorAll('.crest')[%d].click()" % i)
    p.wait_for_selector(".vp-row:nth-child(2) .vp-go", timeout=15000)
    p.wait_for_timeout(700)


def test_lite_one_click_opens_a_cert_with_the_mouse(site):
    p = site(lite=True, wait=3000).page
    open_vendor(p)
    p.click(".vp-row:nth-child(2) .vp-go")
    p.wait_for_selector("#panel.in-guide", timeout=10000)


def test_lite_one_tap_opens_a_cert_on_touch(site):
    p = site("iphone13", lite=True, wait=3000).page
    p.evaluate("document.querySelectorAll('.crest')[0].click()")
    p.wait_for_selector(".vp-row:nth-child(2) .vp-go", timeout=15000)
    p.wait_for_timeout(700)
    p.tap(".vp-row:nth-child(2) .vp-go")
    p.wait_for_selector("#panel.in-guide", timeout=10000)


def test_lite_vendor_switch_shows_exactly_one_globe_every_frame(site):
    p = site(lite=True, wait=3500).page
    p.evaluate("""() => { window.__g = []; (function f() {
      const d = document.querySelector('#gpic'); const im = d ? [...d.querySelectorAll('img')] : [];
      window.__g.push(im.filter(i => getComputedStyle(i).visibility !== 'hidden').length);
      requestAnimationFrame(f); })(); }""")
    crests = p.query_selector_all(".crest")
    for i in (2, 4, 1, 5, 0):
        crests[i].hover()
        p.wait_for_timeout(700)
    seen = p.evaluate("window.__g")
    assert len(seen) > 100
    assert max(seen) == 1, f"two globes were visible in {sum(1 for n in seen if n > 1)} frames"
    assert min(seen) == 1, "the globe blinked out for a frame"


def test_lite_title_ignores_the_mouse(site):
    p = site(lite=True, wait=3500).page
    # On a busy CI runner the title can still be blank here (Deploy, Dec 15 2026): wait until it is drawn and has stayed
    # the same for a second, so only the mouse can change it below.
    blank = p.evaluate("""(() => { const t = document.getElementById('tt'), c = document.createElement('canvas');
      c.width = t.width; c.height = t.height; return c.toDataURL(); })()""")
    before, same = blank, 0
    for _ in range(80):
        p.wait_for_timeout(250)
        now = p.evaluate("document.getElementById('tt').toDataURL()")
        same = same + 1 if now == before and now != blank else 0
        before = now
        if same == 4:
            break
    assert same == 4, "the title was never drawn, or never stopped redrawing, in Lite"
    box = p.evaluate("(() => { const b = document.getElementById('tt').getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })()")
    for row in (0.3, 0.45, 0.6):
        for k in range(12):
            p.mouse.move(box[0] + box[2] * (0.2 + k * 0.05), box[1] + box[3] * row)
            p.wait_for_timeout(25)
    assert p.evaluate("document.getElementById('tt').toDataURL()") == before, "the title redrew under the mouse in Lite"


GEOM = """() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return {l: b.left, t: b.top, r: b.right, b: b.bottom}; };
  return {iw: innerWidth, ih: innerHeight, app: r('#app'), stage: r('#stage'), pic: r('#gpic'), rail: r('#dk-rail'), start: r('#start')}; }"""


def check_layout(g, where):
    # v2.125: no bottom bar. The home runs to the bottom and right edges; on wide screens the dock strip sits on the left edge
    assert abs(g["app"]["b"] - g["ih"]) <= 1.5 and abs(g["app"]["r"] - g["iw"]) <= 1.5, f"{where}: the home doesn't fill the window {g['app']}"
    if g["iw"] >= 900:
        assert abs(g["rail"]["l"]) <= 0.5 and abs(g["rail"]["r"] - g["app"]["l"]) <= 1 and abs(g["rail"]["b"] - g["ih"]) <= 1.5, f"{where}: the dock strip isn't beside the home {g['rail']} {g['app']}"
    else:
        assert abs(g["app"]["l"]) <= 0.5 and g["rail"]["r"] <= 0.5, f"{where}: the home should start at the left edge {g['app']} {g['rail']}"
    sc = (g["stage"]["l"] + g["stage"]["r"]) / 2
    if g["pic"]:
        assert abs((g["pic"]["l"] + g["pic"]["r"]) / 2 - sc) <= 3, f"{where}: the globe isn't centered on its spot {g['pic']} {g['stage']}"
    assert g["start"]["r"] <= g["stage"]["l"] + g["stage"]["r"] and g["start"]["l"] >= 0, f"{where}: the start card left the window"


@pytest.mark.parametrize("w,h", SIZES)
def test_home_layout_at_laptop_and_app_window_sizes(site, w, h):
    s = site(lite=True, viewport={"width": w, "height": h}, wait=500)
    p = s.page
    p.evaluate("localStorage.setItem('cgcp.exam', %r)" % EXAM)
    p.reload()
    p.wait_for_timeout(3000)
    check_layout(p.evaluate(GEOM), f"{w}x{h}")


def test_globe_follows_the_window_when_it_changes_size_after_load(site):
    s = site(lite=True, viewport={"width": 1920, "height": 950}, wait=500)
    p = s.page
    p.evaluate("localStorage.setItem('cgcp.exam', %r)" % EXAM)
    p.reload()
    p.wait_for_timeout(3000)
    for w, h in [(1280, 620), (1536, 730), (1100, 750), (1920, 950)]:
        p.set_viewport_size({"width": w, "height": h})
        p.wait_for_timeout(900)
        check_layout(p.evaluate(GEOM), f"resized to {w}x{h}")


def test_balanced_globe_is_set_to_hold_still():
    src = (ROOT / "src" / "app.html").read_text(encoding="utf8")
    assert "AUTO=(reduced||GFX.tier>=1)?0:0.085" in src, "only High may turn the globe by itself"
    assert "if(t>=1) AUTO=0;" in src, "stepping down to Balanced must stop the spin"
    assert "GFX.tier===1&&fps<40?2" in src


def _lite_blocked(browser, base_url, blocked):
    """Lite home on a big sharp screen (it wants the biggest globe picture), with some picture files blocked,
    like a work network that blocks them or a laptop offline with only some sizes saved."""
    ctx = browser.new_context(viewport={"width": 1600, "height": 900}, device_scale_factor=2)
    ctx.add_init_script("try{localStorage.setItem('cgcp.lite','on')}catch(e){}")
    ctx.route("**/img/globe/*.webp", lambda r: r.abort() if blocked(r.request.url) else r.continue_())
    p = ctx.new_page()
    p.set_default_navigation_timeout(60000)
    p.goto(base_url)
    p.wait_for_timeout(4000)
    return ctx, p


def test_lite_globe_uses_another_size_when_its_picture_is_blocked(browser, base_url):
    """v2.92: the size this screen wants fails, a smaller one loads: show that one, not a grid with no map."""
    ctx, p = _lite_blocked(browser, base_url, lambda u: not u.endswith("-1000.webp"))
    try:
        assert p.evaluate("!document.querySelector('#gstill')"), "fell back to the drawn globe"
        src = p.evaluate("(document.querySelector('#gpic img')||{}).getAttribute&&document.querySelector('#gpic img').getAttribute('src')")
        assert src and src.endswith("-1000.webp"), src
    finally:
        ctx.close()


def test_lite_globe_is_drawn_when_no_picture_loads(browser, base_url):
    ctx, p = _lite_blocked(browser, base_url, lambda u: True)
    try:
        assert p.evaluate("!!document.querySelector('#gstill') && !document.querySelector('#gpic')")
    finally:
        ctx.close()


@pytest.mark.parametrize("w,h", [(1280, 720), (1280, 620)])
def test_promise_moves_above_the_wordmark_with_an_exam_card(site, w, h):
    """v2.92: on laptop sizes with the taller exam countdown card, "Which certs to take..." used to stay in place on a
    dark backing over the "My" of the wordmark. It now lifts above the word whenever it fits there."""
    s = site(lite=True, viewport={"width": w, "height": h}, wait=500)
    p = s.page
    p.evaluate("localStorage.setItem('cgcp.exam', %r)" % EXAM)
    p.reload()
    p.wait_for_timeout(3000)
    cls = p.eval_on_selector("#start", "e => e.className")
    assert "over" not in cls.split() and "split" in cls.split(), cls
    head, card = p.evaluate("""[document.querySelector('#start .st-head'), document.querySelector('#start .st-card')]
      .map(e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; })""")
    assert head[1] < card[0] - 100, f"promise {head} still sits on the wordmark just above the card {card}"
