"""v2.136: Code Lab gets a fifth language, SQL (vendor/codelab-sql.js, 6 units, 30 labs), and engine v7: a lab can hold
a small database. Its tables show in the picture, the rows a query keeps light up (rows about to be deleted are struck
through), changed cells turn green, and what a query hands back shows as a table in the Result box. -- starts a
comment. The last unit is a SQL injection project: the attack, spotting it in a web log, and the fix (parameters)."""
import json
import pathlib
import subprocess
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
WIDE = "document.documentElement.scrollWidth > innerWidth || document.querySelector('#sh-scroll').scrollWidth > document.querySelector('#sh-scroll').clientWidth + 1"
TABLES = ("[...document.querySelectorAll('#lb .lb-dbv .lb-plab')].map(p => p.textContent)")
ROWS = "sel => [...document.querySelectorAll(sel + ' tbody tr')].map(r => r.className + ':' + [...r.cells].map(c => c.firstChild ? c.firstChild.textContent : '').join(' '))"


def test_sql_lessons_pass_the_engine_check_and_match_real_sqlite():
    """tests/codelab_sql_trace.py runs every lab in real SQLite: each step's lit rows are the rows its query keeps, each
    result and error is what SQLite really hands back, the tables after each query are what the steps say, every
    accepted answer gives the expected result, no wrong chip does, and a wrong chip whose reason quotes an error gives it."""
    r = subprocess.run([sys.executable, str(ROOT / "tests" / "codelab_sql_trace.py"), str(ROOT)], capture_output=True, text=True, timeout=300)
    assert r.returncode == 0, r.stderr[-600:]
    d = json.loads(r.stdout)
    assert d["bad"] == [], "\n".join(d["bad"])
    assert d["labs"] == 30


def test_sql_code_lines_fit_a_phone_without_wrapping():
    js = ("global.window={};require(process.argv[1]+'/vendor/codelab-sql.js');const o=[];window.CODELAB_LANGS.sql.units.forEach(U=>U.labs.forEach(l=>"
          "l.code.concat(l.turn.code).forEach(c=>{if(c.replace(/§\\d+§/g,'___').length>33)o.push(l.id+': '+c);})));console.log(JSON.stringify(o));")
    r = subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-300:]
    assert json.loads(r.stdout) == [], r.stdout


def test_the_engine_check_catches_bad_tables():
    js = ("global.window={};require(process.argv[1]+'/vendor/codelab.js');require(process.argv[1]+'/vendor/codelab-sql.js');"
          "const L=JSON.parse(JSON.stringify(window.CODELAB_LANGS.sql));"
          "L.units[0].labs[0].steps[0].hit.logins.push(6);"                                   # a row logins doesn't have
          "L.units[0].labs[1].steps[0].res.r[0].push('extra');"                               # a row longer than its columns
          "L.units[0].labs[2].db.logins.r[0][2]='10.0.0.5-and-a-much-longer-name';"           # wider than a phone
          "delete L.units[0].labs[3].turn.res;"                                               # Your turn shows nothing
          "console.log(JSON.stringify(window.CODELAB.check(L)));")
    r = subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, timeout=60)
    bad = json.loads(r.stdout)
    assert [b.split(":")[0] for b in bad] == ["s1.1", "s1.2", "s1.3", "s1.4"], bad
    assert "lights a row" in bad[0] and "res needs" in bad[1] and "table logins" in bad[2] and "out (or res)" in bad[3], bad


def _open(p, phone=False):
    p.click("#dk-mini [data-dk=explore]" if phone else "#dk-rail [data-dk-go=lab]")
    if phone:
        p.wait_for_timeout(700)
        p.click("#dk-rail [data-dk-go=lab]")
    p.wait_for_selector("#lb .lb-hub", timeout=15000)


def _sql(p, phone=False):
    _open(p, phone)
    p.click('#lb .lb-lang:has-text("SQL")')
    p.wait_for_selector('#lb .lb-lang.on:has-text("SQL")', timeout=15000)


def _lab(p, unit, lab, steps=0):
    p.click("#lb button.lb-unit >> nth=%d" % (unit - 1))
    if lab > 1:
        p.click("#lb .lb-dot >> nth=%d" % (lab - 1))
    for _ in range(steps):
        p.click("#lb .lb-ctl .lb-wb")


def test_the_hub_lists_sql_and_loads_it_only_when_picked(site):
    p = site("desktop").page
    _open(p)
    langs = "[...document.querySelectorAll('#lb .lb-lang b')].map(b => b.textContent)"
    assert p.evaluate(langs) == ["Python", "Bash", "Git & GitHub", "PowerShell", "SQL"]
    loaded = "performance.getEntriesByType('resource').map(e => e.name).filter(u => u.includes('/vendor/codelab-sql'))"
    assert not p.evaluate(loaded)
    p.click('#lb .lb-lang:has-text("SQL")')
    p.wait_for_selector('#lb .lb-lang.on:has-text("SQL")', timeout=15000)
    assert len(p.evaluate(loaded)) == 1 and "?h=" in p.evaluate(loaded)[0]
    assert "SQL units" in p.inner_text("#lb .lb-uh") and "0 of 30 labs done" in p.inner_text("#lb .lb-uh")
    assert p.locator("#lb button.lb-unit").count() == 6
    assert json.loads(p.evaluate("localStorage.getItem('cgcp.lab')"))["cur"] == "sql"


def test_a_query_lights_the_rows_it_keeps_and_shows_its_result(site):
    p = site("desktop").page
    _sql(p)
    _lab(p, 1, 3)
    assert p.evaluate(TABLES) == ["Table logins · 6 rows"]
    assert p.inner_text("#lb .lb-out .lb-plab") == "Result" and "No result yet" in p.inner_text("#lb .lb-out")
    assert p.inner_text("#lb .lb-pic").count("Screen") == 0
    p.click("#lb .lb-ctl .lb-wb")   # WHERE result = 'fail'
    assert p.evaluate(TABLES) == ["Table logins · 4 of 6 rows kept"]
    rows = p.evaluate(ROWS, "#lb .lb-dbv table")
    assert [r.split(":")[0] for r in rows] == ["", "hit", "hit", "hit", "hit", ""]
    assert p.locator("#lb .lb-dbv tr.hit .vh").first.text_content() == " (kept)", "screen readers hear which rows are kept"
    assert p.inner_text("#lb .lb-out .lb-plab") == "Result · 4 rows"
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-out .lb-rt tbody tr')].map(r => r.cells[1].textContent)") == ["root", "admin", "ana", "root"]
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-db th')].every(t => t.scope === 'col')")
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-code li')].map(l => l.className)") == ["hl", "hl", "", ""]
    assert p.locator("#lb .lb-code .s:text-is(\"'fail'\")").count() == 1 and p.locator("#lb .lb-code .k:text-is('WHERE')").count() == 2


def test_a_join_lights_rows_in_both_tables(site):
    p = site("desktop").page
    _sql(p)
    _lab(p, 5, 1, steps=1)
    assert p.evaluate(TABLES) == ["Table logins · 5 of 6 rows kept", "Table users · 3 of 3 rows kept"]
    rows = p.evaluate(ROWS, "#lb .lb-dbv .lb-dbw:first-of-type table")
    assert rows[2].startswith(":") and "admin" in rows[2], "admin's login has no users row, so it stays dark"
    assert p.inner_text("#lb .lb-out .lb-plab") == "Result · 5 rows"


def test_changes_delete_insert_and_create(site):
    p = site("desktop").page
    _sql(p)
    _lab(p, 4, 3, steps=1)   # DELETE: the rows about to go
    assert p.evaluate(TABLES) == ["Table logins · 2 of 6 rows to delete"]
    assert [r.split(":")[0] for r in p.evaluate(ROWS, "#lb .lb-dbv table")] == ["cut", "", "", "", "", "cut"]
    assert p.evaluate("getComputedStyle(document.querySelector('#lb tr.cut td')).textDecorationLine") == "line-through"
    p.click("#lb .lb-ctl .lb-wb")   # gone
    assert p.evaluate(TABLES) == ["Table logins · 4 rows"]
    assert "This line changes a table" in p.inner_text("#lb .lb-out")
    p.click("#lb .lb-back")
    _lab(p, 4, 2, steps=1)   # UPDATE: one cell turns green
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-dbv td.new')].map(c => c.textContent)") == ["yes"]
    p.click("#lb .lb-back")
    _lab(p, 4, 1, steps=1)   # INSERT: the new row is green
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-dbv tbody tr:last-child td.new')].length") == 3
    p.click("#lb .lb-back")
    _lab(p, 4, 5)   # CREATE TABLE
    assert "No tables yet" in p.inner_text("#lb .lb-dbv")
    p.click("#lb .lb-ctl .lb-wb")
    assert p.evaluate(TABLES) == ["Table blocked · 0 rows · new"] and p.locator("#lb .lb-dbv table.new").count() == 1
    assert "no rows" in p.inner_text("#lb .lb-dbv")


def test_injection_lab_shows_the_error_the_test_and_the_slots(site):
    p = site("desktop").page
    _sql(p)
    _lab(p, 6, 2, steps=1)
    assert p.inner_text("#lb .lb-out .lb-ol.new") == "Error: unrecognized token: \"'kim'';\""
    p.click("#lb .lb-back")
    _lab(p, 6, 3, steps=1)
    assert p.inner_text("#lb .lb-test.t .lb-ask") == "1=1" and p.inner_text("#lb .lb-test .lb-is") == "TRUE"
    assert p.locator("#lb .lb-code .c").first.text_content() == "-- form sent: ' OR 1=1 --", "-- starts a comment"
    assert p.locator("#lb .lb-code li:nth-child(4) .c").text_content() == "--'"
    p.click("#lb .lb-ctl .lb-wb")
    assert p.evaluate(TABLES) == ["Table accounts · 3 of 3 rows kept"]
    p.click("#lb .lb-back")
    _lab(p, 6, 5, steps=1)
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-var .lb-vn')].map(v => v.textContent)") == [":pw", ":name"]
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-var .lb-vbox')].map(v => v.textContent)") == ['"guess"', '"\' OR 1=1 --"']


def test_your_turn_shows_a_result_table(site):
    p = site("desktop").page
    _sql(p)
    _lab(p, 6, 3)
    p.click("#lb .lb-seg >> nth=1")
    p.click("#lb .lb-chip:text-is(\"' OR 1=1\")")
    p.click("#lb .lb-row .lb-wb")
    assert "unrecognized token" in p.inner_text("#lb .lb-res")
    p.click("#lb .lb-blank")
    p.click("#lb .lb-chip:text-is(\"' OR 1=1 --\")")
    p.click("#lb .lb-row .lb-wb")
    assert "Correct." in p.inner_text("#lb .lb-res") and p.inner_text("#lb .lb-res .lb-plab") == "Result · 3 rows"
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-res .lb-rt tbody td')].map(c => c.textContent)") == ["ana", "kim", "admin"]
    # a change: the whole table after it
    p.click("#lb .lb-back")
    _lab(p, 4, 2)
    p.click("#lb .lb-seg >> nth=1")
    p.click('#lb .lb-mb:text-is("Type")')
    p.fill("#lb .lb-in", '"kim"')
    p.keyboard.press("Enter")
    assert "Not yet" in p.inner_text("#lb .lb-res"), "\" and ' are different answers in SQL"
    p.fill("#lb .lb-in", "'kim'")
    p.keyboard.press("Enter")
    assert p.inner_text("#lb .lb-res .lb-plab") == "Table users now · 3 rows"


@pytest.mark.parametrize("unit,lab,steps", [(1, 1, 2), (5, 1, 2), (5, 5, 2), (6, 4, 2), (6, 3, 2), (4, 3, 3), (2, 3, 2), (6, 5, 2)])
def test_sql_labs_fit_a_small_phone(site, unit, lab, steps):
    p = site("small320").page
    _sql(p, phone=True)
    assert not p.evaluate(WIDE), "the hub scrolls sideways"
    _lab(p, unit, lab)
    for k in range(steps):
        p.click("#lb .lb-ctl .lb-wb")
        assert not p.evaluate(WIDE), "step %d scrolls sideways" % (k + 1)
        clipped = p.evaluate("[...document.querySelectorAll('#lb .lb-db')].filter(t => t.getBoundingClientRect().width > t.parentElement.clientWidth + 1).length")
        assert clipped == 0, "a table is wider than its box on step %d" % (k + 1)
    p.click("#lb .lb-ctl .lb-wb")   # Your turn
    assert p.locator("#lb .lb-chip").count() >= 2 and not p.evaluate(WIDE), "Your turn scrolls sideways"


def test_finishing_every_sql_lab_says_the_course_is_done(site):
    p = site("desktop").page
    done = {"s%d.%d" % (u, n): 1 for u in range(1, 7) for n in range(1, 6)}
    p.evaluate("d => localStorage.setItem('cgcp.lab', JSON.stringify({cur: 'sql', sql: {done: d}}))", done)
    _open(p)
    card = p.inner_text("#lb .lb-cont").lower()
    assert "all labs done" in card and "whole course" in card and "30 of 30 labs done" in p.inner_text("#lb .lb-uh")


AXE = pathlib.Path(__file__).parent / "node_modules" / "axe-core" / "axe.min.js"


@pytest.mark.parametrize("device", ["desktop", "iphone13"])
def test_sql_screens_pass_axe(site, device):
    if not AXE.exists():
        pytest.skip("axe-core not installed (cd tests && npm ci)")
    phone = device != "desktop"
    p = site(device).page
    _sql(p, phone)
    p.evaluate(AXE.read_text() + ";0")

    def axe(screen):
        v = p.evaluate("""async () => (await axe.run(document.querySelector('#lb'), {
            runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']}, resultTypes: ['violations']
        })).violations.map(v => ({id: v.id, impact: v.impact, help: v.help, where: v.nodes.slice(0, 4).map(n => n.target.join(' '))}))""")
        bad = [x for x in v if x["impact"] in ("critical", "serious")]
        assert not bad, "accessibility problems on Code Lab SQL (%s):\n%s" % (screen, json.dumps(bad, indent=1))
    axe("hub")
    _lab(p, 5, 1, steps=1)
    axe("a join with lit rows and a result")
    p.click("#lb .lb-back")
    _lab(p, 4, 3, steps=1)
    axe("rows about to be deleted")
    p.click("#lb .lb-back")
    _lab(p, 4, 2, steps=1)
    axe("a changed cell")
