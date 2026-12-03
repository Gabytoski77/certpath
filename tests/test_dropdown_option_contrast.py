"""v2.138: the command and answer lists in the PBQ engines must be readable when the browser draws its own list.

The page uses a dark color scheme, so Windows Chrome/Edge draw a <select>'s pop-up list dark. The engines forced the
options' text to #111 (near black), so the list looked black and an item only showed while the pointer was on it
(the highlight made it readable). Options now get a dark background and light text of their own."""
import re
from pathlib import Path

from test_pbq_engine import start as px_start, Q
from test_socsim import start as ss_start, tab as ss_tab
from test_pentestlab import start as pl_start, tab as pl_tab

VENDOR = Path(__file__).resolve().parent.parent / "vendor"
ENGINES = ["pbq-engine.js", "pentestlab.js", "socsim.js", "socsim-tools.js"]

CONTRAST = """s => { const sel = document.querySelector(s), o = sel.options[sel.options.length - 1], cs = getComputedStyle(o);
  const rgb = v => (v.match(/[\\d.]+/g) || []).slice(0, 4).map(Number);
  const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
    return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const fg = rgb(cs.color), bg = rgb(cs.backgroundColor);
  if (bg.length === 4 && bg[3] === 0) return 0;   // transparent: the browser picks the list color, so we can't trust it
  const a = lum(fg), b = lum(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }"""


def test_no_engine_forces_dark_option_text():
    for f in ENGINES:
        css = (VENDOR / f).read_text(encoding="utf8")
        for rule in re.findall(r"[^{}\"]*\boption\b[^{}\"]*\{[^}]*\}", css):
            m = re.search(r"(?<![-\w])color:\s*#([0-9a-fA-F]{3,6})", rule)
            if m:
                h = m.group(1)
                h = "".join(c * 2 for c in h) if len(h) == 3 else h
                assert sum(int(h[i:i + 2], 16) for i in (0, 2, 4)) > 3 * 160, (f, rule)
                assert "background" in rule, (f, rule)


def test_terminal_pbq_list_is_readable(site):
    tid = next(i for i, q in Q.items() if q.get("kind") == "term")
    w, p, _ = px_start(site, [tid])
    assert p.evaluate(CONTRAST, ".px-rsel") >= 4.5


def test_soc_simulator_list_is_readable(site):
    w, p, _ = ss_start(site)
    ss_tab(p, "vm")
    p.wait_for_selector("#ss-cs")
    assert p.evaluate(CONTRAST, "#ss-cs") >= 4.5


def test_pentest_lab_list_is_readable(site):
    w, p, _ = pl_start(site)
    pl_tab(p, "tm")
    p.wait_for_selector("#pl-rs-tm")
    assert p.evaluate(CONTRAST, "#pl-rs-tm") >= 4.5
