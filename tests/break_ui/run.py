"""Break-the-UI check (dev only). Opens every main screen of the built site for each saved-data state
(fixtures.py: demo, worst, one, today) on each screen setup, and measures what breaks:

  sideways   the page (or a panel that isn't meant to scroll sideways) is wider than the screen
  clipped    text cut off by its box (overflow hidden) with no ellipsis
  cut-off    text that ends in ... with no way to read the rest (no title / aria-label)
  offscreen  a button or link partly outside the screen (and not in a sideways-scrolling row)
  overlap    two buttons/links on top of each other, or text running under a button
  small-tap  a button or link smaller than 24 x 24 px (WCAG 2.2 target size) on touch screens
  small-input  a text field under 16 px on a touch screen (the phone zooms in when it's tapped)
  raw        "undefined", "NaN", "null" or "[object Object]" shown to the user
  plural     "1 days", "1 certs" ...

Usage: python3 tests/break_ui/run.py http://localhost:8765/ [--only env,env] [--shots DIR]
Writes findings to tests/break_ui/out/findings.json (and screenshots to --shots). Needs a server on the built site
(python3 tests/ghp_server.py 8765)."""
import argparse
import json
import os
import pathlib
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from fixtures import states  # noqa: E402

ENVS = {
    # name: context options, Lite?
    "phone390": (dict(viewport={"width": 390, "height": 664}, device_scale_factor=2, is_mobile=True, has_touch=True), True),
    "phone320": (dict(viewport={"width": 320, "height": 568}, device_scale_factor=2, is_mobile=True, has_touch=True), True),
    # v2.143: two more phone widths, and a 390 px phone with its text size setting at 200% (see TEXT200)
    "phone375": (dict(viewport={"width": 375, "height": 667}, device_scale_factor=2, is_mobile=True, has_touch=True), True),
    "phone390-text200": (dict(viewport={"width": 390, "height": 664}, device_scale_factor=2, is_mobile=True, has_touch=True), True),
    "landscape": (dict(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True), True),
    "zoom200": (dict(viewport={"width": 640, "height": 400}, device_scale_factor=2), True),   # a 1280 x 800 laptop at 200%
    "laptop": (dict(viewport={"width": 1280, "height": 800}), True),
    # v2.139: Normal (3D globe) mode; run with --home-only (the inner pages are the same in both modes)
    "phone390-3d": (dict(viewport={"width": 390, "height": 664}, device_scale_factor=2, is_mobile=True, has_touch=True), False),
    "phone320-3d": (dict(viewport={"width": 320, "height": 568}, device_scale_factor=2, is_mobile=True, has_touch=True), False),
    "landscape-3d": (dict(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True), False),
    "zoom200-3d": (dict(viewport={"width": 640, "height": 400}, device_scale_factor=2), False),
    "laptop-3d": (dict(viewport={"width": 1280, "height": 800}), False),
}
# Envs that double every font size, like Android's text size setting (it scales px sizes too). Line heights set in px
# scale with them; layout boxes do not.
TEXT200 = {"phone390-text200"}
TEXT200_JS = r"""(() => { const done = new WeakMap();   // element -> its font size before doubling
  const run = () => { const todo = [];
    for (const e of document.querySelectorAll('body, body *')) if (!done.has(e)) { const s = getComputedStyle(e), p = e.parentElement;
      todo.push([e, s.fontSize, s.lineHeight, e !== document.body && p ? getComputedStyle(p).fontSize : null]); }
    for (const [e, f, lh, pf] of todo) { done.set(e, f);   // read everything first, then write
      if (f === pf) { e.style.setProperty('font-size', 'inherit', 'important'); continue; }   // same size as its parent: follow it
      e.style.setProperty('font-size', (parseFloat(f) * 2) + 'px', 'important');
      if (lh.endsWith('px')) e.style.setProperty('line-height', (parseFloat(lh) * 2) + 'px', 'important'); } };
  addEventListener('DOMContentLoaded', () => { run(); new MutationObserver(run).observe(document.body, {childList: true, subtree: true}); });
})();"""
PAGES = ["paths", "exam", "wallet", "compare", "cool", "dod", "mine", "out", "settings", "lab"]

DETECT = r"""() => {
  const W = innerWidth, H = innerHeight, touch = matchMedia('(pointer:coarse)').matches, out = [];
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && !e.closest('[hidden],[aria-hidden=true],.vh,.sr-only'); };
  const name = e => { let s = e.tagName.toLowerCase(); if (e.id) s += '#' + e.id; const c = [...e.classList].slice(0, 2).join('.'); if (c) s += '.' + c;
    const p = e.closest('[id]'); if (p && p !== e) s = '#' + p.id + ' ' + s; return s; };
  const txt = e => (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 70);
  const inScroller = e => { for (let p = e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p);
      if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) return p; } return null; };
  const inVisibleArea = e => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < H * 3; };

  // page wider than the screen
  if (document.documentElement.scrollWidth > W + 1) out.push({k: 'sideways', w: 'page', t: 'page is ' + document.documentElement.scrollWidth + 'px wide on a ' + W + 'px screen'});
  for (const s of ['#sh-scroll', '#p-body', '#panel', '#app', '#lb']) { const e = document.querySelector(s);
    if (e && vis(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible') out.push({k: 'sideways', w: s, t: s + ' content is ' + e.scrollWidth + 'px in a ' + e.clientWidth + 'px box'}); }

  const all = [...document.querySelectorAll('body *')].filter(e => !['SCRIPT','STYLE','svg','path','CANVAS','SOURCE','BR'].includes(e.tagName));
  for (const e of all) {
    if (!vis(e) || !inVisibleArea(e)) continue;
    const s = getComputedStyle(e), hasText = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (hasText) {
      const clipX = (s.overflowX === 'hidden' || s.overflowX === 'clip') && e.scrollWidth > e.clientWidth + 2;
      const clipY = (s.overflowY === 'hidden' || s.overflowY === 'clip') && e.scrollHeight > e.clientHeight + 3 && !s.webkitLineClamp?.match(/\d/);
      const ell = s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none');
      if ((clipX || clipY) && !ell) out.push({k: 'clipped', w: name(e), t: '"' + txt(e) + '" needs ' + e.scrollWidth + 'x' + e.scrollHeight + ', box ' + e.clientWidth + 'x' + e.clientHeight});
      else if ((clipX || (ell && e.scrollHeight > e.clientHeight + 3)) && ell && !e.title && !e.closest('[title],[aria-label]')) out.push({k: 'cut-off', w: name(e), t: '"' + txt(e) + '" ends in ... and the rest can\'t be read'});
      const raw = (e.childNodes.length && [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ')) || '';
      if (/\b(undefined|NaN|null)\b|\[object Object\]/.test(raw)) out.push({k: 'raw', w: name(e), t: raw.trim().slice(0, 80)});
      const pl = raw.match(/(?:^|[^\d.,])1 (days|certs|labs|hours|minutes|questions|objectives|weeks|months|years|activities|CEUs|items|guides|steps|rows|exams|domains|ticks)\b/);
      if (pl) out.push({k: 'plural', w: name(e), t: raw.trim().slice(0, 80)});
    }
  }
  // only controls a person can see and tap: at least one of 5 points on it is not covered by something else
  const onTop = e => { const r = e.getBoundingClientRect();
    return [[.5,.5],[.15,.5],[.85,.5],[.5,.2],[.5,.8]].some(([fx, fy]) => { const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= W || y >= H) return false; const t = document.elementFromPoint(x, y); return t && (e === t || e.contains(t)); }); };
  const acts = [...document.querySelectorAll('button, a[href], input, select, summary, [role=button], [role=tab], [tabindex="0"]')].filter(e => vis(e) && inVisibleArea(e) && onTop(e));
  for (const e of acts) {
    const r = e.getBoundingClientRect();
    if ((r.right > W + 1 || r.left < -1) && !inScroller(e)) out.push({k: 'offscreen', w: name(e), t: '"' + txt(e) + '" spans ' + Math.round(r.left) + '..' + Math.round(r.right) + ' on a ' + W + 'px screen'});
    if (touch && (r.width < 24 || r.height < 24) && !e.closest('p, li > a:only-child') && e.tagName !== 'A') out.push({k: 'small-tap', w: name(e), t: '"' + txt(e) + '" is ' + Math.round(r.width) + 'x' + Math.round(r.height)});
  }
  // v2.143: phones zoom the page when you tap a field whose text is under 16 px
  if (touch) for (const e of document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]), select, textarea'))
    if (vis(e) && inVisibleArea(e) && parseFloat(getComputedStyle(e).fontSize) < 15.9) out.push({k: 'small-input', w: name(e), t: 'field text is ' + getComputedStyle(e).fontSize});
  // overlaps between controls (the top one is what a tap hits)
  for (let i = 0; i < acts.length; i++) for (let j = i + 1; j < acts.length; j++) {
    const a = acts[i], b = acts[j]; if (a.contains(b) || b.contains(a)) continue;
    const r = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    const ix = Math.min(r.right, q.right) - Math.max(r.left, q.left), iy = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
    if (ix > 3 && iy > 3) {
      const cx = Math.max(r.left, q.left) + ix / 2, cy = Math.max(r.top, q.top) + iy / 2;
      if (cy < 0 || cy > H) continue;
      const top = document.elementFromPoint(cx, cy);
      if (top && (a.contains(top) || b.contains(top))) out.push({k: 'overlap', w: name(a) + ' / ' + name(b), t: '"' + txt(a) + '" and "' + txt(b) + '" overlap ' + Math.round(ix) + 'x' + Math.round(iy) + 'px'});
    }
  }
  return out;
}"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("base")
    ap.add_argument("--only", default="")
    ap.add_argument("--states", default="demo,worst,one,today")
    ap.add_argument("--shots", default="")
    ap.add_argument("--home-only", action="store_true")
    a = ap.parse_args()
    envs = [e for e in ENVS if not a.only or e in a.only.split(",")]
    S = states()
    findings, errors = [], []
    shots = pathlib.Path(a.shots) if a.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        kw = {"args": ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
        if os.environ.get("CHROME_PATH"):
            kw["executable_path"] = os.environ["CHROME_PATH"]
        b = p.chromium.launch(**kw)
        for env in envs:
            opts, lite = ENVS[env]
            for st in a.states.split(","):
                ctx = b.new_context(bypass_csp=True, **opts)
                data = {k: v for k, v in S[st].items() if v is not None}
                data["cgcp.lite"] = "on" if lite else "off"
                ctx.add_init_script("try{if(location.protocol.startsWith('http')&&!sessionStorage.getItem('bu')){sessionStorage.setItem('bu','1');localStorage.clear();"
                                    "const d=%s;for(const k in d)localStorage.setItem(k,d[k]);}sessionStorage.setItem('cgcp.splash','1');}catch(e){}" % json.dumps(data))
                if env in TEXT200:
                    ctx.add_init_script(TEXT200_JS)
                pg = ctx.new_page()
                pg.on("pageerror", lambda e, env=env, st=st: errors.append("%s/%s: %s" % (env, st, e)))

                def check(screen):
                    pg.wait_for_timeout(500)
                    for f in pg.evaluate(DETECT):
                        f.update(env=env, state=st, screen=screen)
                        findings.append(f)
                    if shots:
                        pg.screenshot(path=str(shots / ("%s-%s-%s.png" % (env, st, screen))))

                def home():
                    pg.goto(a.base + "index.html")
                    pg.wait_for_timeout(1800)

                def page(go):
                    home()
                    if not pg.locator("#dk-rail [data-dk-go=%s]" % go).is_visible():
                        pg.click("[data-dk=explore]:visible")
                        pg.wait_for_timeout(500)
                    pg.click("#dk-rail [data-dk-go=%s]" % go)
                    pg.wait_for_timeout(700)

                try:
                    home(); check("home")
                    for go in ([] if a.home_only else PAGES):
                        try:
                            page(go); check(go)
                        except Exception as e:
                            errors.append("%s/%s/%s: could not open (%s)" % (env, st, go, str(e).splitlines()[0][:120]))
                    if st in ("demo", "worst") and not a.home_only:
                        # search: a long query that matches, and one that matches nothing
                        for label, q in (("search-long", "Cloud and AI Security Engineer SC-500 practice exam"), ("search-none", "Benachrichtigungseinstellungen")):
                            home()
                            pg.click("[data-dk=search]:visible"); pg.wait_for_selector("#srch.on")
                            pg.fill("#srch-in", q); check(label)
                        # a vendor page with the most certs, and the guide with the longest name
                        home()
                        if pg.locator(".crest").first.is_visible():
                            pg.click(".crest >> nth=0")
                        else:   # a crowded short phone hides the hexagons (v2.137): Browse vendors opens the first vendor
                            pg.click("#start [data-st=vendors]")
                        pg.wait_for_timeout(900); check("vendor-comptia")
                        pg.goto("about:blank"); pg.goto(a.base + "index.html#guide/sc500"); pg.wait_for_timeout(2500); check("guide-sc500")
                        pg.goto("about:blank"); pg.goto(a.base + "index.html#guide/sal2"); pg.wait_for_timeout(2500); check("guide-sal2")
                except Exception as e:
                    errors.append("%s/%s: %s" % (env, st, str(e).splitlines()[0][:160]))
                ctx.close()
                print("done", env, st, len(findings), file=sys.stderr, flush=True)
        b.close()
    out = pathlib.Path(__file__).parent / "out"
    out.mkdir(exist_ok=True)
    (out / "findings.json").write_text(json.dumps({"findings": findings, "errors": errors}, indent=1, ensure_ascii=False))
    print(json.dumps({"findings": len(findings), "errors": errors[:20]}, indent=1))


if __name__ == "__main__":
    main()
