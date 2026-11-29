"""Leaving a hands-on exam question must not change the home screen (v2.110 fix).

The SOC Simulator tool screens used class names (st-links, st-act, st-disc) that the home screen also uses, and their styles
stayed loaded after the exam closed: the home footer spread down the middle of the page and the tagline slid over the
wordmark. The simulator and Pentest Lab clocks also kept ticking after the exam closed and threw an error every second.
Now the tool styles only apply inside the simulator (.ss), the clashing names are renamed, and both clocks stop on close.
The site fixture fails a test on any page error, so these tests also prove the clocks stopped."""
import pytest
from conftest import open_guide


def home(p):
    for _ in range(4):
        if p.is_visible("#p-back"):
            p.click("#p-back")
        elif p.is_visible("#g-nav-back"):
            p.click("#g-nav-back")
        else:
            break
        p.wait_for_timeout(1200)
    p.wait_for_timeout(1500)


def layout(p):
    return p.evaluate("""()=>{
      const r = s => { const e = document.querySelector(s); if (!e || !e.offsetParent) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.left), Math.round(b.width), Math.round(b.height)]; };
      const c = s => { const e = document.querySelector(s); return e ? [getComputedStyle(e).display, getComputedStyle(e).gridTemplateColumns, getComputedStyle(e).listStyleType] : null; };
      return { links: r('.st-links'), act: r('#st-act'), foot: r('.foot'), linksCss: c('.st-links'), actCss: c('.st-act'), discCss: c('.st-disc') };
    }""")


@pytest.mark.parametrize("gid,kind", [("sal1", "ss"), ("pt1", "pl")])
def test_home_is_unchanged_after_a_hands_on_question(site, gid, kind):
    w = site("iphone13", lite=False, service_workers="block")
    p = w.page
    p.wait_for_selector("#splash", state="detached", timeout=60000)
    open_guide(p, gid); home(p)
    before = layout(p)
    open_guide(p, gid)
    p.click('#mxp [data-mx="full"]'); p.wait_for_selector("#mx[open]")
    for _ in range(40):
        if p.locator("#mx-body ." + kind).count():
            break
        p.click("#mx-next"); p.wait_for_timeout(120)
    assert p.locator("#mx-body ." + kind).count() == 1
    p.wait_for_timeout(2500)                      # let the clock tick a couple of times
    p.click("#mx-x"); p.wait_for_timeout(600)
    home(p)
    p.wait_for_timeout(3000)                      # a stale clock would throw here; the fixture fails on page errors
    assert layout(p) == before


def test_tool_styles_only_apply_inside_the_simulator(site):
    w = site("desktop", lite=True, service_workers="block")
    p = w.page
    p.evaluate("()=>new Promise(r=>{window.SOCSIM=window.SOCSIM;const s=document.createElement('script');s.src='vendor/socsim.js';s.onload=()=>{const t=document.createElement('script');t.src='vendor/socsim-tools.js';t.onload=r;document.head.appendChild(t);};document.head.appendChild(s);})")
    css = p.evaluate("document.getElementById('socsim-tools-css').textContent")
    rules = [r for r in css.replace("}", "}\n").split("\n") if "{" in r and not r.strip().startswith("@")]
    assert rules and all(sel.strip().startswith(".ss ") for r in rules for sel in r.split("{")[0].split(",")), "every tool rule is scoped to .ss"
    p.evaluate("()=>{const d=document.createElement('div');d.className='st-box';d.id='zz';document.body.appendChild(d);}")
    assert p.evaluate("getComputedStyle(document.getElementById('zz')).borderTopStyle") == "none", "a st-box outside the simulator gets no tool styles"
