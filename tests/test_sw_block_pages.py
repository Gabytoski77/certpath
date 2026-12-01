"""v2.119: a network's block page or a Wi-Fi sign-in page must never be saved in place of a site file.

Such networks often answer ANY address with their own HTML page and status 200. Before v2.119 the service worker saved
that page under the file's address; a guide or PBQ engine (saved under its hash) then stayed broken on that device until
the next release, and the saved app itself could be replaced (found in the Nov 30, 2026 audit; the CG laptop issue).
Here each case is played with a fake block page, then the network is healthy again."""
import re

from conftest import VERSION_LABEL, open_search
from test_offline import _wait_for_sw, _sw_code

BLOCK = "<html><body><h1>Access blocked by network policy</h1></body></html>"


def _ready(site, **kw):
    w = site(wait=1500, **kw)
    p = w.page
    p.evaluate("navigator.serviceWorker.ready")
    p.reload()
    _wait_for_sw(p)
    p.wait_for_timeout(1500)
    return w, p


def _cached(p, part):
    """[(cache, url, content-type)] for every saved request whose address contains part"""
    return p.evaluate("""async (part) => { const out = [];
      for (const k of await caches.keys()) { const c = await caches.open(k);
        for (const r of await c.keys()) if (r.url.includes(part)) out.push([k, r.url, (await c.match(r)).headers.get('content-type')]); }
      return out; }""", part)


def _block(w, pattern):
    hits = []

    def answer(route):
        hits.append(route.request.url)
        route.fulfill(status=200, content_type="text/html", body=BLOCK)
    w.context.route(pattern, answer)
    return hits


def _open_guide_start(p, name):
    open_search(p, name)
    p.keyboard.press("Enter")


def test_blocked_guide_says_so_is_not_saved_and_opens_once_the_network_allows_it(site):
    w, p = _ready(site)
    hits = _block(w, "**/guides/linuxe.json*")
    _open_guide_start(p, "linux essentials")
    p.wait_for_selector("#guide .g-load-retry", timeout=20000)
    assert hits, "the guide file was not requested"
    assert "network blocked this file" in p.inner_text("#guide .g-load"), "the message must say the network blocked it"
    assert all("html" not in (ct or "") for _, _, ct in _cached(p, "guides/linuxe")), "a block page was saved as the guide"
    w.context.unroute("**/guides/linuxe.json*")
    p.click("#guide .g-load-retry")
    p.wait_for_selector("#guide #g-obj", state="attached", timeout=20000)
    w.errors.clear()   # the blocked answer is on purpose


def test_bad_copy_saved_by_an_older_version_is_dropped(site, base_url):
    """Devices that already saved a block page (v2.118 and older) heal: the bad copy is dropped and fetched again."""
    w, p = _ready(site)
    _open_guide_start(p, "linux essentials")          # open it once, so its real address is saved
    p.wait_for_selector("#guide #g-obj", state="attached", timeout=20000)
    saved = _cached(p, "guides/linuxe")
    assert saved, "the guide was not saved"
    full = saved[0][1]
    p.reload()
    _wait_for_sw(p)
    p.evaluate("""async ([u, html]) => { for (const k of await caches.keys()) { const c = await caches.open(k);
      await c.put(u, new Response(html, {headers: {'content-type': 'text/html'}})); } }""", [full, BLOCK])
    _open_guide_start(p, "linux essentials")
    p.wait_for_selector("#guide #g-obj", state="attached", timeout=20000)
    assert all("html" not in (ct or "") for _, _, ct in _cached(p, "guides/linuxe"))


def test_blocked_bank_says_so_and_is_not_saved(site):
    w, p = _ready(site)
    open_search(p, "security+")
    p.keyboard.press("Enter")
    p.wait_for_selector("#guide #g-obj", state="attached", timeout=20000)
    _block(w, "**/qbank/*.json")
    btn = p.locator("#mxp button").first
    btn.scroll_into_view_if_needed()
    btn.click()
    # a function, not a bare expression: Playwright evals a bare expression on every poll, and the site's CSP blocks eval
    p.wait_for_function("()=>!!document.getElementById('toast') && /network blocked this file/.test(document.getElementById('toast').textContent)", timeout=15000)
    assert all("html" not in (ct or "") for _, _, ct in _cached(p, "qbank/"))
    w.errors.clear()


def test_block_page_never_replaces_the_saved_app(site, base_url):
    w, p = _ready(site)
    home = lambda u: u.rstrip("/") == base_url.rstrip("/") or u.endswith("/index.html")  # noqa: E731
    _block(w, home)
    p.reload()               # opens from the saved copy; the background check gets the block page
    p.wait_for_timeout(3000)
    w.context.unroute(home)
    w.context.set_offline(True)
    try:
        p.reload()
        p.wait_for_timeout(2000)
        assert VERSION_LABEL in p.inner_text("body"), "the saved app was replaced by the block page"
    finally:
        w.context.set_offline(False)


def test_other_addresses_show_what_the_network_answered(site, base_url):
    """Opening a site file directly on a blocking network shows the network's message, not the app (Nov 29 confusion)."""
    w, p = _ready(site)
    w.context.route("**/qbank/cv0-004.json", lambda r: r.fulfill(status=403, content_type="text/html", body=BLOCK))
    p.goto(base_url + "qbank/cv0-004.json")
    p.wait_for_timeout(1000)
    assert "Access blocked by network policy" in p.inner_text("body")
    w.errors.clear()


def test_sw_checks_the_file_type_everywhere_it_saves():
    code = _sw_code()
    assert "addAll" not in code, "install must check each file, not addAll"
    assert code.count("typeOk(") >= 4, "install, carry-over, the saved-copy check and the network save must all check the type"
    assert code.count("appOk(") >= 3, "install, the first open and the background check must only save the real app page"
    assert re.search(r"res\.redirected", code), "redirected answers (sign-in pages) must not be saved"
