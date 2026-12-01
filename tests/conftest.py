"""Shared setup for the MyNextCert browser tests (pytest + Playwright, Chromium).

Every page opened through the `site` fixture is watched for:
  * JavaScript errors and console errors,
  * requests to any outside server (the site must load nothing from outside),
and the test fails at the end if any happened.

Local run:   pip install -r tests/requirements.txt && python -m playwright install chromium
             pytest tests -q
Use a system Chrome instead of the downloaded one:  CHROME_PATH=/usr/bin/google-chrome pytest tests -q
"""
import os, pathlib, re, sys

import pytest
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from ghp_server import start  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent

# what the page should show as its version label, read from the built page itself
_label = re.search(r'v\.2\.\d+', (ROOT / "index.html").read_text(encoding="utf8"))
VERSION_LABEL = _label.group(0) if _label else None

DEVICES = {
    "desktop": dict(viewport={"width": 1440, "height": 900}),
    "iphone13": dict(viewport={"width": 390, "height": 664}, device_scale_factor=3, is_mobile=True, has_touch=True,
                     user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
                                "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"),
    "small320": dict(viewport={"width": 320, "height": 640}, is_mobile=True, has_touch=True),
    "zoom200": dict(viewport={"width": 640, "height": 450}),   # a 1280x900 laptop at 200% zoom
    "reduced": dict(viewport={"width": 1440, "height": 900}, reduced_motion="reduce"),
}

# console messages that are expected and harmless
IGNORED_CONSOLE = (
    re.compile(r"Failed to load resource: the server responded with a status of 404"),  # the 404 tests ask for missing pages on purpose
)


@pytest.fixture(scope="session")
def base_url():
    srv, url = start()
    yield url
    srv.shutdown()


@pytest.fixture(scope="session")
def browser():
    args = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]  # software WebGL so the real 3D globe can run
    with sync_playwright() as p:
        kw = {"args": args}
        if os.environ.get("CHROME_PATH"):
            kw["executable_path"] = os.environ["CHROME_PATH"]
        b = p.chromium.launch(**kw)
        yield b
        b.close()


class Watched:
    """A page plus everything bad it did."""

    def __init__(self, context, page, base_url):
        self.context, self.page, self.base_url = context, page, base_url
        self.errors, self.outside = [], []
        page.on("pageerror", lambda e: self.errors.append("pageerror: %s" % e))
        page.on("console", self._console)
        context.on("request", self._request)

    def _console(self, m):
        if m.type == "error" and not any(p.search(m.text) for p in IGNORED_CONSOLE):
            self.errors.append("console: %s" % m.text)

    def _request(self, r):
        u = r.url
        if not (u.startswith(self.base_url) or u.startswith(("data:", "blob:", "about:", "chrome-extension:"))):
            self.outside.append(u)

    def check(self):
        assert not self.errors, "errors on the page:\n" + "\n".join(self.errors)
        assert not self.outside, "requests to outside servers:\n" + "\n".join(self.outside)


@pytest.fixture
def site(browser, base_url):
    """site(device="desktop", lite=True, path="", wait=2500) -> Watched; checked for errors when the test ends.

    Light mode is the default: two Normal-mode pages drawing the 3D globe in software WebGL overload a 2-core runner.
    Pass lite=False for Normal (3D globe) and mark that test @pytest.mark.xdist_group("3d") so the 3D tests share one
    worker (CI runs `-n 2 --dist loadgroup`). Pass lite=None to leave the choice unset (the site decides)."""
    opened = []

    def open_site(device="desktop", lite=True, path="", wait=2500, **extra):
        ctx = browser.new_context(**{**DEVICES[device], **extra})
        if lite is not None:  # force Lite on or off (the site keeps the choice in localStorage)
            ctx.add_init_script("try{localStorage.setItem('cgcp.lite',%r)}catch(e){}" % ("on" if lite else "off"))
        page = ctx.new_page()
        # Tests run 2 at a time (-n 2 --dist loadgroup) on a 2-core CI runner with no GPU, where a full-3D page can use a whole core.
        # Give page loads and reloads 60 s there (Playwright's default is 30 s; a reload of the 3D home timed out at
        # 30 s on Nov 24, 2026). A load that is fine still returns at once.
        page.set_default_navigation_timeout(60000)
        w = Watched(ctx, page, base_url)
        opened.append(w)
        page.goto(base_url + path)
        page.wait_for_timeout(wait)
        return w

    yield open_site
    try:
        for w in opened:
            w.check()
    finally:
        for w in opened:
            w.context.close()


def wait_until(page, js, timeout=30000, every=500, msg=None):
    """Wait until the JS expression `js` is truthy (a Promise is awaited). Returns its value.

    Use this instead of page.wait_for_function in Normal-mode ("3d") tests: wait_for_function turns the text into
    code inside the page, which the site's CSP (no 'unsafe-eval') can block (EvalError on CI, Nov 24 2026).
    page.evaluate isn't blocked, so this asks the page with it every `every` ms."""
    import time
    end = time.monotonic() + timeout / 1000
    last = None
    while True:
        last = page.evaluate(js)
        if last:
            return last
        if time.monotonic() >= end:
            raise AssertionError(msg or f"timed out after {timeout} ms waiting for: {js} (last value: {last!r})")
        page.wait_for_timeout(every)


def shard_of(index, total):
    """Which CI shard (1..total) runs the test at this position: round-robin, so slow parametrized
    tests spread out evenly. Every test lands in exactly one shard (test_ci_config checks this)."""
    return index % total + 1


def _keep_this_shard(config, items):
    # CI splits the suite across parallel jobs (TEST_SHARD="1/3", "2/3", "3/3" in ci.yml) because one job
    # ran past its 40-minute limit on PR #90 (Nov 28 2026). Not set (local runs): run everything.
    spec = os.environ.get("TEST_SHARD", "").strip()
    if not spec:
        return
    m = re.fullmatch(r"(\d+)/(\d+)", spec)
    if not m or not 1 <= int(m.group(1)) <= int(m.group(2)):
        raise pytest.UsageError(f'TEST_SHARD must look like "1/3", got {spec!r}')
    me, total = int(m.group(1)), int(m.group(2))
    ordered = sorted(items, key=lambda it: it.nodeid)    # same order on every runner and xdist worker
    mine = {it.nodeid for i, it in enumerate(ordered) if shard_of(i, total) == me}
    drop = [it for it in items if it.nodeid not in mine]
    if drop:
        config.hook.pytest_deselected(items=drop)
        items[:] = [it for it in items if it.nodeid in mine]


def pytest_collection_modifyitems(config, items):
    _keep_this_shard(config, items)
    # The Normal-mode tests (xdist_group "3d") draw the 3D globe with software WebGL on GitHub's 2-core runner,
    # which is slow and uneven: a different one timed out on each of 3 runs on Nov 24 2026. Give ONLY those one
    # automatic rerun (pytest-rerunfailures); a test that fails twice still fails. No reruns for anything else.
    for item in items:
        if any(m.args[:1] == ("3d",) for m in item.iter_markers("xdist_group")):
            item.add_marker(pytest.mark.flaky(reruns=1, reruns_delay=2))


def open_search(page, text):
    # Ctrl+K TOGGLES search (it closes it when it is open), so a retry could close a search that opened late.
    # Instead: wait for the launch splash to go, then open with the strip's Search button, which does nothing when search
    # is already open (Ctrl+K only where that button can't be clicked). Check first before every try, then one last generous wait for the real condition.
    page.wait_for_selector("#splash", state="detached", timeout=60000)
    for _ in range(6):
        if page.locator("#srch.on").count():
            break
        try:
            page.click("[data-dk=search]:visible", timeout=2000)
        except Exception:
            # if the button can't be clicked (something covers it), the keyboard shortcut still works.
            # Only press it when search is closed right now, since it would toggle an open search shut.
            if not page.locator("#srch.on").count():
                page.keyboard.press("Control+k")
        try:
            page.wait_for_selector("#srch.on", timeout=5000)
            break
        except Exception:
            continue
    page.wait_for_selector("#srch.on", timeout=60000)
    page.fill("#srch-in", text)
    page.wait_for_timeout(350)


def open_guide(page, name="security+"):
    open_search(page, name)
    page.keyboard.press("Enter")
    page.wait_for_selector("#guide #g-obj", state="attached")
    page.wait_for_timeout(800)


def take_alert(page, aid, tries=3):
    """SOC simulator: select an alert and take it by keyboard. The queue redraws itself while the clock runs; on a slow CI
    runner a redraw can land between focus() and Enter, so the key press is lost. Check that the take worked; retry if not."""
    take = f"#ss-p-al [data-take={aid}]"
    for n in range(tries):
        page.focus(f'.ss-ab[data-id="{aid}"]'); page.keyboard.press("Enter")
        page.focus(take); page.keyboard.press("Enter")
        try:
            page.wait_for_selector(take, state="detached", timeout=5000)
            return
        except Exception:
            if n == tries - 1:
                raise
