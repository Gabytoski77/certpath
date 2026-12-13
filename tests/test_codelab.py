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


def test_lessons_pass_the_engine_check_and_match_real_python():
    """tests/codelab_trace.py runs every lab in real Python, line by line: each step's line really runs at that point,
    stores and prints what the step says, each test (ask) really is True or False, every accepted answer of Your turn
    prints the expected lines, and a wrong chip whose reason names a Python error really raises that error."""
    r = subprocess.run([sys.executable, str(ROOT / "tests" / "codelab_trace.py"), str(ROOT)], capture_output=True, text=True, timeout=300)
    assert r.returncode == 0, r.stderr[-600:]
    d = json.loads(r.stdout)
    assert d["bad"] == [], "\n".join(d["bad"])
    assert d["labs"] >= 40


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
    card = p.inner_text("#lb .lb-cont").lower()
    assert "start here" in card and "print and variables" in card
    assert p.locator("#lb button.lb-unit").count() == 8 and p.locator("#lb .lb-unit.soon").count() == 0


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
    assert "1 of 40 labs done" in p.inner_text("#lb .lb-uh") and "pick up where you left off" in p.inner_text("#lb .lb-cont").lower()
    p.reload()
    p.wait_for_timeout(2500)
    _open(p)
    assert "1 of 40 labs done" in p.inner_text("#lb .lb-uh")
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


def _lab(p, unit, lab, steps=0):
    """Open lab number `lab` of unit number `unit` (both counted from 1) and press Next `steps` times."""
    p.click("#lb button.lb-unit >> nth=%d" % (unit - 1))
    if lab > 1:
        p.click("#lb .lb-dot >> nth=%d" % (lab - 1))
    for _ in range(steps):
        p.click("#lb .lb-ctl .lb-wb")


def test_a_loop_shows_the_list_as_boxes_with_an_arrow_on_the_current_item(site):
    """v2.131: a list is a row of numbered boxes, and an arrow marks the item the loop is on."""
    p = site("desktop").page
    _open(p)
    _lab(p, 4, 1, steps=1)
    assert p.inner_text("#lb .lb-h") == "Do it for each item"
    cells = "[...document.querySelectorAll('#lb .lb-cell')].map(c => [c.querySelector('.lb-vbox').textContent, c.querySelector('.lb-ix').textContent, c.classList.contains('at')])"
    assert p.evaluate(cells) == [["22", "0", False], ["80", "1", False], ["443", "2", False]]
    assert p.locator("#lb .lb-cell .lb-vbox.new").count() == 3
    p.click("#lb .lb-ctl .lb-wb")
    assert [c[2] for c in p.evaluate(cells)] == [True, False, False] and p.locator("#lb .lb-cell .lb-vbox.new").count() == 0
    assert p.inner_text("#lb .lb-var:not(.wide) .lb-vbox.new") == "22"
    p.click("#lb .lb-ctl .lb-wb")
    p.click("#lb .lb-ctl .lb-wb")
    assert [c[2] for c in p.evaluate(cells)] == [False, True, False]
    assert p.evaluate("getComputedStyle(document.querySelector('#lb .lb-cell.at'), '::before').borderTopColor") != \
        p.evaluate("getComputedStyle(document.querySelector('#lb .lb-cell:not(.at)'), '::before').borderTopColor")
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-code li')].map(l => l.className)") == ["", "hl", "", ""]


def test_an_if_line_shows_its_test_as_true_or_false(site):
    p = site("desktop").page
    _open(p)
    _lab(p, 3, 4, steps=2)   # More than two choices: line 2 tests 55 >= 80
    assert p.inner_text("#lb .lb-test.f .lb-ask") == "55 >= 80" and p.inner_text("#lb .lb-test .lb-is") == "False"
    p.click("#lb .lb-ctl .lb-wb")
    assert p.inner_text("#lb .lb-test.t .lb-ask") == "55 >= 50" and p.inner_text("#lb .lb-test .lb-is") == "True"
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-code li')].map(l => l.className).indexOf('hl')") == 3
    p.click("#lb .lb-ctl .lb-wb")
    assert p.locator("#lb .lb-test").count() == 0 and p.inner_text("#lb .lb-vbox.new") == '"medium"'


def test_a_dictionary_shows_key_and_value_rows(site):
    p = site("desktop").page
    _open(p)
    _lab(p, 5, 4, steps=2)   # Look things up by name: line 2 adds the key "db"
    rows = "[...document.querySelectorAll('#lb .lb-cells.d .lb-cell')].map(c => [c.querySelector('.lb-ix').textContent, c.querySelector('.lb-vbox').textContent, c.classList.contains('at')])"
    assert p.evaluate(rows) == [['"web"', '"ana"', False], ['"db"', '"raj"', False]]
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-cells.d .lb-vbox.new')].map(b => b.textContent)") == ['"raj"']
    p.click("#lb .lb-ctl .lb-wb")   # line 3 reads owner["db"]: the arrow is on that row
    assert [r[2] for r in p.evaluate(rows)] == [False, True] and p.inner_text("#lb .lb-ol.new") == "raj"
    p.click("#lb .lb-ctl .lb-wb")
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-cells.d .lb-vbox.new')].map(b => b.textContent)") == ['"lee"']
    assert p.locator("#lb .lb-was").count() == 0, "a list or dictionary shows no 'was' line"


def test_the_last_lab_of_a_unit_leads_to_the_next_unit(site):
    p = site("desktop").page
    p.evaluate("localStorage.setItem('cgcp.lab', JSON.stringify({python: {done: {'u1.1': 1, 'u1.2': 1, 'u1.3': 1, 'u1.4': 1}}}))")
    _open(p)
    assert "4 of 40 labs done" in p.inner_text("#lb .lb-uh")
    p.click("#lb button.lb-unit >> nth=0")   # opens the first lab not done: lab 5
    p.click("#lb .lb-seg >> nth=1")
    p.click('#lb .lb-chip:text-is("user")')
    p.click('#lb .lb-chip:text-is("port")')
    p.click("#lb .lb-row .lb-wb")
    assert p.inner_text("#lb .lb-row .lb-wb").strip() == "Next unit"
    p.click("#lb .lb-row .lb-wb")
    assert p.inner_text("#lb .lb-h") == "Whole numbers and decimals" and "unit 2 · lab 1 of 5" in p.inner_text("#lb .lb-top").lower()
    p.click("#lb .lb-back")
    assert p.locator("#lb .lb-un.done").count() == 1 and "numbers and text" in p.inner_text("#lb .lb-cont").lower()


@pytest.mark.parametrize("unit,lab,steps", [(4, 5, 8), (5, 5, 9), (5, 4, 5), (3, 5, 7), (2, 5, 4), (6, 4, 9), (7, 4, 11), (8, 1, 5), (8, 3, 9), (8, 4, 11)])
def test_the_new_pictures_fit_a_small_phone(site, unit, lab, steps):
    """Long lists, a dictionary, a long test and an f-string answer on a 320 px screen: nothing scrolls sideways."""
    p = site("small320").page
    _open(p, phone=True)
    wide = "document.documentElement.scrollWidth > innerWidth || document.querySelector('#sh-scroll').scrollWidth > document.querySelector('#sh-scroll').clientWidth + 1"
    _lab(p, unit, lab)
    for k in range(steps):
        p.click("#lb .lb-ctl .lb-wb")
        assert not p.evaluate(wide), "step %d scrolls sideways" % (k + 1)
    p.click("#lb .lb-ctl .lb-wb")   # Your turn
    assert p.locator("#lb .lb-chip").count() >= 2 and not p.evaluate(wide), "Your turn scrolls sideways"


def test_the_new_pictures_pass_axe(site):
    if not AXE.exists():
        pytest.skip("axe-core not installed (cd tests && npm ci)")
    p = site("desktop").page
    _open(p)
    p.evaluate(AXE.read_text() + ";0")
    _lab(p, 4, 3, steps=4)   # a list with the arrow, a counter and a True test
    assert p.locator("#lb .lb-cell.at").count() == 1 and p.locator("#lb .lb-test.t").count() == 1
    _axe_lab(p, "loop with a test")
    p.click("#lb .lb-back")
    _lab(p, 5, 4, steps=3)
    _axe_lab(p, "dictionary")
    p.click("#lb .lb-back")
    _lab(p, 3, 3, steps=2)
    _axe_lab(p, "a False test")
    p.click("#lb .lb-back")
    _lab(p, 6, 3, steps=4)
    assert p.locator("#lb .lb-frame .lb-ret").count() == 1
    _axe_lab(p, "a function returning")
    p.click("#lb .lb-back")
    _lab(p, 7, 4, steps=4)
    assert p.locator("#lb .lb-fl li.at").count() == 1 and p.locator("#lb .lb-test.t").count() == 1
    _axe_lab(p, "reading a file")


def test_code_lines_fit_a_phone_without_wrapping():
    """v2.131: from unit 2 on, a line of Watch it run code is at most 33 characters, which is what fits a 390 px phone."""
    js = "global.window={};require(process.argv[1]+'/vendor/codelab-python.js');const o=[];window.CODELAB_LANGS.python.units.slice(1).forEach(U=>U.labs.forEach(l=>l.code.concat(l.turn.code).forEach(c=>{if(c.replace(/§\\d+§/g,'___').length>33)o.push(l.id+': '+c);})));console.log(JSON.stringify(o));"
    r = subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-300:]
    assert json.loads(r.stdout) == [], r.stdout


def test_a_running_function_gets_its_own_frame(site):
    """v2.132: while a function runs, its own variables sit in a frame, and the return line shows what it hands back."""
    p = site("desktop").page
    _open(p)
    _lab(p, 6, 3, steps=1)   # Get an answer back
    assert p.inner_text("#lb .lb-vbox.thing") == "function" and p.locator("#lb .lb-frame").count() == 0
    p.click("#lb .lb-ctl .lb-wb")   # the call starts: the call line and the def line light up, 4 goes into fails
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-code li')].map(l => l.className)") == ["hl", "", "", "hl", ""]
    assert p.inner_text("#lb .lb-frame .lb-plab").lower() == "inside risk(4)"
    inside = "[...document.querySelectorAll('#lb .lb-frame .lb-var')].map(v => [v.querySelector('.lb-vn').textContent, v.querySelector('.lb-vbox').textContent, v.querySelector('.lb-vbox').classList.contains('new')])"
    assert p.evaluate(inside) == [["fails", "4", True]]
    p.click("#lb .lb-ctl .lb-wb")
    assert p.evaluate(inside) == [["fails", "4", False], ["score", "40", True]]
    p.click("#lb .lb-ctl .lb-wb")
    assert p.inner_text("#lb .lb-ret .lb-vbox") == "40" and p.locator("#lb .lb-frame .lb-var .lb-vbox.new").count() == 0
    p.click("#lb .lb-ctl .lb-wb")   # back outside: the frame is gone and level holds the answer
    assert p.locator("#lb .lb-frame").count() == 0
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-var')].map(v => v.querySelector('.lb-vn').textContent + '=' + v.querySelector('.lb-vbox').textContent)") == ["risk=function", "level=40"]


def test_a_file_shows_its_lines_and_marks_the_one_being_read(site):
    p = site("desktop").page
    _open(p)
    _lab(p, 7, 1)   # Open a file and read each line
    assert p.inner_text("#lb .lb-files .lb-plab").lower() == "file auth.log"
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-fl li span')].map(l => l.textContent)") == ["FAILED ana", "OK raj", "FAILED ana"]
    assert p.locator("#lb .lb-fl li.at").count() == 0
    p.click("#lb .lb-ctl .lb-wb")
    assert p.inner_text("#lb .lb-vbox.thing") == "open file" and p.locator("#lb .lb-fl li.at").count() == 0
    marked = "[...document.querySelectorAll('#lb .lb-fl li')].map(l => l.classList.contains('at'))"
    p.click("#lb .lb-ctl .lb-wb")
    assert p.evaluate(marked) == [True, False, False]
    assert p.inner_text("#lb .lb-var .lb-vbox.new") == '"FAILED ana\\n"', "the new-line mark shows as \\n"
    p.click("#lb .lb-ctl .lb-wb")
    p.click("#lb .lb-ctl .lb-wb")
    assert p.evaluate(marked) == [False, True, False]


def test_finishing_every_lab_says_the_course_is_done(site):
    p = site("desktop").page
    done = {"u%d.%d" % (u, n): 1 for u in range(1, 9) for n in range(1, 6)}
    p.evaluate("d => localStorage.setItem('cgcp.lab', JSON.stringify({python: {done: d}}))", done)
    _open(p)
    card = p.inner_text("#lb .lb-cont").lower()
    assert "all labs done" in card and "whole course" in card and "40 of 40 labs done" in p.inner_text("#lb .lb-uh")
    assert p.locator("#lb .lb-un.done").count() == 8


@pytest.mark.parametrize("bad", ['"some text"', "[1, 2]", "7", '{"python": "x"}', '{"python": {"done": "abc"}}', '{"python": {"done": [1]}}'])
def test_broken_saved_progress_starts_fresh_instead_of_crashing(site, bad):
    """Dec 2026 security pass: a hand-made or damaged backup can restore any JSON as cgcp.lab. Code Lab used to throw
    ("Cannot create property 'python' on string") and show nothing. It now ignores the bad record and starts at 0."""
    p = site("desktop").page
    p.evaluate("v => localStorage.setItem('cgcp.lab', v)", bad)
    _open(p)
    assert "0 of 40 labs done" in p.inner_text("#lb .lb-uh")
    p.click("#lb button.lb-unit >> nth=0")
    p.wait_for_selector("#lb .lb-back")
    assert json.loads(p.evaluate("localStorage.getItem('cgcp.lab')"))["python"]["at"] == "u1.1"
