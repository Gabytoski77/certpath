"""v2.114: the page runs every new-type PBQ through the engine's own valid() when it loads a bank or a guide, and
silently leaves out any PBQ that fails. 13 live PBQs in 11 exams were being left out (an "R1"-style host name,
"{print $1}" in a command, diagram hints over 80 characters, LPI objective numbers such as 104.3), so those exams
showed fewer PBQs than their format promised. This runs the real engine (node) over every bank and guide PBQ."""
import json, os, pathlib, shutil, subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
KINDS = ("logsel", "rules", "term", "diagram")

JS = r"""
global.window = {};
require(process.env.PBQ_ENGINE);
const sets = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const bad = [];
for (const s of sets) for (const q of s.q) if (!window.PBQX.valid(q, s.ds)) bad.push(s.name + ' ' + q.id);
console.log(JSON.stringify(bad));
"""


def _sets():
    out = []
    banks = {}
    for f in sorted((ROOT / "qbank").glob("*.json")):
        b = json.loads(f.read_text(encoding="utf8"))
        if b.get("kind") != "qbank":
            continue
        ds = {d["n"]: d for d in b["domains"]}
        banks["qbank/" + f.name] = ds
        out.append({"name": f.name, "ds": ds, "q": [q for q in b["q"] if q.get("t") == "pbq" and q.get("kind") in KINDS]})
    for f in sorted((ROOT / "guides").glob("*.json")):
        if f.name.startswith("_"):
            continue
        g = json.loads(f.read_text(encoding="utf8"))
        pbqs = [q for q in g.get("pbqs") or [] if q.get("kind") in KINDS]
        if not pbqs:
            continue
        ds = {}
        for path in (g.get("mock") or {}).values():   # a guide PBQ is checked against its own exam's domains
            ds.update(banks.get(path, {}))
        out.append({"name": "guide " + f.name, "ds": ds, "q": pbqs})
    return out


def test_the_engine_accepts_every_bank_and_guide_pbq():
    node = shutil.which("node")
    assert node, "node is needed for this check"
    sets = _sets()
    assert sum(len(s["q"]) for s in sets) > 100
    r = subprocess.run([node, "-e", JS], input=json.dumps(sets), capture_output=True, text=True, timeout=60,
                       env=dict(os.environ, PBQ_ENGINE=str(ROOT / "vendor" / "pbq-engine.js")))
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == [], "the page would silently leave these PBQs out: " + r.stdout


ENGINE_JS = r"""
global.window = {};
require(process.env.PBQ_ENGINE);
const X = window.PBQX, ds = {"1.0": {}, "104": {}};
const term = {t: "pbq", kind: "term", d: "1.0", title: "t", scenario: "s", host: "R1",
  cmds: [{run: ["interface Gi0/0; no shutdown"], out: "up", fx: "up"}, {run: ["show ip interface brief"], out: "x"}],
  checks: [{t: "a", has: "up", why: "w"}, {t: "b", lacks: "zz", why: "w"}]};
const lpi = {t: "pbq", kind: "logsel", d: "104", obj: "104.3", title: "t", scenario: "s",
  lines: [{text: "a", bad: 1, why: "w", obj: "104.2"}, {text: "b", bad: 0, why: "w"}, {text: "c", bad: 0, why: "w"}]};
const it = X.newItem(term); it.pick.h = ["interface Gi0/0;no shutdown"];
const it2 = X.newItem(term); it2.pick.h = ["interface Gi0/0 ;  no shutdown"];
console.log(JSON.stringify({host: X.valid(term, ds), lpi: X.valid(lpi, ds), lpiWrong: X.valid(Object.assign({}, lpi, {lines: [Object.assign({}, lpi.lines[0], {obj: "103.2"})].concat(lpi.lines.slice(1))}), ds),
  semi: X.score(term, it), semi2: X.score(term, it2)}));
"""


def test_engine_fixes_host_lpi_objectives_and_semicolons():
    """v2.114: an uppercase host (R1) and LPI objectives (104.3 in topic 104) are valid; a mismatched LPI objective is
    not; spacing around ";" in a typed one-line config command doesn't matter."""
    r = subprocess.run([shutil.which("node"), "-e", ENGINE_JS], capture_output=True, text=True, timeout=30,
                       env=dict(os.environ, PBQ_ENGINE=str(ROOT / "vendor" / "pbq-engine.js")))
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == {"host": True, "lpi": True, "lpiWrong": False, "semi": 1, "semi2": 1}, r.stdout


def test_check_site_catches_what_the_engine_would_drop():
    """The same limits in check_site.py, so CI names the problem instead of the page silently skipping the PBQ."""
    import sys
    sys.path.insert(0, str(ROOT / ".github" / "scripts"))
    import check_site
    base = {"t": "pbq", "kind": "term", "d": "1.0", "title": "t", "scenario": "s",
            "cmds": [{"run": ["awk '{print $1}' log"], "out": "ok", "fx": "a"}, {"run": ["hostname"], "out": "h"}],
            "checks": [{"t": "a", "has": "a", "why": "w"}, {"t": "b", "lacks": "zz", "why": "w"}]}
    assert any("{ or }" in m for m in check_site.check_new_pbq(base, {"1.0": {}}))
    dia = {"t": "pbq", "kind": "diagram", "d": "1.0", "title": "t", "scenario": "s",
           "slots": [{"label": "A", "zone": "Z", "hint": "x" * 81}, {"label": "B", "zone": "Z"}],
           "devs": [{"id": "a", "name": "A", "slot": 0, "why": "w"}, {"id": "b", "name": "B", "slot": 1, "why": "w"},
                    {"id": "c", "name": "C", "slot": -1, "why": "w"}]}
    assert any("hint" in m for m in check_site.check_new_pbq(dia, {"1.0": {}}))
