"""v2.134: Code Lab gets a third language, Git & GitHub (vendor/codelab-git.js, 5 units, 25 labs), and engine v5:
a lab can hold a Git repo. It shows the files changed and staged, then the commits as a chain of dots (newest on top)
with their branch labels, HEAD and origin/ labels; a branch sits one step to the right and joins back where it split
off or was merged; when the lab has a GitHub copy, GitHub's commits show as a second chain."""
import json
import pathlib
import subprocess
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
WIDE = "document.documentElement.scrollWidth > innerWidth || document.querySelector('#sh-scroll').scrollWidth > document.querySelector('#sh-scroll').clientWidth + 1"
CLIPPED = "[...document.querySelectorAll('#lb .lb-g1')].filter(r => r.scrollWidth > r.clientWidth + 1).map(r => r.textContent)"


def test_git_lessons_pass_the_engine_check_and_match_real_git():
    """tests/codelab_git_trace.py runs every lab in real Git (with fixed names and dates, so the commit IDs are real):
    the start is what lab.repo says, each step's line really runs at that point, prints out, writes put and leaves
    the commits, branches, HEAD, staged / changed / new / conflicted files and GitHub's copy as the step says; every
    accepted answer prints the expected lines, no wrong chip prints them, and a quoted Git error is real."""
    r = subprocess.run([sys.executable, str(ROOT / "tests" / "codelab_git_trace.py"), str(ROOT)], capture_output=True, text=True, timeout=600)
    assert r.returncode == 0, r.stderr[-600:]
    d = json.loads(r.stdout)
    assert d["bad"] == [], "\n".join(d["bad"])
    assert d["labs"] == 25


def test_git_code_lines_fit_a_phone_without_wrapping():
    js = ("global.window={};require(process.argv[1]+'/vendor/codelab-git.js');const o=[];window.CODELAB_LANGS.git.units.forEach(U=>U.labs.forEach(l=>"
          "l.code.concat(l.turn.code).forEach(c=>{if(c.replace(/§\\d+§/g,'___').length>33)o.push(l.id+': '+c);})));console.log(JSON.stringify(o));")
    r = subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-300:]
    assert json.loads(r.stdout) == [], r.stdout


def test_the_engine_check_catches_a_broken_repo():
    js = ("global.window={};require(process.argv[1]+'/vendor/codelab.js');require(process.argv[1]+'/vendor/codelab-git.js');"
          "const L=JSON.parse(JSON.stringify(window.CODELAB_LANGS.git));const s=L.units[0].labs[3].steps[3];"
          "s.git.b.main='abcdef0';s.git.c[0][2]='1234567';console.log(JSON.stringify(window.CODELAB.check(L)));")
    r = subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, timeout=60)
    bad = json.loads(r.stdout)
    assert any("has a parent that isn't there" in b for b in bad) and any("label main points at a commit that isn't there" in b for b in bad), bad


def _open(p, phone=False):
    p.click("#dk-mini [data-dk=explore]" if phone else "#dk-rail [data-dk-go=lab]")
    if phone:
        p.wait_for_timeout(700)
        p.click("#dk-rail [data-dk-go=lab]")
    p.wait_for_selector("#lb .lb-hub", timeout=15000)


def _git(p, phone=False):
    _open(p, phone)
    p.click('#lb .lb-lang:has-text("Git")')
    p.wait_for_selector('#lb .lb-lang.on:has-text("Git")', timeout=15000)


def _lab(p, unit, lab, steps=0):
    p.click("#lb button.lb-unit >> nth=%d" % (unit - 1))
    if lab > 1:
        p.click("#lb .lb-dot >> nth=%d" % (lab - 1))
    for _ in range(steps):
        p.click("#lb .lb-ctl .lb-wb")


ROWS = "[...document.querySelectorAll('#lb .lb-repo .lb-graph')].map(g => [...g.querySelectorAll('.lb-gl li')].map(li => [li.querySelector('.lb-gid').textContent, li.querySelector('.lb-gm').textContent, [...li.querySelectorAll('.lb-gt')].map(t => t.textContent)]))"


def test_the_hub_lists_git_and_loads_it_only_when_picked(site):
    p = site("desktop").page
    _open(p)
    langs = "[...document.querySelectorAll('#lb .lb-lang b')].map(b => b.textContent)"
    assert p.evaluate(langs)[:3] == ["Python", "Bash", "Git & GitHub"]
    loaded = "performance.getEntriesByType('resource').map(e => e.name).filter(u => u.includes('/vendor/codelab-git'))"
    assert not p.evaluate(loaded)
    p.click('#lb .lb-lang:has-text("Git")')
    p.wait_for_selector('#lb .lb-lang.on:has-text("Git")', timeout=15000)
    assert len(p.evaluate(loaded)) == 1 and "?h=" in p.evaluate(loaded)[0]
    assert "Git & GitHub units" in p.inner_text("#lb .lb-uh") and "0 of 25 labs done" in p.inner_text("#lb .lb-uh")
    assert p.locator("#lb button.lb-unit").count() == 5
    assert json.loads(p.evaluate("localStorage.getItem('cgcp.lab')"))["cur"] == "git"


def test_a_repo_starts_empty_then_gets_commits(site):
    p = site("desktop").page
    _git(p)
    _lab(p, 1, 1, steps=1)
    assert p.inner_text("#lb .lb-repo .lb-none") == "No repo in this folder yet."
    p.click("#lb .lb-ctl .lb-wb")   # git init
    assert "No commits yet." in p.inner_text("#lb .lb-repo") and p.inner_text("#lb .lb-repo .lb-none .lb-gt.h") == "HEAD → main"
    assert p.inner_text("#lb .lb-areas .lb-ab:first-child li") .replace("\n", " ").strip() == "hosts.txt new"
    p.click("#lb .lb-back")
    _lab(p, 1, 4, steps=3)
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-ab')].map(b => b.className)") == ["lb-ab new", "lb-ab new"], "both boxes changed: moved from Changed to Staged"
    assert p.inner_text("#lb .lb-ab:last-child li") == "hosts.txt"
    p.click("#lb .lb-ctl .lb-wb")   # the second commit
    assert p.evaluate(ROWS) == [[["60e81cd", "Add app01", ["HEAD → main"]], ["517cb8a", "Add hosts", []]]]
    assert p.locator("#lb .lb-gd").count() == 2 and p.locator("#lb .lb-gd.new").count() == 1 and p.locator("#lb .lb-ge").count() == 1
    assert p.locator("#lb .lb-gt.h.new").count() == 1, "main moved up to the new commit, so its label is marked"
    p.click("#lb .lb-ctl .lb-gb")   # Back
    assert p.evaluate(ROWS) == [[["517cb8a", "Add hosts", ["HEAD → main"]]]]


def test_a_branch_sits_to_the_right_and_a_merge_joins_it(site):
    p = site("desktop").page
    _git(p)
    _lab(p, 3, 2, steps=4)
    assert p.evaluate(ROWS) == [[["d38ede6", "Add db02", ["HEAD → fix-db"]], ["517cb8a", "Add hosts", ["main"]]]]
    assert p.locator("#lb .lb-gd.b").count() == 1 and p.locator("#lb .lb-ge.b").count() == 1, "the branch commit is in the second lane"
    cx = "[...document.querySelectorAll('#lb .lb-gd')].map(c => +c.getAttribute('cx'))"
    assert p.evaluate(cx) == [38, 14]
    p.click("#lb .lb-back")
    _lab(p, 3, 5, steps=1)
    assert p.evaluate("[...document.querySelectorAll('#lb .lb-areas .lb-gt.x')].map(t => t.textContent)") == ["conflict"]
    assert p.inner_text("#lb .lb-files .lb-plab").lower() == "file hosts.txt · just written"
    for _ in range(5):
        p.click("#lb .lb-ctl .lb-wb")
    rows = p.evaluate(ROWS)[0]
    assert [r[1] for r in rows] == ["Merge fix", "Mark db01 down", "Patch db01", "Add hosts"]
    assert rows[0][2] == ["HEAD → main"] and rows[2][2] == ["fix"]
    assert p.locator("#lb .lb-ge").count() == 4, "a merge commit has two lines down, to both parents"
    assert p.evaluate(cx) == [14, 14, 38, 14]


def test_github_shows_as_its_own_chain(site):
    p = site("desktop").page
    _git(p)
    _lab(p, 4, 1)
    labels = "[...document.querySelectorAll('#lb .lb-repo .lb-plab')].map(x => x.textContent)"
    assert p.evaluate(labels) == ["This computer", "Commits on GitHub"]
    assert "No copy of the repo here yet." in p.inner_text("#lb .lb-repo")
    p.click("#lb .lb-ctl .lb-wb")   # clone
    assert p.evaluate(labels) == ["Commits on this computer", "Commits on GitHub"]
    assert p.evaluate(ROWS) == [[["517cb8a", "Add hosts", ["HEAD → main", "origin/main"]]], [["517cb8a", "Add hosts", ["main"]]]]
    p.click("#lb .lb-back")
    _lab(p, 4, 3, steps=2)   # fetch
    local, gh = p.evaluate(ROWS)
    assert local == [["8314e65", "Add db02", ["origin/main"]], ["517cb8a", "Add hosts", ["HEAD → main"]]]
    assert gh == [["8314e65", "Add db02", ["main"]], ["517cb8a", "Add hosts", []]]
    assert p.locator("#lb .lb-gt.o.new").count() == 1, "origin/main just moved"
    p.click("#lb .lb-back")
    _lab(p, 4, 2, steps=5)   # push
    assert p.locator("#lb .lb-graph >> nth=1").locator(".lb-gd.new").count() == 1, "GitHub's new commit is marked"


@pytest.mark.parametrize("unit,lab,steps", [(3, 5, 6), (5, 3, 4), (4, 5, 4), (5, 2, 4), (5, 4, 5), (2, 1, 2), (4, 1, 3)])
def test_git_labs_fit_a_small_phone(site, unit, lab, steps):
    p = site("small320").page
    _git(p, phone=True)
    assert not p.evaluate(WIDE), "the hub scrolls sideways"
    _lab(p, unit, lab)
    for k in range(steps):
        p.click("#lb .lb-ctl .lb-wb")
        assert not p.evaluate(WIDE), "step %d scrolls sideways" % (k + 1)
        assert p.evaluate(CLIPPED) == [], "step %d: a commit's labels are cut off" % (k + 1)
    p.click("#lb .lb-ctl .lb-wb")   # Your turn
    assert p.locator("#lb .lb-chip").count() >= 2 and not p.evaluate(WIDE), "Your turn scrolls sideways"


def test_finishing_every_git_lab_says_the_course_is_done(site):
    p = site("desktop").page
    done = {"g%d.%d" % (u, n): 1 for u in range(1, 6) for n in range(1, 6)}
    p.evaluate("d => localStorage.setItem('cgcp.lab', JSON.stringify({cur: 'git', git: {done: d}}))", done)
    _open(p)
    card = p.inner_text("#lb .lb-cont").lower()
    assert "all labs done" in card and "whole course" in card and "25 of 25 labs done" in p.inner_text("#lb .lb-uh")


AXE = pathlib.Path(__file__).parent / "node_modules" / "axe-core" / "axe.min.js"


@pytest.mark.parametrize("device", ["desktop", "iphone13"])
def test_git_screens_pass_axe(site, device):
    if not AXE.exists():
        pytest.skip("axe-core not installed (cd tests && npm ci)")
    phone = device != "desktop"
    p = site(device).page
    _git(p, phone)
    p.evaluate(AXE.read_text() + ";0")

    def axe(screen):
        v = p.evaluate("""async () => (await axe.run(document.querySelector('#lb'), {
            runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']}, resultTypes: ['violations']
        })).violations.map(v => ({id: v.id, impact: v.impact, help: v.help, where: v.nodes.slice(0, 4).map(n => n.target.join(' '))}))""")
        bad = [x for x in v if x["impact"] in ("critical", "serious")]
        assert not bad, "accessibility problems on Code Lab Git (%s):\n%s" % (screen, json.dumps(bad, indent=1))
    axe("hub")
    _lab(p, 3, 5, steps=1)
    axe("merge conflict")
    p.click("#lb .lb-back")
    _lab(p, 4, 3, steps=2)
    axe("fetch, two chains")
