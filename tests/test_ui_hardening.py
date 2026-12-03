"""v2.137: fixes from the break-the-UI check (tests/break_ui/: worst-case saved data on small phones, a phone on its
side and 200% zoom). One test per fix; each failed before it.

1  home notices: at most 2 (the soonest retiring exam, and one row for every cert to renew); a crowded short phone drops
   the "Coast Guard can pay" line, then the vendor hexagons, and the globe never covers the wordmark
2  exam days by the calendar: in 3 minutes = today, tomorrow morning = tomorrow
3  Countdown advice never asks for more than 8 hours a day
4  Countdown date and time boxes side by side at 390 px
5  Paths tree goal tag inside a 320 px screen
6  planet tap circles don't overlap on phones
7  the strip fits a phone on its side
8  the LITE button's tap area is at least 24 px
9  no sideways scroll on DoD 8140 and a guide at 320 px
10 search's "No match" hint keeps its commas with the word before them"""
import datetime as dt
import json

import pytest

NOW = "2026-12-03T23:00:00"


def _seed(p, data, clock=None):
    if clock:
        p.clock.install(time=clock)
    for k, v in data.items():
        p.evaluate("([k, v]) => localStorage.setItem(k, v)", [k, v if isinstance(v, str) else json.dumps(v)])
    p.reload()
    p.wait_for_timeout(2200)


def _go(p, page):
    if not p.locator("#dk-rail [data-dk-go=%s]" % page).is_visible():
        p.click("[data-dk=explore]:visible")
        p.wait_for_timeout(500)
    p.click("#dk-rail [data-dk-go=%s]" % page)
    p.wait_for_timeout(700)


WIDE = "document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('#sh-scroll,#panel')].some(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1)"
# what sticks out past a panel's edge (not counting rows that scroll sideways on purpose): named in the failure message,
# because CI's fonts render a little wider than a local run (PR #127: a chip 0.47 px over here was 2 px over there)
OVER = """(() => { const out = []; for (const box of document.querySelectorAll('#sh-scroll, #panel')) { if (!box.offsetParent) continue;
  const edge = box.getBoundingClientRect().right;
  for (const e of box.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (!r.width || r.right <= edge + .01) continue;
    let sc = false; for (let q = e.parentElement; q && q !== box; q = q.parentElement) if (getComputedStyle(q).overflowX !== 'visible') { sc = true; break; }
    if (!sc) out.push(e.tagName + '.' + [...e.classList].join('.') + ' +' + (r.right - edge).toFixed(2) + 'px "' + (e.textContent || '').trim().slice(0, 30) + '"'); } }
  return out.slice(0, 5); })()"""
TYPICAL = {
    "cgcp.exam": {"c": "Security+", "d": "2026-12-04", "t": "08:00", "w": [0, 1, 2, 3, 4, 5, 6], "h": 1, "done": []},
    "cgcp.wallet": [{"c": "A+", "y": 2023, "m": 12, "ce": []}, {"c": "Network+", "y": 2023, "m": 12, "ce": []}],
}
HEAVY_WALLET = [{"c": c, "y": 2023, "m": 12, "ce": []} for c in ("A+", "Network+", "Security+", "CySA+", "PenTest+", "Cloud+", "Linux+", "Server+")]


# ---- 1 ----------------------------------------------------------------------------------------------------------
def test_home_shows_at_most_two_notices_and_groups_renewals(site):
    p = site("iphone13").page
    _seed(p, {"cgcp.wallet": HEAVY_WALLET}, clock=NOW)
    rows = p.locator("#st-ret .st-rt")
    assert rows.count() == 2, "1 retiring exam + 1 row for 7 renewals"
    t = rows.nth(1).inner_text()
    assert "A+, Network+ and 5 more need renewing" in t   # Server+ never expires: 7 due
    p.click("#st-ret .wal-rt [data-rt]")      # closing the row closes all 7
    p.reload()
    p.wait_for_timeout(2000)
    assert p.locator("#st-ret .wal-rt").count() == 0
    closed = json.loads(p.evaluate("localStorage.getItem('cgcp.retclosed')"))
    assert len([k for k in closed if k.startswith("wal|")]) == 7


def test_two_renewals_read_as_a_pair_and_one_keeps_its_own_row(site):
    p = site("iphone13").page
    _seed(p, {"cgcp.wallet": TYPICAL["cgcp.wallet"]}, clock=NOW)
    assert "A+ and Network+ need renewing" in p.inner_text("#st-ret .wal-rt")
    _seed(p, {"cgcp.wallet": TYPICAL["cgcp.wallet"][:1]})
    assert "A+ expires this month (Dec 2026)" in p.inner_text("#st-ret .wal-rt")


@pytest.mark.parametrize("w,h", [(375, 667), (360, 640), (320, 568), (390, 664)])
def test_a_crowded_short_phone_keeps_the_wordmark_clear(site, w, h):
    """A typical student (exam tomorrow, two certs to renew, CySA+ V3 retiring) left 54 px for the wordmark and globe at
    360x640 and nothing at 320x568: the globe and the headline sat on the wordmark."""
    p = site("iphone13", viewport={"width": w, "height": h}).page
    _seed(p, TYPICAL, clock=NOW)
    m = p.evaluate("""(() => { const hd = document.querySelector('header.top').getBoundingClientRect().bottom,
        cs = getComputedStyle(document.querySelector('#app')), st = document.querySelector('#start').getBoundingClientRect().top;
        return {hd, st, top: parseFloat(cs.getPropertyValue('--gy')) - parseFloat(cs.getPropertyValue('--gr'))}; })()""")
    assert m["st"] >= m["hd"] + 100, "the headline starts under the wordmark and globe: %s" % m
    assert m["top"] >= m["hd"] + 20, "the globe rises only behind the lower part of the wordmark: %s" % m
    assert p.locator("#start .st-card").is_visible() and p.locator("#start .st-links").is_visible()


def test_a_roomy_home_keeps_everything(site):
    p = site("iphone13").page
    assert p.locator("#start .st-cool").is_visible() and p.locator(".readout .ro-dots").is_visible()
    assert not p.evaluate("document.documentElement.className.includes('home-tight')")


# ---- 2 ----------------------------------------------------------------------------------------------------------
@pytest.mark.parametrize("d,t,word,badge", [("2026-12-03", "23:03", "is today", "0d"), ("2026-12-04", "08:00", "is tomorrow", "1d"),
                                            ("2026-12-04", "23:59", "is tomorrow", "1d"), ("2026-12-06", "00:30", "in 3 days", "3d")])
def test_exam_days_count_by_the_calendar(site, d, t, word, badge):
    p = site("desktop").page
    _seed(p, {"cgcp.exam": {"c": "Security+", "d": d, "t": t, "w": [1, 2, 3, 4, 5], "h": 1, "done": []}}, clock=NOW)
    assert ("Security+ " + word) in p.inner_text("#start .st-card .n")
    assert p.inner_text("#dk-rail [data-dk-days]") == badge


# ---- 3 ----------------------------------------------------------------------------------------------------------
def test_countdown_never_asks_for_more_than_8_hours_a_day(site):
    p = site("desktop").page
    _seed(p, {"cgcp.exam": {"c": "Security+", "d": "2026-12-04", "t": "08:00", "w": [0, 1, 2, 3, 4, 5, 6], "h": 1, "done": []}}, clock=NOW)
    _go(p, "exam")
    t = p.inner_text("#sv-exam")
    assert "Not enough time for the whole plan" in t and "h a day, add days" not in t


# ---- 4 ----------------------------------------------------------------------------------------------------------
def test_countdown_date_and_time_boxes_sit_side_by_side_at_390(site):
    p = site("iphone13").page
    _go(p, "exam")
    r = p.evaluate("""(() => { const d = document.querySelector('#ex-d').getBoundingClientRect(), t = document.querySelector('#ex-t').getBoundingClientRect(),
        f = document.querySelector('.ex-form').getBoundingClientRect(); return [d.right, t.left, t.right, f.right]; })()""")
    assert r[0] <= r[1] and r[2] <= r[3] + 1, r


# ---- 5 ----------------------------------------------------------------------------------------------------------
@pytest.mark.parametrize("goal", ["20 year career", "Network"])
def test_paths_goal_tag_fits_a_320_phone(site, goal):
    p = site("small320").page
    _seed(p, {"cgcp.mypath": {"exp": "sr", "goal": goal, "hpw": 10, "wgu": "no", "have": ["A+"]}})
    _go(p, "paths")
    assert not p.evaluate(WIDE)
    assert p.locator(".ptn-l em:visible").count() == 0, "phones show the goal in the small line"
    gs = p.locator(".ptn-gs:visible").first
    assert gs.count() and gs.evaluate("e => e.getBoundingClientRect().right") <= 320
    # the goal node is no taller than its neighbours, so it can't run into the next one
    hs = p.evaluate("[...document.querySelectorAll('#pt-tracks .ptn:not(.is-root) .ptn-l')].filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().height))")
    assert max(hs) <= sorted(hs)[len(hs) // 2] + 2, hs


# ---- 6, 8 ---------------------------------------------------------------------------------------------------------
def test_planet_tap_circles_and_lite_button_on_a_phone(site):
    p = site("iphone13").page
    circ = p.evaluate("""[...document.querySelectorAll('#labels .bl:not(.off) button')].map(b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2]; })""")
    assert circ
    for i, a in enumerate(circ):
        for b in circ[i + 1:]:
            assert ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .5 >= a[2] + b[2] - 1, "two planet tap circles overlap: %s %s" % (a, b)
    hit = p.evaluate("""(() => { const r = document.querySelector('.lite-pill').getBoundingClientRect(), x = r.left + r.width / 2;
        const on = y => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('.lite-pill'); };
        return [on(r.top - 3), on(r.bottom + 3), r.height]; })()""")
    assert hit[0] and hit[1] and hit[2] + 6 >= 24, "the tap area reaches 3 px past the %spx pill" % hit[2]


# ---- 7 ----------------------------------------------------------------------------------------------------------
def test_strip_fits_a_phone_on_its_side(site):
    p = site("iphone13", viewport={"width": 844, "height": 390}).page
    _go(p, "settings")
    r = p.evaluate("(() => { const s = document.querySelector('#dk-rail'); return [s.scrollHeight, s.clientHeight, [...s.querySelectorAll('button')].pop().getBoundingClientRect().bottom, innerHeight]; })()")
    assert r[0] <= r[1] + 1 and r[2] <= r[3], r


# ---- 9 ----------------------------------------------------------------------------------------------------------
@pytest.mark.parametrize("where", ["dod", "#guide/sc500"])
@pytest.mark.parametrize("h", [640, 568])
def test_no_sideways_scroll_at_320(site, where, h):
    vp = {"width": 320, "height": h}
    if where.startswith("#"):
        p = site("small320", path="index.html" + where, wait=3000, viewport=vp).page
    else:
        p = site("small320", viewport=vp).page
        _go(p, where)
    assert not p.evaluate(WIDE), p.evaluate(OVER)
    assert not p.evaluate(OVER), "nothing may stick out past the edge, even by less than a pixel (CI's fonts are wider)"


# ---- 10 ---------------------------------------------------------------------------------------------------------
def test_search_hint_keeps_its_commas(site):
    p = site("small320").page
    p.click("[data-dk=search]:visible")
    p.wait_for_selector("#srch.on")
    p.fill("#srch-in", "Benachrichtigungseinstellungen")
    p.wait_for_timeout(500)
    lines = p.evaluate("""[...document.querySelectorAll('.sr-empty p .nw')].map(s => { const r = s.getClientRects(); return [s.textContent, r.length]; })""")
    assert [x[0] for x in lines] == ["SY0-701,", "SIEM,"] and all(n == 1 for _, n in lines), lines


# ---- v2.139: leftovers from the same check --------------------------------------------------------------------------
NODES = """[...document.querySelectorAll('#pt-tracks .ptn')].filter(e => e.offsetParent && getComputedStyle(e).opacity !== '0')
  .map(e => { const r = e.getBoundingClientRect(); return [e.dataset.ptk, r.left, r.top, r.right, r.bottom]; })"""


def _no_node_overlap(p):
    n = p.evaluate(NODES)
    assert len(n) >= 4, n
    bad = [(a[0], b[0]) for i, a in enumerate(n) for b in n[i + 1:]
           if min(a[3], b[3]) - max(a[1], b[1]) > .5 and min(a[4], b[4]) - max(a[2], b[2]) > .5]
    assert not bad, "career tree tap areas overlap: %s" % bad
    assert min(r[4] - r[2] for r in n) >= 24, "a career tree tap area is under 24 px"


@pytest.mark.parametrize("device", ["small320", "iphone13"])
def test_career_tree_tap_areas_never_overlap(site, device):
    p = site(device).page
    _go(p, "paths")
    _no_node_overlap(p)                                   # the six fields
    most = p.evaluate("[...document.querySelectorAll('#pt-tracks .ptn.is-kid')].map(e => e.dataset.ptk)")
    for k in most:                                         # every field's jobs
        p.click("#pt-tracks .ptn[data-ptk='%s']" % k)
        p.wait_for_timeout(900)
        _no_node_overlap(p)
        p.click("#pt-tracks .ptn[data-ptk='it']")
        p.wait_for_timeout(900)


def test_planet_tap_circles_stay_on_screen_at_200_zoom(site):
    p = site("zoom200").page
    r = p.evaluate("""(() => { const box = document.getElementById('labels').getBoundingClientRect();
        return [...document.querySelectorAll('#labels .bl:not(.off) button')].map(b => { const r = b.getBoundingClientRect();
          return [b.getAttribute('aria-label'), Math.round(r.left - box.left), Math.round(box.right - r.right), Math.round(r.width)]; }); })()""")
    assert r
    for name, left, right, w in r:
        assert left >= -1 and right >= -1, "%s's tap circle runs off the screen: %s" % (name, (left, right, w))
        assert w >= 24, name


def test_home_text_links_have_24px_tap_areas(site):
    p = site("iphone13").page
    hit = p.evaluate("""(() => { const out = [];
        for (const e of [document.querySelector('.st-cool'), ...document.querySelectorAll('#st-links button')]) {
          if (!e || !e.offsetParent) continue;
          const r = e.getBoundingClientRect(), x = r.left + r.width / 2, extra = Math.max(0, (24 - r.height) / 2) - .5;
          const on = y => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
          out.push([e.textContent.trim().slice(0, 20), on(r.top - extra), on(r.bottom + extra)]); }
        return out; })()""")
    assert len(hit) >= 2, hit
    assert all(a and b for _, a, b in hit), hit
