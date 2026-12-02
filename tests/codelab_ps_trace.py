"""Run every PowerShell lab of Code Lab in real PowerShell, line by line, and compare with the steps written in
vendor/codelab-powershell.js.

Each lab runs in its own temporary home folder (C:\\Users\\ana in the lessons) holding the lab's files. A line
breakpoint on every line of the lab writes a marker each time PowerShell reaches that line: the line number, the
variables the lab shows (just before the line runs, so the next marker holds what a line left behind), the files it
writes and, for a step with a test (ask) or a pipe, the test's answer and what each part of the pipe hands on, worked
out right there. Every top-level statement's output is formatted on its own, as it is when you type the line in a
console (a script file formats all of its output together, which can drop a table: a gotcha the lessons don't teach).
Blank lines PowerShell prints around a table are left out, as the lessons do.

Checked per step: the line really runs at that point (a step may cover several lines: a pipe split over lines, a loop
body), stores the values in set, writes the lines in put, prints out, and a test (ask) really is True or False.
A pipe step: its commands joined with | are the code on those lines, and each command hands on what the step says
(lines of text, or objects: the values of the columns shown). Your turn: every accepted answer prints the expected
lines with no error; a wrong chip must NOT (or it would be a right answer), and a wrong chip whose reason quotes a
PowerShell error really gives that error.

PowerShell 7 runs the trace (GitHub's Ubuntu images have it as pwsh). Where it is missing, a pinned release is
downloaded from github.com/PowerShell/PowerShell and checked against its SHA-256 first."""
import hashlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request

ROOT = sys.argv[1]
NODE = """global.window={};require(process.argv[1]+'/vendor/codelab.js');require(process.argv[1]+'/vendor/codelab-powershell.js');
const L=window.CODELAB_LANGS.powershell;console.log(JSON.stringify({bad:window.CODELAB.check(L),units:L.units}));"""
d = json.loads(subprocess.run(["node", "-e", NODE, ROOT], capture_output=True, text=True, check=True).stdout)
bad = list(d["bad"])
# PowerShell's own wording for the errors a reason may quote (the same in Windows PowerShell 5.1 and PowerShell 7)
ERRORS = ("is not recognized", "missing the terminator", "positional parameter", "Cannot find path", "Missing closing", "Unexpected token", "Cannot convert",
          "read-only", "Missing argument", "A parameter cannot be found", "Cannot index into a null array",
          "Missing an argument", "You cannot call a method on a null-valued expression", "Cannot bind")
PS_URL = "https://github.com/PowerShell/PowerShell/releases/download/v7.5.4/powershell-7.5.4-linux-x64.tar.gz"
PS_SHA = "1fd7983fe56ca9e6233f126925edb24bf6b6b33e356b69996d925c4db94e2fef"
HOME_WIN = "C:\\Users\\ana"


def pwsh():
    found = os.environ.get("PWSH") or shutil.which("pwsh")
    if found: return found
    cache = pathlib.Path(tempfile.gettempdir(), "codelab-pwsh-7.5.4")
    exe = cache / "pwsh"
    if not exe.is_file():
        data = urllib.request.urlopen(PS_URL, timeout=120).read()
        if hashlib.sha256(data).hexdigest() != PS_SHA: sys.exit("the PowerShell download doesn't match its SHA-256")
        tgz = pathlib.Path(tempfile.gettempdir(), "codelab-pwsh.tgz")
        tgz.write_bytes(data)
        cache.mkdir(parents=True, exist_ok=True)
        with tarfile.open(tgz) as t: t.extractall(cache)
        exe.chmod(0o755)
    return str(exe)


PWSH = pwsh()

# The driver: wraps each top-level statement as . { statement } | __o (same lines, so the line numbers stay right),
# sets a breakpoint on every line and runs the lab. Markers: \036L<n>\037 a line is reached, \036V<name>\035<json>\037
# a variable, \036F<name>\035<text>\037 a file, \036A<i>\035<True|False>\037 test i, \036P<i>\035<json>\037 pipe i,
# \036E\037 a statement's output ends, \036S\037 one state dump ends. Output lines start with \035.
DRIVER = r'''
param($specPath)
$__spec = Get-Content -LiteralPath $specPath -Raw | ConvertFrom-Json
$PSStyle.OutputRendering = 'PlainText'
$ErrorView = 'NormalView'
Set-Location -LiteralPath $__spec.home
function global:__o {
  begin { $__p = { Out-String -Stream -Width 200 | ForEach-Object { [Console]::Out.WriteLine([char]29 + $_) } }.GetSteppablePipeline(); $__p.Begin($true) }
  process { $__p.Process($_) }
  end { $__p.End(); [Console]::Out.Write([char]30 + 'E' + [char]31) }
}
function global:__j($v) { if ($null -eq $v) { 'null' } else { ConvertTo-Json -InputObject $v -Compress -Depth 4 } }
$__src = $__spec.code -join "`n"
$__err = $null
$__ast = [System.Management.Automation.Language.Parser]::ParseInput($__src, [ref]$null, [ref]$__err)
if (-not $__err) {
  $__st = @($__ast.EndBlock.Statements) | Sort-Object { $_.Extent.StartOffset } -Descending
  foreach ($__s in $__st) {
    $__src = $__src.Insert($__s.Extent.EndOffset, ' } | __o').Insert($__s.Extent.StartOffset, '. { ')
  }
}
$__lab = Join-Path $__spec.dir 'lab.ps1'
Set-Content -LiteralPath $__lab -Value ($__src + "`n`$null = 0")
if ($__spec.trace) {
  $global:__S = $__spec
  $__n = $__spec.code.Count + 1
  foreach ($__i in 1..$__n) {
    $null = Set-PSBreakpoint -Script $__lab -Line $__i -Action {
      $__w = [Console]::Out
      foreach ($__x in $global:__S.vars) {
        if ($__x -eq 'Location') {
          $__h = $global:__S.home; $__l = (Get-Location).ProviderPath
          $__w.Write([char]30 + 'VLocation' + [char]29 + (__j ($global:__S.homewin + $__l.Substring($__h.Length).Replace('/', '\'))) + [char]31)
        } else {
          $__v = Get-Variable -Name $__x -ErrorAction Ignore
          if ($__v) { $__w.Write([char]30 + 'V' + $__x + [char]29 + (__j $__v.Value) + [char]31) }
        }
      }
      foreach ($__f in $global:__S.files) {
        $__p = Join-Path $global:__S.home $__f
        if (Test-Path -LiteralPath $__p -PathType Leaf) { $__w.Write([char]30 + 'F' + $__f + [char]29 + [IO.File]::ReadAllText($__p) + [char]31) }
      }
      $__w.Write([char]30 + 'S' + [char]31)
      $__ln = $_.Line
      $__w.Write([char]30 + 'L' + $__ln + [char]31)
      foreach ($__a in $global:__S.asks) {
        if ($__a.ln -eq $__ln) { $__r = [bool](Invoke-Expression $__a.ask); $__w.Write([char]30 + 'A' + $__a.i + [char]29 + $__r + [char]31) }
      }
      foreach ($__q in $global:__S.pipes) {
        if ($__q.ln -ne $__ln) { continue }
        $__all = @()
        for ($__k = 0; $__k -lt $__q.cmds.Count; $__k++) {
          $__cmd = $__q.cmds[0..$__k] -join ' | '
          $__got = @(Invoke-Expression $__cmd 2>$null)
          $__cols = $__q.cols[$__k]
          if ($__cols) { $__all += , @($__got | ForEach-Object { $__o = $_; , @($__cols | ForEach-Object { "$($__o.$_)" }) }) }
          else { $__all += , @($__got | ForEach-Object { "$_" }) }
        }
        $__w.Write([char]30 + 'P' + $__q.i + [char]29 + (ConvertTo-Json -InputObject $__all -Compress -Depth 5) + [char]31)
      }
    }
  }
}
. $__lab
'''


def setup(lab):
    """A fresh temporary folder: home/ana with the lab's files, and a work folder for the driver."""
    where = os.path.realpath(tempfile.mkdtemp())
    home = pathlib.Path(where, "home", "ana")
    home.mkdir(parents=True)
    for name, lines in (lab.get("files") or {}).items():
        f = home / name.replace("\\", "/")
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text("".join(x + "\n" for x in lines))
    work = pathlib.Path(where, "work")
    work.mkdir()
    return where, str(home), str(work)


ANSI = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")


def run(lab, code, trace=None, timeout=60):
    where, home, work = setup(lab)
    spec = dict(trace or {}, code=code, home=home, dir=work, homewin=HOME_WIN, trace=bool(trace))
    pathlib.Path(work, "spec.json").write_text(json.dumps(spec))
    pathlib.Path(work, "driver.ps1").write_text(DRIVER)
    env = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "HOME": home, "LANG": "C.UTF-8", "TERM": "dumb", "NO_COLOR": "1",
           "POWERSHELL_TELEMETRY_OPTOUT": "1", "POWERSHELL_UPDATECHECK": "Off", "DOTNET_CLI_TELEMETRY_OPTOUT": "1"}
    try:
        r = subprocess.run([PWSH, "-NoProfile", "-NonInteractive", "-File", str(pathlib.Path(work, "driver.ps1")), str(pathlib.Path(work, "spec.json"))],
                           stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=timeout, cwd=home, env=env)
        out, err = r.stdout, ANSI.sub("", r.stderr)
    except subprocess.TimeoutExpired:
        out, err = "", "never ends"
    finally:
        shutil.rmtree(where, ignore_errors=True)
    return out, err.replace(where, "")


def chunks(out):
    """Split a run's output into a list of items: ("L", n), ("V", name, json), ("F", name, text), ("A", i, bool),
    ("P", i, json), ("S",), ("T", [lines printed]). Blank lines at the start and end of each statement's output are
    dropped (PowerShell prints them around a table)."""
    items = []
    for m in re.finditer(r"\036([LVFAPES])([^\035\037]*)(?:\035([^\037]*))?\037|\035([^\036\035]*)\n", out):
        if m.group(4) is not None:
            if items and items[-1][0] == "T": items[-1][1].append(m.group(4))
            else: items.append(["T", [m.group(4)]])
            continue
        k, a, b = m.group(1), m.group(2), m.group(3)
        if k == "E": items.append(["E"])
        elif k == "L": items.append(["L", int(a)])
        elif k == "S": items.append(["S"])
        else: items.append([k, a, b])
    # trim blank lines at the edges of each statement's output: an E ends a statement; an L inside a loop ends a part
    for x in items:
        if x[0] == "T":
            while x[1] and not x[1][0].strip(): x[1].pop(0)
    for k, x in enumerate(items):
        if x[0] == "T":
            while x[1] and not x[1][-1].strip(): x[1].pop()
    return [x for x in items if x[0] != "T" or x[1]]


def printed(out):
    return [t for x in chunks(out) if x[0] == "T" for t in x[1]]


def flat(t):
    return re.sub(r"\s+", " ", t).strip()


def trace(lab):
    names, files, asks, pipes = set(), set(), [], []
    for i, st in enumerate(lab["steps"]):
        names |= {k[1:] if k.startswith("$") else k for k in (st.get("set") or {})}
        files |= set(st.get("put") or {})
        ln = st["ln"] if isinstance(st["ln"], list) else [st["ln"]]
        if "ask" in st: asks.append({"i": i, "ln": ln[0], "ask": st["ask"]})
        if "pipe" in st:
            pipes.append({"i": i, "ln": ln[0], "cmds": [p["cmd"] for p in st["pipe"]], "cols": [p.get("cols") or None for p in st["pipe"]]})
    out, err = run(lab, lab["code"], {"vars": sorted(names), "files": sorted(files), "asks": asks, "pipes": pipes})
    if err.strip(): bad.append("%s: PowerShell wrote an error: %s" % (lab["id"], flat(err)[-200:]))
    ran, state, cur = [], None, ({}, {})
    for x in chunks(out):
        if x[0] == "V": cur[0][x[1]] = json.loads(x[2])
        elif x[0] == "F": cur[1][x[1]] = x[2].split("\n")[:-1] if x[2] else []
        elif x[0] == "S":
            state, cur = cur, ({}, {})
            if ran and ran[-1]["after"] is None: ran[-1]["after"] = state
        elif x[0] == "L": ran.append({"ln": x[1], "out": [], "after": None, "ask": {}, "pipe": {}})
        elif x[0] == "A" and ran: ran[-1]["ask"][int(x[1])] = x[2] == "True"
        elif x[0] == "P" and ran: ran[-1]["pipe"][int(x[1])] = json.loads(x[2])
        elif x[0] == "T" and ran: ran[-1]["out"] += x[1]
    return ran


def norm(v):
    """A value as the lessons write it and as ConvertTo-Json gives it, compared the same way."""
    return json.dumps(v, sort_keys=False)


for U in d["units"]:
    for lab in U["labs"]:
        w, ran, i = lab["id"], trace(lab), 0
        if ran and ran[-1]["ln"] == len(lab["code"]) + 1: ran[-1]["ln"] = -1   # the end marker
        for k, st in enumerate(lab["steps"], 1):
            ln = st["ln"] if isinstance(st["ln"], list) else [st["ln"]]
            while i < len(ran) and ran[i]["ln"] != ln[0]:
                if ran[i]["out"]: bad.append("%s: line %d printed %r but no step shows it" % (w, ran[i]["ln"], ran[i]["out"]))
                i += 1
            if i == len(ran): bad.append("%s step %d: PowerShell never ran line %d at this point" % (w, k, ln[0])); break
            e = ran[i]; first = e; out = list(e["out"]); i += 1
            while i < len(ran) and ran[i]["ln"] in ln and ran[i]["ln"] > first["ln"]:
                e = ran[i]; out += e["out"]; i += 1
            after = e["after"] or ({}, {})
            for name, val in (st.get("set") or {}).items():
                key = name[1:] if name.startswith("$") else name
                if key not in after[0] or norm(after[0][key]) != norm(val): bad.append("%s step %d: %s is really %s" % (w, k, name, norm(after[0].get(key))))
            for name, lines in (st.get("put") or {}).items():
                if after[1].get(name) != lines: bad.append("%s step %d: %s really holds %r" % (w, k, name, after[1].get(name)))
            exp = st.get("out"); exp = [] if exp is None else exp if isinstance(exp, list) else [exp]
            if out != exp: bad.append("%s step %d: really printed %r" % (w, k, out))
            if "ask" in st and first["ask"].get(k - 1) is not st["is"]:
                bad.append("%s step %d: %s is really %s" % (w, k, st["ask"], first["ask"].get(k - 1)))
            if "pipe" in st:
                if flat(" | ".join(p["cmd"] for p in st["pipe"])) not in flat(" ".join(lab["code"][n - 1] for n in ln)):
                    bad.append("%s step %d: the pipe's commands are not the code on lines %s" % (w, k, ln))
                got = first["pipe"].get(k - 1)
                for n, p in enumerate(st["pipe"]):
                    want = p["rows"] if p.get("cols") else p["out"]
                    real = got[n] if got and n < len(got) else None
                    if real != want: bad.append("%s step %d: pipe part %d really hands on %r" % (w, k, n + 1, real))
        if any(r["out"] for r in ran[i:]): bad.append("%s: PowerShell printed more after the last step: %r" % (w, [r["out"] for r in ran[i:] if r["out"]]))
        T = lab["turn"]

        def answer(pick):
            src = "\n".join(T["code"])
            for n, b in enumerate(T["blanks"]): src = src.replace("§%d§" % n, pick(n, b))
            out, err = run(lab, src.split("\n"), timeout=30)
            return printed(out), err

        for which in range(max(len(b["ok"]) for b in T["blanks"])):
            got, err = answer(lambda n, b: b["ok"][min(which, len(b["ok"]) - 1)])
            if got != T["out"] or err.strip(): bad.append("%s your turn (answer %d): printed %r %s" % (w, which + 1, got, flat(err)[-160:]))
        for n, b in enumerate(T["blanks"]):
            for chip, why in (b.get("no") or {}).items():
                if chip not in T["chips"]: continue
                got, err = answer(lambda m, bb: chip if m == n else bb["ok"][0])
                if got == T["out"] and not err.strip(): bad.append("%s blank %d, chip %s: it prints the right answer, so it isn't wrong" % (w, n, chip))
                named = [e for e in ERRORS if e in why]
                if named and named[0] not in flat(err): bad.append("%s blank %d, chip %s: the reason says %s, PowerShell says %s" % (w, n, chip, named[0], flat(err)[-120:] or "no error"))
print(json.dumps({"bad": bad, "labs": sum(len(U["labs"]) for U in d["units"])}))
