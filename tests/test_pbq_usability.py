"""v2.111 usability sweep: every PBQ type inside the practice exam, on a Coast Guard laptop screen (1366x768 at 125%
scaling leaves about 1093x520 for the page) and at 200% zoom.

For each type: nothing scrolls sideways, and every control (buttons, dropdowns, check boxes, text boxes, the exam's own
Back/Next/Flag buttons) can be reached: scrolled into view, the click lands on it and not on something covering it."""
import pytest

from conftest import DEVICES
from test_pbq_engine import start as px_start, Q
from test_socsim import start as ss_start
from test_pentestlab import start as pl_start

DEVICES.setdefault("cglaptop", dict(viewport={"width": 1093, "height": 520}, device_scale_factor=1.25))

KINDS = ["logsel", "rules", "term", "diagram"]

REACH = """() => {
  const body = document.getElementById('mx-body'), dlg = document.getElementById('mx');
  const out = {side: body.scrollWidth > body.clientWidth + 1, bad: [], n: 0};
  const ctl = [...dlg.querySelectorAll('button, select, input, textarea, [role=checkbox], [role=option]')]
    .filter(c => c.offsetParent !== null && !c.closest('#pk') && getComputedStyle(c).visibility !== 'hidden');
  for (const c of ctl) {
    c.scrollIntoView({block: 'center', inline: 'center'});
    const r = c.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    out.n++;
    const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 2), y = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 2);
    const e = document.elementFromPoint(x, y);
    const ok = e && (e === c || c.contains(e) || ((c.tagName === 'SELECT' || c.readOnly) && e.contains(c) && e.querySelectorAll('select,input,textarea').length <= 3));
    if (!ok) out.bad.push((c.id || c.className || c.tagName) + ' covered by ' + (e ? (e.id || e.className || e.tagName) : 'nothing'));
  }
  return out;
}"""


def check(p, what):
    p.wait_for_timeout(600)
    r = p.evaluate(REACH)
    assert not r["side"], what + ": the exam scrolls sideways"
    assert r["n"] > 3, what + ": no controls found"
    assert not r["bad"], what + ": " + "; ".join(r["bad"][:6])


@pytest.mark.parametrize("device", ["cglaptop", "zoom200"])
@pytest.mark.parametrize("kind", KINDS)
def test_engine_pbq_reachable(site, kind, device):
    tid = next(i for i, q in Q.items() if q.get("kind") == kind)
    w, p, _ = px_start(site, [tid], device)
    check(p, kind + " at " + device)


@pytest.mark.parametrize("device", ["cglaptop", "zoom200"])
def test_soc_simulator_reachable(site, device):
    w, p, _ = ss_start(site, device=device)
    check(p, "socsim at " + device)


@pytest.mark.parametrize("device", ["cglaptop", "zoom200"])
def test_pentest_lab_reachable(site, device):
    w, p, _ = pl_start(site, device=device)
    check(p, "pentestlab at " + device)
