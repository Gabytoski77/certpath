"""v2.143: phone fixes from a 500 px touch-screen check. Each test failed before the fix.

1  search's "Filter by path" chips show whole (the row was squeezed to half a chip in the phone's full-height card)
2  Funding's Copy buttons are at least 44 x 44 px on touch
3  source links (Funding, Colleges, DoD 8140) are at least 44 px tall with 8 px or more between rows
4  Countdown's "Hours per study day" buttons are at least 44 x 44 px
5  the path sheet's "Paths on the sheet" chips are at least 44 px tall
6  home footer links (Privacy, What's new, Install app) and the reminder's close are at least 44 x 44 px
7  DoD 8140 "What I hold" chips are at least 44 px tall
8  a 390 px phone with 200% text: one wide item no longer widens a whole page (Settings), and the Code Lab hub fits"""
import json

import pytest

PHONE = {"viewport": {"width": 500, "height": 800}}
NOW = "2026-12-03T23:00:00"

# [text, width, height] of each visible match
SIZES = """(sel) => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.getBoundingClientRect().width)
  .map(e => { const r = e.getBoundingClientRect(); return [(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30), Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; })"""


def _go(p, page):
    if not p.locator("#dk-rail [data-dk-go=%s]" % page).is_visible():
        p.click("[data-dk=explore]:visible")
        p.wait_for_timeout(500)
    p.click("#dk-rail [data-dk-go=%s]" % page)
    p.wait_for_timeout(800)


def _sizes(p, sel, n=1):
    s = p.evaluate(SIZES, sel)
    assert len(s) >= n, "expected at least %d visible %s, got %s" % (n, sel, s)
    return s


def _big(p, sel, w=44, h=44, n=1):
    s = _sizes(p, sel, n)
    small = [x for x in s if x[1] < w - .01 or x[2] < h - .01]
    assert not small, "under %dx%d px: %s" % (w, h, small)


def _phone(site, **kw):
    return site("iphone13", **{**PHONE, **kw}).page


# ---- 1 ----------------------------------------------------------------------------------------------------------
def test_search_path_chips_show_whole(site):
    p = _phone(site)
    p.click("[data-dk=search]:visible")
    p.wait_for_selector("#srch.on")
    p.wait_for_timeout(600)
    r = p.evaluate("""(() => { const row = document.getElementById('srch-chips'), b = row.getBoundingClientRect();
        return [row.scrollHeight, row.clientHeight, [...row.querySelectorAll('.sr-chip')].map(c => { const q = c.getBoundingClientRect();
          return [c.textContent, q.top >= b.top - .5 && q.bottom <= b.bottom + .5]; })]; })()""")
    assert r[0] <= r[1] + 1, "the chip row is cut off vertically: %s" % r[:2]
    assert len(r[2]) >= 6 and all(ok for _, ok in r[2]), r[2]
    _big(p, "#srch-chips .sr-chip", w=0, n=6)


# ---- 2, 3 -------------------------------------------------------------------------------------------------------
def _src_rows(p, sel):
    _big(p, sel, w=0, n=2)
    tops = sorted({round(t) for t in p.evaluate("(sel) => [...document.querySelectorAll(sel)].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().top)", sel)})
    hs = _sizes(p, sel)
    gaps = [b - a - hs[0][2] for a, b in zip(tops, tops[1:])]
    assert all(g >= 8 - .5 for g in gaps), "rows of source links less than 8 px apart: %s" % gaps


def test_funding_copy_buttons_and_source_links(site):
    p = _phone(site)
    _go(p, "cool")
    _big(p, "#sv-cool .copy", n=1)
    _src_rows(p, "#sv-cool .srcs a")


def test_colleges_source_links(site):
    p = _phone(site)
    _go(p, "cool")
    p.locator("[data-go=colleges]:visible").first.click()
    p.wait_for_timeout(1200)
    _src_rows(p, ".col-srcs a")


def test_dod_source_links_and_what_i_hold_chips(site):
    p = _phone(site)
    _go(p, "dod")
    _src_rows(p, "#sv-dod .srcs a")
    _big(p, ".q8-certs button", w=0, n=3)


# ---- 4 ----------------------------------------------------------------------------------------------------------
def test_countdown_hours_buttons(site):
    p = _phone(site)
    _go(p, "exam")
    _big(p, ".ex-hseg button", n=4)
    # the line under the picked one still sits right under its label
    r = p.evaluate("""(() => { const s = document.querySelector('.ex-hseg'), b = s.querySelector('[aria-pressed=true]'), i = s.querySelector('.seg-ind');
        return [b.getBoundingClientRect().bottom, i.getBoundingClientRect().bottom]; })()""")
    assert abs(r[0] - r[1]) <= 1, r


# ---- 5 ----------------------------------------------------------------------------------------------------------
def test_path_sheet_chips(site):
    p = _phone(site)
    _go(p, "paths")
    p.locator(".ps-cta:visible").first.click()
    p.wait_for_timeout(1000)
    _big(p, "#ps-chips .sr-chip", w=0, n=2)


# ---- 6 ----------------------------------------------------------------------------------------------------------
@pytest.mark.parametrize("w", [500, 390, 320])
def test_home_footer_links_and_reminder_close(site, w):
    p = site("iphone13", viewport={"width": w, "height": 800}).page
    p.clock.install(time=NOW)
    p.evaluate("localStorage.setItem('cgcp.wallet', %r)" % json.dumps([{"c": "A+", "y": 2023, "m": 12, "ce": []}]))
    p.reload()
    p.wait_for_timeout(2200)
    p.evaluate("document.querySelectorAll('.inst-w').forEach(w => w.hidden = false)")   # Install app shows only when the browser offers it
    _big(p, "#st-ret .st-rt button[data-rt]")
    # the footer links keep their small look; a 44 x 44 px tap area is centred on each one, reaches its own link, and
    # no two of them touch
    r = p.evaluate("""[...document.querySelectorAll('.m-disc .pv-link, .st-disc .pv-link')].filter(e => e.offsetParent).map(e => {
        const q = e.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + q.height / 2, w = Math.max(q.width, 44) / 2 - 1, h = 21;
        const hits = [[cx - w, cy], [cx + w, cy], [cx, cy - h], [cx, cy + h]].filter(([x, y]) => y < innerHeight && x < innerWidth).map(([x, y]) => {   // past the screen's edge there's nothing to tap
           const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); });
        return [e.textContent.trim(), cx - w - 1, cy - 22, cx + w + 1, cy + 22, hits.every(Boolean)]; })""")
    assert len(r) >= 3, r
    assert all(x[5] for x in r), "a footer link's 44 px tap area doesn't reach it: %s" % r
    for i, a in enumerate(r):
        for b in r[i + 1:]:
            assert max(b[1] - a[3], a[1] - b[3], b[2] - a[4], a[2] - b[4]) >= 4, "two footer tap areas are under 4 px apart: %s" % r


def test_desktop_footer_and_copy_buttons_are_unchanged(site):
    p = site("desktop").page
    assert _sizes(p, ".st-disc .pv-link, .m-disc .pv-link")[0][2] < 30
    _go(p, "cool")
    assert _sizes(p, "#sv-cool .copy")[0][2] < 40


# ---- 8 ----------------------------------------------------------------------------------------------------------
TEXT200 = """addEventListener('DOMContentLoaded', () => { const s = document.createElement('style');
  s.textContent = '.sv .set-sum{font-size:40px!important}.lb-uh .lb-mono{font-size:30px!important}'; document.head.appendChild(s); });"""


@pytest.mark.parametrize("page", ["settings", "lab"])
def test_big_text_does_not_widen_a_page(site, page):
    p = site("iphone13")
    p.context.add_init_script(TEXT200)
    p.page.reload()
    p.page.wait_for_timeout(2200)
    _go(p.page, page)
    r = p.page.evaluate("""(() => { const v = [...document.querySelectorAll('.sv')].find(e => e.offsetParent), sh = document.getElementById('sh-scroll');
        let m = 0; for (const e of v.querySelectorAll('*')) { let sc = false; for (let q = e.parentElement; q && q !== v; q = q.parentElement) if (getComputedStyle(q).overflowX !== 'visible') { sc = true; break; }
          if (!sc && !e.closest('.set-sum,.lb-mono')) m = Math.max(m, e.getBoundingClientRect().right); }
        return [m, sh.getBoundingClientRect().right]; })()""")
    assert r[0] <= r[1] + .5, "the page is wider than the screen: %s" % r
