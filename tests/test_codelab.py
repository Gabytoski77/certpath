"""v2.129: Code Lab. A new Explore page that teaches Python with pre-written labs: "Watch it run" replays each line
(the line lights up, boxes show what is stored, the screen shows what was printed) and "Your turn" has blanks that
are filled by picking chips, so it works on computers that block typing. Engine: vendor/codelab.js; lessons:
vendor/codelab-python.js. Nothing a learner picks or types is run as code."""
import json
import pathlib
import subprocess
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
NODE = """global.window={};require(process.argv[1]+'/vendor/codelab.js');require(process.argv[1]+'/vendor/codelab-python.js');
const L=window.CODELAB_LANGS.python,labs=[];
L.units.forEach(U=>U.labs.forEach(l=>{const T=l.turn;let src=T.code.join('\\n');T.blanks.forEach((b,k)=>{src=src.replace('§'+k+'§',b.ok[0]);});
labs.push({id:l.id,watch:l.code.join('\\n'),wexp:window.CODELAB.stateAt(l,l.steps.length).out,turn:src,texp:T.out});}));
console.log(JSON.stringify({bad:window.CODELAB.check(L),labs:labs}));"""


def _lessons():
    r = subprocess.run(["node", "-e", NODE, str(ROOT)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-400:]
    return json.loads(r.stdout)


def test_lessons_pass_the_engine_check_and_match_real_python():
    """Every lab passes the engine's own rules, and its code really prints what the lab says (run in real Python)."""
    d = _lessons()
    assert d["bad"] == [], d["bad"]
    assert len(d["labs"]) >= 5
    for lab in d["labs"]:
        for kind, src, exp in (("watch", lab["watch"], lab["wexp"]), ("turn", lab["turn"], lab["texp"])):
            r = subprocess.run([sys.executable, "-I", "-c", src], capture_output=True, text=True, timeout=20)
            assert r.returncode == 0 and r.stdout.rstrip("\n").split("\n") == exp, (lab["id"], kind, r.stdout, r.stderr[-200:], exp)


def _open(p, phone=False):
    p.click("#dk-mini [data-dk=explore]" if phone else "#dk-rail [data-dk-go=lab]")
    if phone:
        p.wait_for_timeout(700)
        p.click("#dk-rail [data-dk-go=lab]")
    p.wait_for_selector("#lb .lb-hub", timeout=15000)


def test_code_lab_opens_from_the_strip_and_loads_only_then(site):
    w = site("desktop")
    p = w.page
    loaded = "performance.getEntriesByType('resource').map(e => e.name).filter(u => u.includes('/vendor/codelab'))"
    assert not p.evaluate(loaded), "Code Lab files downloaded before the page was opened"
    _open(p)
    got = p.evaluate(loaded)
    assert len(got) == 2 and all("?h=" in u for u in got), got
    assert p.inner_text("#ed-title").strip() == "Code Lab."
    assert p.evaluate("document.querySelector('#dk-rail [aria-current=page]').getAttribute('aria-label')") == "Code Lab"
    assert p.get_attribute('#sheet .tabs [data-go="lab"]', "aria-selected") == "true"
    card = p.inner_text("#lb .lb-cont").lower()
    assert "start here" in card and "print and variables" in card
    assert p.locator("#lb button.lb-unit").count() == 1 and p.locator("#lb .lb-unit.soon").count() == 7


def test_watch_it_run_steps_through_the_lines(site):
    p = site("desktop").page
    _open(p)
    p.click("#lb .lb-cont .lb-wb")
    p.click("#lb .lb-dot >> nth=1")   # lab 2: Give a value a name
    assert p.inner_text("#lb .lb-h") == "Give a value a name"
    assert p.locator("#lb .lb-code li.hl").count() == 0 and "Ready" in p.inner_text("#lb .lb-pos")
    assert p.is_disabled("#lb .lb-ctl .lb-gb")
    nxt = "#lb .lb-ctl .lb-wb"
    p.click(nxt)
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-code li')].map(l => l.className)") == ["hl", "", "", ""]
    assert p.inner_text("#lb .lb-vbox.new") == '"web01"' and "Nothing printed yet" in p.inner_text("#lb .lb-out")
    p.click(nxt)
    assert p.inner_text("#lb .lb-vbox.new") == "443" and p.locator("#lb .lb-vbox").count() == 2
    assert "Step 2 of 4" in p.inner_text("#lb .lb-pos") and "443" in p.inner_text("#lb .lb-cap")
    p.click(nxt)
    assert p.inner_text("#lb .lb-ol.new") == "web01" and p.locator("#lb .lb-vbox.new").count() == 0
    p.click("#lb .lb-ctl .lb-gb")   # Back: one step earlier
    assert "Step 2 of 4" in p.inner_text("#lb .lb-pos") and p.locator("#lb .lb-ol").count() == 0
    p.click(nxt)
    p.click(nxt)
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-ol')].map(l => l.textContent)") == ["web01", "443"]
    assert "Your turn" in p.inner_text(nxt)
    p.click(nxt)
    assert p.get_attribute("#lb .lb-seg >> nth=1", "aria-pressed") == "true" and p.locator("#lb .lb-chip").count() == 4


def test_your_turn_by_picking_explains_a_wrong_answer_and_saves_a_right_one(site):
    p = site("desktop").page
    _open(p)
    p.click("#lb button.lb-unit")
    p.click("#lb .lb-dot >> nth=1")
    p.click("#lb .lb-seg >> nth=1")
    run = "#lb .lb-row .lb-wb"
    p.click(run)
    assert "Fill every blank first" in p.inner_text("#lb .lb-res")
    p.click('#lb .lb-chip:text-is("\\"ip\\"")')   # blank 1, wrong: a name in quotes
    p.click('#lb .lb-chip:text-is("ip")')         # the pick moved on to blank 2
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-blank')].map(b => b.textContent)") == ['"ip"', "ip"]
    p.click(run)
    res = p.inner_text("#lb .lb-res")
    assert "Not yet. Blank 1" in res and "not a variable" in res and p.locator("#lb .lb-blank.bad").count() == 1
    assert p.evaluate("localStorage.getItem('cgcp.lab')") in (None, "") or '"u1.2":1' not in p.evaluate("localStorage.getItem('cgcp.lab')")
    # three hints, one at a time
    for k in (1, 2, 3):
        p.click("#lb .lb-hint")
        assert p.locator("#lb .lb-hints li").count() == k
    assert p.is_disabled("#lb .lb-hint")
    p.click("#lb .lb-blank >> nth=0")   # tap the wrong blank: it empties and is selected
    p.click('#lb .lb-chip:text-is("ip")')
    p.click(run)
    res = p.inner_text("#lb .lb-res")
    assert "10.0.0.7" in res and "Correct." in res
    assert json.loads(p.evaluate("localStorage.getItem('cgcp.lab')"))["python"]["done"] == {"u1.2": 1}
    assert p.locator("#lb .lb-dot.done").count() == 1
    # progress shows on the hub, and it survives a reload
    p.click("#lb .lb-back")
    assert "1 of 5 labs done" in p.inner_text("#lb .lb-uh") and "pick up where you left off" in p.inner_text("#lb .lb-cont").lower()
    p.reload()
    p.wait_for_timeout(2500)
    _open(p)
    assert "1 of 5 labs done" in p.inner_text("#lb .lb-uh")
    # the backup holds the progress
    assert p.evaluate("Object.keys(localStorage).includes('cgcp.lab')")


def test_your_turn_by_typing_takes_either_quote(site):
    p = site("desktop").page
    _open(p)
    p.click("#lb .lb-cont .lb-wb")   # lab 1
    p.click("#lb .lb-seg >> nth=1")
    p.click('#lb .lb-mb:text-is("Type")')
    assert p.locator("#lb .lb-chips").is_hidden() and p.locator("#lb .lb-in").count() == 1
    p.fill("#lb .lb-in", "web01")
    p.keyboard.press("Enter")
    assert "NameError" in p.inner_text("#lb .lb-res")
    p.fill("#lb .lb-in", " 'web01' ")
    p.keyboard.press("Enter")
    assert "Correct." in p.inner_text("#lb .lb-res")
    p.click("#lb .lb-row .lb-wb")   # Next lab
    assert p.inner_text("#lb .lb-h") == "Give a value a name"


@pytest.mark.parametrize("device", ["iphone13", "small320"])
def test_code_lab_fits_a_phone(site, device):
    p = site(device).page
    _open(p, phone=True)
    wide = "document.documentElement.scrollWidth > innerWidth || document.querySelector('#sh-scroll').scrollWidth > document.querySelector('#sh-scroll').clientWidth + 1"
    assert not p.evaluate(wide), "the hub scrolls sideways"
    p.click("#lb .lb-cont .lb-wb")
    p.click("#lb .lb-dot >> nth=4")   # lab 5 has the longest line of code
    for _ in range(4):
        p.click("#lb .lb-ctl .lb-wb")
    assert not p.evaluate(wide), "Watch it run scrolls sideways"
    p.click("#lb .lb-ctl .lb-wb")   # Your turn
    p.click('#lb .lb-chip:text-is("user")')
    p.click('#lb .lb-chip:text-is("port")')
    p.click("#lb .lb-row .lb-wb")
    assert "Correct." in p.inner_text("#lb .lb-res") and not p.evaluate(wide), "Your turn scrolls sideways"
    small = p.evaluate("[...document.querySelectorAll('#lb button')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.width < 24 || r.height < 24); }).map(b => b.className)")
    assert not small, small


def test_lite_has_no_play_button_and_search_finds_code_lab(site):
    s = site("desktop", lite=True)
    p = s.page
    _open(p)
    p.click("#lb .lb-cont .lb-wb")
    assert p.locator("#lb .lb-play").count() == 0 and p.locator("#lb .lb-ctl button").count() == 2
    p.keyboard.press("Control+k")
    p.wait_for_selector("#srch.on")
    p.keyboard.type("python")
    p.wait_for_timeout(500)
    assert "Code Lab" in p.inner_text("#srch")


AXE = pathlib.Path(__file__).parent / "node_modules" / "axe-core" / "axe.min.js"


def _axe_lab(p, screen):
    v = p.evaluate("""async () => (await axe.run(document.querySelector('#lb'), {
        runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']}, resultTypes: ['violations']
    })).violations.map(v => ({id: v.id, impact: v.impact, help: v.help, where: v.nodes.slice(0, 4).map(n => n.target.join(' '))}))""")
    bad = [x for x in v if x["impact"] in ("critical", "serious")]
    assert not bad, "accessibility problems on Code Lab (%s):\n%s" % (screen, json.dumps(bad, indent=1))


@pytest.mark.parametrize("device", ["desktop", "iphone13"])
def test_code_lab_a11y(site, device):
    """axe (WCAG 2.1 A/AA) on every Code Lab screen: the hub, Watch it run, and Your turn (wrong, typed, right)."""
    if not AXE.exists():
        pytest.skip("axe-core not installed (cd tests && npm ci)")
    p = site(device).page
    _open(p, phone=device != "desktop")
    p.evaluate(AXE.read_text() + ";0")
    _axe_lab(p, "hub")
    p.click("#lb .lb-cont .lb-wb")
    p.click("#lb .lb-dot >> nth=3")
    for _ in range(3):
        p.click("#lb .lb-ctl .lb-wb")
    _axe_lab(p, "watch")
    p.click("#lb .lb-seg >> nth=1")
    p.click('#lb .lb-chip:text-is("+")')
    p.click('#lb .lb-chip:text-is("\\"5\\"")')
    p.click("#lb .lb-hint")
    p.click("#lb .lb-row .lb-wb")
    _axe_lab(p, "your turn, wrong")
    p.click('#lb .lb-mb:text-is("Type")')
    _axe_lab(p, "your turn, typing")
    p.click('#lb .lb-mb:text-is("Pick")')
    p.click("#lb .lb-blank >> nth=0")
    p.click('#lb .lb-chip:text-is("*")')
    p.click("#lb .lb-blank >> nth=1")
    p.click('#lb .lb-chip:text-is("5")')
    p.click("#lb .lb-row .lb-wb")
    assert "Correct." in p.inner_text("#lb .lb-res")
    _axe_lab(p, "your turn, right")
