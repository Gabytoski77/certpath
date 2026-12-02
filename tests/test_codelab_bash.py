"""v2.133: Code Lab gets a second language, Bash (vendor/codelab-bash.js, 8 units, 40 labs), and engine v4:
the hub lists every language as a button and remembers the one in use; a pipe shows each command with the lines it
hands to the next; a file the code writes (> and >>) shows in the files panel; Bash values show without quotes,
' and " are different answers, and a test reads true / false."""
import json
import pathlib
import subprocess
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
WIDE = "document.documentElement.scrollWidth > innerWidth || document.querySelector('#sh-scroll').scrollWidth > document.querySelector('#sh-scroll').clientWidth + 1"


def test_bash_lessons_pass_the_engine_check_and_match_real_bash():
    """tests/codelab_bash_trace.py runs every lab in real Bash: each step's line really runs at that point, stores,
    writes and prints what the step says, each test really is true or false, each part of a pipe really hands on
    those lines, every accepted answer prints the expected lines, no wrong chip prints them, and a wrong chip whose
    reason quotes a Bash error really gives it."""
    r = subprocess.run([sys.executable, str(ROOT / "tests" / "codelab_bash_trace.py"), str(ROOT)], capture_output=True, text=True, timeout=300)
    assert r.returncode == 0, r.stderr[-600:]
    d = json.loads(r.stdout)
    assert d["bad"] == [], "\n".join(d["bad"])
    assert d["labs"] == 40


def test_bash_code_lines_fit_a_phone_without_wrapping():
    js = ("global.window={};require(process.argv[1]+'/vendor/codelab-bash.js');const o=[];window.CODELAB_LANGS.bash.units.forEach(U=>U.labs.forEach(l=>"
          "l.code.concat(l.turn.code).forEach(c=>{if(c.replace(/§\\d+§/g,'___').length>33)o.push(l.id+': '+c);})));console.log(JSON.stringify(o));")
    r = subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-300:]
    assert json.loads(r.stdout) == [], r.stdout


def _open(p, phone=False):
    p.click("#dk-mini [data-dk=explore]" if phone else "#dk-rail [data-dk-go=lab]")
    if phone:
        p.wait_for_timeout(700)
        p.click("#dk-rail [data-dk-go=lab]")
    p.wait_for_selector("#lb .lb-hub", timeout=15000)


def _bash(p, phone=False):
    _open(p, phone)
    p.click('#lb .lb-lang:has-text("Bash")')
    p.wait_for_selector('#lb .lb-lang.on:has-text("Bash")', timeout=15000)


def _lab(p, unit, lab, steps=0):
    p.click("#lb button.lb-unit >> nth=%d" % (unit - 1))
    if lab > 1:
        p.click("#lb .lb-dot >> nth=%d" % (lab - 1))
    for _ in range(steps):
        p.click("#lb .lb-ctl .lb-wb")


def test_the_hub_lists_both_languages_and_remembers_bash(site):
    p = site("desktop").page
    _open(p)
    langs = "[...document.querySelectorAll('#lb .lb-lang')].map(b => [b.querySelector('b').textContent, b.getAttribute('aria-pressed')])"
    assert p.evaluate(langs)[:2] == [["Python", "true"], ["Bash", "false"]]
    assert "C++" not in p.inner_text("#lb .lb-hub"), "the old C++ Next card is gone"
    loaded = "performance.getEntriesByType('resource').map(e => e.name).filter(u => u.includes('/vendor/codelab-bash'))"
    assert not p.evaluate(loaded), "the Bash lessons downloaded before Bash was picked"
    p.click('#lb .lb-lang:has-text("Bash")')
    p.wait_for_selector('#lb .lb-lang.on:has-text("Bash")', timeout=15000)
    assert all("?h=" in u for u in p.evaluate(loaded)) and len(p.evaluate(loaded)) == 1
    assert p.evaluate(langs)[:2] == [["Python", "false"], ["Bash", "true"]]
    assert p.evaluate("document.activeElement.classList.contains('lb-lang')"), "focus stays on the language picked"
    assert "Bash units" in p.inner_text("#lb .lb-uh") and "0 of 40 labs done" in p.inner_text("#lb .lb-uh")
    assert "where am i?" in p.inner_text("#lb .lb-cont").lower()
    assert p.locator("#lb button.lb-unit").count() == 8
    # finish a lab, so each language keeps its own progress
    p.click("#lb .lb-cont .lb-wb")
    p.click("#lb .lb-seg >> nth=1")
    p.click('#lb .lb-chip:text-is("\\"Host web01 is down\\"")')
    p.click("#lb .lb-row .lb-wb")
    assert "Correct." in p.inner_text("#lb .lb-res")
    saved = json.loads(p.evaluate("localStorage.getItem('cgcp.lab')"))
    assert saved["cur"] == "bash" and saved["bash"]["done"] == {"b1.1": 1}
    p.click("#lb .lb-back")
    p.click('#lb .lb-lang:has-text("Python")')
    p.wait_for_selector('#lb .lb-lang.on:has-text("Python")')
    assert "0 of 40 labs done" in p.inner_text("#lb .lb-uh") and "1 done" in p.inner_text('#lb .lb-lang:has-text("Bash")').lower()
    p.click('#lb .lb-lang:has-text("Bash")')
    p.wait_for_selector('#lb .lb-lang.on:has-text("Bash")')
    p.reload()
    p.wait_for_timeout(2500)
    _open(p)
    assert p.get_attribute('#lb .lb-lang:has-text("Bash")', "aria-pressed") == "true", "Code Lab opens the language used last"
    assert "1 of 40 labs done" in p.inner_text("#lb .lb-uh")


def test_a_pipe_shows_each_command_and_the_lines_it_hands_on(site):
    p = site("desktop").page
    _bash(p)
    _lab(p, 4, 1)
    assert p.locator("#lb .lb-pipe").is_hidden()
    p.click("#lb .lb-ctl .lb-wb")
    stages = "[...document.querySelectorAll('#lb .lb-stage')].map(s => [s.querySelector('.lb-scmd').textContent, s.querySelectorAll('.lb-sl li').length, s.querySelector('.lb-mono').textContent])"
    assert p.evaluate(stages) == [["grep Failed auth.log", 4, "4 lines"], ["wc -l", 1, "1 line"]]
    assert p.inner_text("#lb .lb-pend").strip() == "Screen" and p.inner_text("#lb .lb-ol.new") == "4"
    assert p.evaluate("getComputedStyle(document.querySelector('#lb .lb-stage + .lb-stage .lb-scmd'), '::before').content") == '"| "'
    # five commands over three lines, saved into a file
    p.click("#lb .lb-back")
    _lab(p, 4, 5, steps=1)
    assert [s[0] for s in p.evaluate(stages)] == ['cut -d" " -f3 auth.log', "sort", "uniq -c", "sort -rn"]
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-code li')].map(l => l.className)") == ["hl", "hl", "hl", ""]
    assert p.inner_text("#lb .lb-pend").strip() == "File top.txt"
    assert p.inner_text("#lb .lb-files .lb-plab >> nth=1").lower() == "file top.txt · just written"
    # uniq -c pads its counts: the spaces stay
    assert p.evaluate("document.querySelector('#lb .lb-stage:nth-child(3) .lb-sl li').textContent") == "      1 10.0.0.5"
    assert p.evaluate("getComputedStyle(document.querySelector('#lb .lb-sl li')).whiteSpace") == "pre-wrap"
    p.click("#lb .lb-ctl .lb-wb")
    assert p.locator("#lb .lb-pipe").is_hidden() and p.locator("#lb .lb-fl.new").count() == 0
    assert p.inner_text("#lb .lb-ol.new") == "      3 203.0.113.9"


def test_a_file_the_code_writes_shows_up_and_changes(site):
    p = site("desktop").page
    _bash(p)
    _lab(p, 2, 5)   # Save output to a file
    assert p.locator("#lb .lb-files .lb-fl").count() == 0
    lines = "[...document.querySelectorAll('#lb .lb-fl li span')].map(l => l.textContent)"
    p.click("#lb .lb-ctl .lb-wb")
    assert p.inner_text("#lb .lb-files .lb-plab").lower() == "file hosts.txt · just written" and p.evaluate(lines) == ["web01"]
    p.click("#lb .lb-ctl .lb-wb")
    assert p.evaluate(lines) == ["web01", "db01"]
    p.click("#lb .lb-ctl .lb-wb")
    assert p.locator("#lb .lb-fl.new").count() == 0 and p.inner_text("#lb .lb-files .lb-plab").lower() == "file hosts.txt"
    p.click("#lb .lb-ctl .lb-wb")
    assert p.evaluate(lines) == ["app01"]
    p.click("#lb .lb-ctl .lb-gb")   # Back puts the old lines back
    assert p.evaluate(lines) == ["web01", "db01"]


def test_bash_values_tests_and_quotes(site):
    p = site("desktop").page
    _bash(p)
    _lab(p, 5, 1, steps=1)
    assert p.inner_text("#lb .lb-vbox.new") == "web01", "a Bash value shows without quotes"
    p.click("#lb .lb-back")
    _lab(p, 6, 1, steps=2)
    assert p.inner_text("#lb .lb-test.t .lb-ask") == '[ "4" -ge 3 ]' and p.inner_text("#lb .lb-test .lb-is") == "true"
    assert p.locator("#lb .lb-code .k:text-is('if')").count() == 1 and p.locator("#lb .lb-code .k:text-is('echo')").count() == 2
    p.click("#lb .lb-back")
    _lab(p, 5, 2)
    p.click("#lb .lb-seg >> nth=1")
    p.click('#lb .lb-mb:text-is("Type")')
    p.fill("#lb .lb-in", "'Block $ip'")
    p.keyboard.press("Enter")
    assert "Single quotes print $ip as written" in p.inner_text("#lb .lb-res"), "' and \" are different answers in Bash"
    p.fill("#lb .lb-in", 'Block $ip')
    p.keyboard.press("Enter")
    assert "Correct." in p.inner_text("#lb .lb-res") and "Block 203.0.113.9" in p.inner_text("#lb .lb-res")


@pytest.mark.parametrize("unit,lab,steps", [(4, 4, 2), (4, 5, 2), (8, 5, 3), (7, 5, 2), (6, 5, 6), (8, 4, 6), (1, 4, 2), (2, 1, 2)])
def test_bash_labs_fit_a_small_phone(site, unit, lab, steps):
    p = site("small320").page
    _bash(p, phone=True)
    assert not p.evaluate(WIDE), "the hub scrolls sideways"
    _lab(p, unit, lab)
    for k in range(steps):
        p.click("#lb .lb-ctl .lb-wb")
        assert not p.evaluate(WIDE), "step %d scrolls sideways" % (k + 1)
    p.click("#lb .lb-ctl .lb-wb")   # Your turn
    assert p.locator("#lb .lb-chip").count() >= 2 and not p.evaluate(WIDE), "Your turn scrolls sideways"


def test_lite_keeps_the_pipe_still(site):
    p = site("desktop", lite=True).page
    _bash(p)
    _lab(p, 4, 1, steps=1)
    assert p.evaluate("getComputedStyle(document.querySelector('#lb .lb-stage')).animationName") == "none"
    assert p.evaluate("getComputedStyle(document.querySelector('#lb .lb-stage'), '::before').animationName") == "none"


def test_finishing_every_bash_lab_says_the_course_is_done(site):
    p = site("desktop").page
    done = {"b%d.%d" % (u, n): 1 for u in range(1, 9) for n in range(1, 6)}
    p.evaluate("d => localStorage.setItem('cgcp.lab', JSON.stringify({cur: 'bash', bash: {done: d}}))", done)
    _open(p)
    card = p.inner_text("#lb .lb-cont").lower()
    assert "all labs done" in card and "whole course" in card and "40 of 40 labs done" in p.inner_text("#lb .lb-uh")
    assert "done" not in p.inner_text('#lb .lb-lang:has-text("Python")').lower()


AXE = pathlib.Path(__file__).parent / "node_modules" / "axe-core" / "axe.min.js"


@pytest.mark.parametrize("device", ["desktop", "iphone13"])
def test_bash_screens_pass_axe(site, device):
    if not AXE.exists():
        pytest.skip("axe-core not installed (cd tests && npm ci)")
    phone = device != "desktop"
    p = site(device).page
    _bash(p, phone)
    p.evaluate(AXE.read_text() + ";0")

    def axe(screen):
        v = p.evaluate("""async () => (await axe.run(document.querySelector('#lb'), {
            runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']}, resultTypes: ['violations']
        })).violations.map(v => ({id: v.id, impact: v.impact, help: v.help, where: v.nodes.slice(0, 4).map(n => n.target.join(' '))}))""")
        bad = [x for x in v if x["impact"] in ("critical", "serious")]
        assert not bad, "accessibility problems on Code Lab Bash (%s):\n%s" % (screen, json.dumps(bad, indent=1))
    axe("hub")
    _lab(p, 4, 5, steps=1)
    axe("pipe into a file")
    p.click("#lb .lb-back")
    _lab(p, 8, 4, steps=5)
    assert p.locator("#lb .lb-test.t").count() == 1 and p.locator("#lb .lb-fl li.at").count() == 1
    axe("loop reading a file, true test")
