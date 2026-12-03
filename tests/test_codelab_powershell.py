"""v2.135: Code Lab gets a fourth language, PowerShell (vendor/codelab-powershell.js, 6 units, 30 labs), and engine v6:
a pipe part can carry objects (cols + rows) and shows them as a small table with "N objects"; an object's property
names show without quotes; Get-Content is one colored word; variables keep their $ in the Stored box."""
import json
import pathlib
import subprocess
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
WIDE = "document.documentElement.scrollWidth > innerWidth || document.querySelector('#sh-scroll').scrollWidth > document.querySelector('#sh-scroll').clientWidth + 1"
STAGES = ("[...document.querySelectorAll('#lb .lb-stage')].map(s => [s.querySelector('.lb-scmd').textContent, s.querySelector('.lb-mono').textContent,"
          " s.querySelector('table') ? [...s.querySelectorAll('th')].map(t => t.textContent) : null])")


def test_powershell_lessons_pass_the_engine_check_and_match_real_powershell():
    """tests/codelab_ps_trace.py runs every lab in real PowerShell: each step's line really runs at that point, stores,
    writes and prints what the step says, each test really is True or False, each part of a pipe really hands on
    those lines or objects, every accepted answer prints the expected lines, no wrong chip prints them, and a wrong
    chip whose reason quotes a PowerShell error really gives it."""
    r = subprocess.run([sys.executable, str(ROOT / "tests" / "codelab_ps_trace.py"), str(ROOT)], capture_output=True, text=True, timeout=900)
    assert r.returncode == 0, r.stderr[-600:]
    d = json.loads(r.stdout)
    assert d["bad"] == [], "\n".join(d["bad"])
    assert d["labs"] == 30


def test_powershell_code_lines_fit_a_phone_without_wrapping():
    js = ("global.window={};require(process.argv[1]+'/vendor/codelab-powershell.js');const o=[];window.CODELAB_LANGS.powershell.units.forEach(U=>U.labs.forEach(l=>"
          "l.code.concat(l.turn.code).forEach(c=>{if(c.replace(/§\\d+§/g,'___').length>33)o.push(l.id+': '+c);})));console.log(JSON.stringify(o));")
    r = subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-300:]
    assert json.loads(r.stdout) == [], r.stdout


def test_the_engine_check_catches_bad_object_rows():
    js = ("global.window={};require(process.argv[1]+'/vendor/codelab.js');require(process.argv[1]+'/vendor/codelab-powershell.js');"
          "const L=JSON.parse(JSON.stringify(window.CODELAB_LANGS.powershell));const pp=L.units[2].labs[1].steps[0].pipe;"
          "pp[1].rows[0]=['Failed','root'];L.units[2].labs[2].steps[0].pipe[1].cols=['User','IP','Result','When','Extra'];"
          "L.units[2].labs[4].steps[0].pipe[1].rows[0]=['1','a much longer group name than fits'];"
          "console.log(JSON.stringify(window.CODELAB.check(L)));")
    r = subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, timeout=60)
    bad = json.loads(r.stdout)
    assert [b.split(":")[0] for b in bad] == ["p3.2", "p3.3", "p3.5"], bad
    assert all("cols and rows" in b for b in bad), bad


def _open(p, phone=False):
    p.click("#dk-mini [data-dk=explore]" if phone else "#dk-rail [data-dk-go=lab]")
    if phone:
        p.wait_for_timeout(700)
        p.click("#dk-rail [data-dk-go=lab]")
    p.wait_for_selector("#lb .lb-hub", timeout=15000)


def _ps(p, phone=False):
    _open(p, phone)
    p.click('#lb .lb-lang:has-text("PowerShell")')
    p.wait_for_selector('#lb .lb-lang.on:has-text("PowerShell")', timeout=15000)


def _lab(p, unit, lab, steps=0):
    p.click("#lb button.lb-unit >> nth=%d" % (unit - 1))
    if lab > 1:
        p.click("#lb .lb-dot >> nth=%d" % (lab - 1))
    for _ in range(steps):
        p.click("#lb .lb-ctl .lb-wb")


def test_the_hub_lists_powershell_and_loads_it_only_when_picked(site):
    p = site("desktop").page
    _open(p)
    langs = "[...document.querySelectorAll('#lb .lb-lang b')].map(b => b.textContent)"
    assert p.evaluate(langs)[:4] == ["Python", "Bash", "Git & GitHub", "PowerShell"]
    loaded = "performance.getEntriesByType('resource').map(e => e.name).filter(u => u.includes('/vendor/codelab-powershell'))"
    assert not p.evaluate(loaded)
    p.click('#lb .lb-lang:has-text("PowerShell")')
    p.wait_for_selector('#lb .lb-lang.on:has-text("PowerShell")', timeout=15000)
    assert len(p.evaluate(loaded)) == 1 and "?h=" in p.evaluate(loaded)[0]
    assert "PowerShell units" in p.inner_text("#lb .lb-uh") and "0 of 30 labs done" in p.inner_text("#lb .lb-uh")
    assert p.locator("#lb button.lb-unit").count() == 6
    assert json.loads(p.evaluate("localStorage.getItem('cgcp.lab')"))["cur"] == "powershell"


def test_a_pipe_of_objects_shows_small_tables(site):
    p = site("desktop").page
    _ps(p)
    _lab(p, 3, 2, steps=1)   # Import-Csv | Where-Object
    assert p.evaluate(STAGES) == [["Import-Csv auth.csv", "5 objects", ["Result", "User", "IP"]], ["Where-Object Result -eq Failed", "4 objects", ["Result", "User", "IP"]]]
    assert p.inner_text("#lb .lb-pipe .lb-plab") == "Pipe · objects flow down"
    rows = "[...document.querySelectorAll('#lb .lb-stage:last-child tbody tr')].map(r => [...r.cells].map(c => c.textContent))"
    assert p.evaluate(rows)[0] == ["Failed", "ana", "198.51.100.4"] and len(p.evaluate(rows)) == 4
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-stage th')].every(t => t.scope === 'col')")
    assert p.inner_text("#lb .lb-pend").strip() == "Screen" and p.locator("#lb .lb-ol").count() == 6
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-code li')].map(l => l.className)") == ["hl", "hl", "", ""]
    # objects in, plain text out: the last part shows lines again
    p.click("#lb .lb-back")
    _lab(p, 3, 3, steps=2)
    assert p.evaluate(STAGES) == [["Import-Csv auth.csv", "5 objects", ["Result", "User", "IP"]], ["Select-Object -Expand IP", "5 lines", None]]
    assert p.locator("#lb .lb-stage:last-child .lb-sl li").count() == 5
    # five parts, ending in a variable
    p.click("#lb .lb-back")
    _lab(p, 6, 5, steps=1)
    assert [s[1] for s in p.evaluate(STAGES)] == ["5 objects", "4 objects", "2 objects", "1 object", "1 line"]
    assert p.inner_text("#lb .lb-pend").strip() == "Stored in $bad"
    assert p.inner_text("#lb .lb-var .lb-vn") == "$bad" and p.inner_text("#lb .lb-vbox.new") == '"203.0.113.9"'


def test_lines_through_a_pipe_still_say_lines(site):
    p = site("desktop").page
    _ps(p)
    _lab(p, 4, 1, steps=1)
    assert p.inner_text("#lb .lb-pipe .lb-plab") == "Pipe · lines flow down"
    assert p.evaluate(STAGES) == [["Get-Content auth.log", "6 lines", None], ["Select-String Failed", "4 lines", None]]


def test_objects_variables_and_colors(site):
    p = site("desktop").page
    _ps(p)
    _lab(p, 3, 1, steps=1)
    keys = "[...document.querySelectorAll('#lb .lb-var .lb-ix')].map(k => k.textContent)"
    assert p.evaluate(keys) == ["Result", "User", "IP"], "property names show without quotes"
    assert p.inner_text("#lb .lb-var .lb-vn") == "$e"
    assert p.locator("#lb .lb-code .k:text-is('Import-Csv')").count() == 1, "a Verb-Noun name is one colored word"
    p.click("#lb .lb-back")
    _lab(p, 5, 2, steps=2)
    assert p.inner_text("#lb .lb-test.t .lb-ask") == "$fails -ge 3" and p.inner_text("#lb .lb-test .lb-is") == "True"
    assert p.locator("#lb .lb-code .k:text-is('if')").count() == 1 and p.locator("#lb .lb-code .k:text-is('else')").count() == 1
    p.click("#lb .lb-back")
    _lab(p, 1, 4, steps=1)
    assert p.inner_text("#lb .lb-var .lb-vn") == "Location" and p.inner_text("#lb .lb-vbox.new") == '"C:\\Users\\ana\\logs"'


def test_quotes_are_different_answers(site):
    p = site("desktop").page
    _ps(p)
    _lab(p, 2, 2)
    p.click("#lb .lb-seg >> nth=1")
    p.click('#lb .lb-mb:text-is("Type")')
    p.fill("#lb .lb-in", "'Blocked $user'")
    p.keyboard.press("Enter")
    assert "Single quotes don't fill anything in" in p.inner_text("#lb .lb-res")
    p.fill("#lb .lb-in", '"Blocked $user"')
    p.keyboard.press("Enter")
    assert "Correct." in p.inner_text("#lb .lb-res") and "Blocked root" in p.inner_text("#lb .lb-res")


@pytest.mark.parametrize("unit,lab,steps", [(3, 2, 2), (3, 5, 2), (6, 2, 1), (6, 5, 3), (6, 4, 1), (4, 5, 3), (6, 3, 3), (1, 4, 4)])
def test_powershell_labs_fit_a_small_phone(site, unit, lab, steps):
    p = site("small320").page
    _ps(p, phone=True)
    assert not p.evaluate(WIDE), "the hub scrolls sideways"
    _lab(p, unit, lab)
    for k in range(steps):
        p.click("#lb .lb-ctl .lb-wb")
        assert not p.evaluate(WIDE), "step %d scrolls sideways" % (k + 1)
        clipped = p.evaluate("[...document.querySelectorAll('#lb .lb-st')].filter(t => t.scrollWidth > t.parentElement.clientWidth + 1).length")
        assert clipped == 0, "an object table is wider than its stage on step %d" % (k + 1)
    p.click("#lb .lb-ctl .lb-wb")   # Your turn
    assert p.locator("#lb .lb-chip").count() >= 2 and not p.evaluate(WIDE), "Your turn scrolls sideways"


def test_lite_keeps_the_object_pipe_still(site):
    p = site("desktop", lite=True).page
    _ps(p)
    _lab(p, 3, 2, steps=1)
    assert p.evaluate("getComputedStyle(document.querySelector('#lb .lb-stage')).animationName") == "none"


def test_finishing_every_powershell_lab_says_the_course_is_done(site):
    p = site("desktop").page
    done = {"p%d.%d" % (u, n): 1 for u in range(1, 7) for n in range(1, 6)}
    p.evaluate("d => localStorage.setItem('cgcp.lab', JSON.stringify({cur: 'powershell', powershell: {done: d}}))", done)
    _open(p)
    card = p.inner_text("#lb .lb-cont").lower()
    assert "all labs done" in card and "whole course" in card and "30 of 30 labs done" in p.inner_text("#lb .lb-uh")


AXE = pathlib.Path(__file__).parent / "node_modules" / "axe-core" / "axe.min.js"


@pytest.mark.parametrize("device", ["desktop", "iphone13"])
def test_powershell_screens_pass_axe(site, device):
    if not AXE.exists():
        pytest.skip("axe-core not installed (cd tests && npm ci)")
    phone = device != "desktop"
    p = site(device).page
    _ps(p, phone)
    p.evaluate(AXE.read_text() + ";0")

    def axe(screen):
        v = p.evaluate("""async () => (await axe.run(document.querySelector('#lb'), {
            runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']}, resultTypes: ['violations']
        })).violations.map(v => ({id: v.id, impact: v.impact, help: v.help, where: v.nodes.slice(0, 4).map(n => n.target.join(' '))}))""")
        bad = [x for x in v if x["impact"] in ("critical", "serious")]
        assert not bad, "accessibility problems on Code Lab PowerShell (%s):\n%s" % (screen, json.dumps(bad, indent=1))
    axe("hub")
    _lab(p, 6, 5, steps=1)
    axe("object pipe into a variable")
    p.click("#lb .lb-back")
    _lab(p, 3, 1, steps=1)
    axe("an object in the Stored box")
