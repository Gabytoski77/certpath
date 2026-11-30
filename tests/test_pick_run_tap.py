"""v2.116: on a phone, picking a command from the list and tapping Run must not open the list again.

Run used to put focus back on the <select> after every command. On a phone, focusing a <select> from a tap opens its
picker, so the list popped up again by itself. Now a tap leaves focus alone; a mouse click still returns focus to the
list (keyboard and mouse users pick the next command straight away)."""
from test_pbq_engine import start as px_start, Q
from test_socsim import start as ss_start, tab as ss_tab
from test_pentestlab import start as pl_start, tab as pl_tab

FOCUSED_ID = "document.activeElement && (document.activeElement.id || document.activeElement.className)"


def _choose(p, sel, text):
    """Set the native <select> the way a phone picker does (phones keep native pickers)."""
    p.evaluate("""([s, t]) => { const e = document.querySelector(s);
      const o = [...e.options].find(o => o.value.includes(t)); e.value = o.value; e.dispatchEvent(new Event('change', {bubbles: true})); }""", [sel, text])


def test_terminal_pbq_run_tap_does_not_refocus_the_list(site):
    tid = next(i for i, q in Q.items() if q.get("kind") == "term")
    w, p, _ = px_start(site, [tid], device="iphone13")
    _choose(p, ".px-rsel", "help")
    p.locator(".px-rgo").tap()
    p.wait_for_timeout(200)
    assert "Commands in this lab" in p.inner_text(".px-scr")
    assert not p.evaluate("document.activeElement.classList.contains('px-rsel')"), p.evaluate(FOCUSED_ID)
    # Run with nothing picked: the message shows, the list still does not open
    p.locator(".px-rgo").tap()
    p.wait_for_timeout(150)
    assert not p.evaluate("document.activeElement.classList.contains('px-rsel')")


def test_terminal_pbq_run_click_still_returns_focus_on_a_computer(site):
    tid = next(i for i, q in Q.items() if q.get("kind") == "term")
    w, p, _ = px_start(site, [tid])
    _choose(p, ".px-rsel", "help")
    p.locator(".px-rgo").click()
    p.wait_for_timeout(200)
    assert p.evaluate("document.activeElement.classList.contains('px-rsel')")


def test_soc_simulator_run_tap_does_not_refocus_the_list(site):
    w, p, _ = ss_start(site, device="iphone13")
    ss_tab(p, "vm")
    p.wait_for_selector("#ss-cs")
    _choose(p, "#ss-cs", "help")
    p.locator("#ss-cgo").tap()
    p.wait_for_timeout(200)
    assert p.evaluate("document.activeElement && document.activeElement.id") != "ss-cs"


def test_pentest_lab_run_tap_does_not_refocus_the_list(site):
    w, p, _ = pl_start(site, device="iphone13")
    pl_tab(p, "tm")
    p.wait_for_selector("#pl-rs-tm")
    _choose(p, "#pl-rs-tm", "help")
    p.locator("#pl-p-tm .pl-rgo").tap()
    p.wait_for_timeout(300)
    assert p.evaluate("document.activeElement && document.activeElement.id") != "pl-rs-tm"
