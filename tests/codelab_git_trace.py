"""Run every Git lab of Code Lab in real Git, line by line, and compare with the steps written in vendor/codelab-git.js.

Each lab runs in its own temporary folder: a home (/home/ana in the lessons) whose repo is /home/ana/notes, and a
pretend GitHub (a bare repo; https://github.com/ is pointed at it with Git's url.insteadOf, so the lessons use the real
address). Author, email and dates are fixed, so every commit ID is the same on every computer.
lab.setup (hidden lines, test only) builds the lab's start; helpers: __seed (GitHub gets ana/notes with one commit),
__clone (this computer gets a copy in ~/notes), __kim MSG LINE (a teammate pushes a commit adding LINE to hosts.txt),
__ghmerge BRANCH (GitHub merges a pull request from BRANCH and deletes the branch).

A DEBUG trap writes a marker before every command, then the repo's state: commits, branches, origin/ labels, the branch
HEAD is on, staged / changed / new / conflicted files, GitHub's commits and branches, and the files the lab shows.
Git writes much of its output to stderr, so the lab's output is stdout and stderr together, as a terminal shows them.

Checked: lab.repo is the real start; per step, the line really runs at that point, prints out, writes the lines in
put, and leaves the repo exactly as the lessons say (the engine's own gitApply rules, copied below). Your turn: every
accepted answer prints the expected lines; a wrong chip must NOT print them, and a wrong chip whose reason quotes a
Git error really gives that error.

python3 tests/codelab_git_trace.py . --ids  also prints each lab's real commit IDs by message (for writing lessons)."""
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = sys.argv[1]
IDS = "--ids" in sys.argv
NODE = """global.window={};require(process.argv[1]+'/vendor/codelab.js');require(process.argv[1]+'/vendor/codelab-git.js');
const L=window.CODELAB_LANGS.git;console.log(JSON.stringify({bad:window.CODELAB.check(L),units:L.units}));"""
d = json.loads(subprocess.run(["node", "-e", NODE, ROOT], capture_output=True, text=True, check=True).stdout)
bad = list(d["bad"])
# Git's own wording a reason may quote (only wording that has stayed the same across Git versions)
ERRORS = ("is not a git command", "not a git repository", "did not match any file", "unknown option", "unknown switch",
          "already exists", "not found", "invalid reference", "does not appear to be a git repository", "outside repository",
          "rejected", "not a valid object name", "No such file or directory", "unknown revision")
DATE = "2026-12-01T09:00:00Z"
PRE = r"""ls() { command ls -C "$@" | expand; }
__seed() { git init -q --bare "$GH/ana/notes.git"; git clone -q https://github.com/ana/notes "$W/seed" 2>/dev/null; ( cd "$W/seed" && printf 'web01\ndb01\n' > hosts.txt && git add hosts.txt && git commit -qm "Add hosts" && git push -q origin main ); rm -rf "$W/seed"; }
__clone() { cd ~ && rmdir notes && git clone -q https://github.com/ana/notes && cd notes; }
__kim() { git clone -q https://github.com/ana/notes "$W/kim" && ( cd "$W/kim" && echo "$2" >> hosts.txt && git -c user.name=Kim -c user.email=kim@example.com commit -qam "$1" && git push -q origin HEAD ); rm -rf "$W/kim"; }
__ghmerge() { git clone -q https://github.com/ana/notes "$W/ghm" && ( cd "$W/ghm" && git -c user.name=GitHub -c user.email=noreply@github.com merge -q --no-ff -m "Merge pull request #1 from ana/$1" "origin/$1" && git push -q origin main && git push -q origin --delete "$1" ); rm -rf "$W/ghm"; }
__st() {
  local r="$HOME/notes" g="$GH/ana/notes.git" f
  printf '\036S'
  printf 'P%s\034' "$PWD"
  if git -C "$r" rev-parse --git-dir >/dev/null 2>&1; then
    printf 'H%s\034' "$(git -C "$r" symbolic-ref --short HEAD 2>/dev/null)"
    git -C "$r" for-each-ref --format='B%(refname:short) %(objectname:short=7)%1c' refs/heads | tr -d '\n'
    git -C "$r" for-each-ref --format='O%(refname:lstrip=3) %(objectname:short=7)%1c' refs/remotes/origin | tr -d '\n' | sed 's/OHEAD [0-9a-f]*\x1c//'
    git -C "$r" log --all --format='C%h|%p|%s%x1c' 2>/dev/null | tr -d '\n'
    git -C "$r" diff --cached --name-status 2>/dev/null | awk '{printf "G%s\034", $0}'
    git -C "$r" diff --name-status 2>/dev/null | awk '{printf "D%s\034", $0}'
    git -C "$r" ls-files --others --exclude-standard | awk '{printf "N%s\034", $0}'
  fi
  if [ -d "$g" ]; then
    git --git-dir="$g" for-each-ref --format='b%(refname:short) %(objectname:short=7)%1c' refs/heads | tr -d '\n'
    git --git-dir="$g" log --all --format='c%h|%p|%s%x1c' 2>/dev/null | tr -d '\n'
  fi
  for f in __FILES__; do if [ -f "$r/$f" ]; then printf 'F%s\035' "$f"; cat "$r/$f"; printf '\034'; fi; done
  printf '\037'
}
"""


def env_for(W):
    gc = pathlib.Path(W, "gitconfig")
    gc.write_text("[user]\n\tname = Ana\n\temail = ana@example.com\n[init]\n\tdefaultBranch = main\n[core]\n\tabbrev = 7\n"
                  "[log]\n\tdecorate = short\n[advice]\n\tdetachedHead = false\n[pull]\n\trebase = false\n"
                  "[url \"file://%s/gh/\"]\n\tinsteadOf = https://github.com/\n" % W)
    return {"PATH": "/usr/local/bin:/usr/bin:/bin", "LC_ALL": "C", "TERM": "dumb", "COLUMNS": "60", "HOME": W + "/home/ana",
            "GIT_CONFIG_GLOBAL": str(gc), "GIT_CONFIG_NOSYSTEM": "1", "GIT_AUTHOR_DATE": DATE, "GIT_COMMITTER_DATE": DATE,
            "GIT_CEILING_DIRECTORIES": W, "GIT_EDITOR": "false", "GIT_PAGER": "cat", "PAGER": "cat", "GIT_TERMINAL_PROMPT": "0",
            "W": W, "GH": W + "/gh"}


def shq(x):
    return "'" + str(x).replace("'", "'\\''") + "'"


def run(lab, body, extra=(), trap=False):
    """Run setup, then body (a list of lines), in a fresh folder. Returns (rc, output, folder-free output)."""
    W = os.path.realpath(tempfile.mkdtemp())
    try:
        home = pathlib.Path(W, "home", "ana", "notes")
        home.mkdir(parents=True)
        pathlib.Path(W, "gh", "ana").mkdir(parents=True)
        setup = list(lab.get("setup") or [])
        if not any(x.startswith(("__seed", "__clone")) for x in setup):
            for name, lines in (lab.get("files") or {}).items():
                (home / name).write_text("".join(x + "\n" for x in lines))
        names = sorted(set(lab.get("files") or {}) | {f for st in lab["steps"] for f in (st.get("put") or {})})
        pre = PRE.replace("__FILES__", " ".join(shq(n) for n in names) or "''")
        hide = "{ " + "; ".join(setup + list(extra)) + "; } >/dev/null 2>&1; " if setup or extra else ""
        # everything before the lab's code sits on line 1, so code line k is LINENO k+1
        script = pathlib.Path(W, "run.sh")
        lib = pathlib.Path(W, "lib.sh")
        lib.write_text(pre)
        first = ". %s; %s" % (shq(str(lib)), hide)
        if trap: first += "trap '__st; printf \"\\036L%s\\037\" \"$((LINENO-1))\"' DEBUG; trap '__st' EXIT"
        script.write_text(first + "\n" + "\n".join(body) + "\n")
        r = subprocess.run(["bash", "--norc", "--noprofile", str(script)], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                           stderr=subprocess.STDOUT, text=True, timeout=60, cwd=str(home), env=env_for(W))
        out = r.stdout.replace("file://%s/gh/" % W, "https://github.com/").replace(W, "")
        # fixed dates make git revert add a " Date: ..." line to its summary; with a real clock (author date = now) it doesn't
        out = re.sub(r"(?m)^ Date: .* 2026 \+0000\n", "", out)
        return r.returncode, out
    finally:
        shutil.rmtree(W, ignore_errors=True)


def parse_state(t):
    s = {"pwd": "", "local": None, "gh": None, "files": {}}
    loc = {"c": [], "b": {}, "o": {}, "h": "", "sg": [], "ch": [], "nw": [], "cf": []}
    gh = {"c": [], "b": {}}
    seen_local = seen_gh = False
    for part in t.split("\034"):
        if not part: continue
        k, v = part[0], part[1:]
        if k == "F":
            name, body = v.split("\035", 1)
            s["files"][name] = body.split("\n")[:-1] if body else []
            continue
        if k == "P": s["pwd"] = v
        elif k == "H": loc["h"] = v; seen_local = True
        elif k == "B": n, i = v.rsplit(" ", 1); loc["b"][n] = i
        elif k == "O": n, i = v.rsplit(" ", 1); loc["o"][n] = i
        elif k == "C": i, p, m = v.split("|", 2); loc["c"].append([i, m] + p.split())
        elif k in "GD":
            st, name = v.split("\t", 1)
            if st == "U": (loc["cf"].append(name) if name not in loc["cf"] else None)
            else: loc["sg" if k == "G" else "ch"].append(name + (" (removed)" if st == "D" else ""))
        elif k == "N": loc["nw"].append(v)
        elif k == "b": n, i = v.rsplit(" ", 1); gh["b"][n] = i; seen_gh = True
        elif k == "c": i, p, m = v.split("|", 2); gh["c"].append([i, m] + p.split()); seen_gh = True
    # a file with a conflict shows in both diffs; it is only a conflict
    loc["sg"] = [x for x in loc["sg"] if x not in loc["cf"]]
    loc["ch"] = [x for x in loc["ch"] if x not in loc["cf"]]
    if seen_local: s["local"] = loc
    if seen_gh: s["gh"] = gh
    return s


def trace(lab):
    """Returns (the state before line 1, [{ln, out, after}] one per command Bash ran)."""
    rc, out = run(lab, lab["code"], trap=True)
    ran, pending, start = [], None, None
    for m in re.finditer(r"\036S(.*?)\037|\036L(\d+)\037|([^\036]+)", out, re.S):
        if m.group(1) is not None: pending = parse_state(m.group(1))
        elif m.group(2):
            if ran: ran[-1]["after"] = pending
            n = int(m.group(2))
            if n >= 1 and start is None: start = pending
            ran.append({"ln": n, "out": "", "after": None})
        elif ran: ran[-1]["out"] += m.group(3)
    if ran: ran[-1]["after"] = pending   # the EXIT trap's state
    return start, [e for e in ran if e["ln"] >= 1]


# ---------- the engine's rules (gitApply in vendor/codelab.js), in Python ----------
def apply(R, g):
    r = {"c": [list(c) for c in R["c"]], "b": dict(R["b"]), "o": dict(R["o"]), "h": R["h"], "sg": R["sg"], "ch": R["ch"], "nw": R["nw"],
         "cf": R["cf"], "gh": R["gh"], "x": R.get("x", False)} if R else \
        {"c": [], "b": {}, "o": {}, "h": "main", "sg": [], "ch": [], "nw": [], "cf": [], "gh": None, "x": False}
    have = {c[0] for c in r["c"]}
    for c in g.get("c") or []:
        if c[0] not in have: r["c"].append(c); have.add(c[0])
    for k in ("b", "o"):
        for n, v in (g.get(k) or {}).items():
            if v is None: r[k].pop(n, None)
            else: r[k][n] = v
    if g.get("h"): r["h"] = g["h"]
    if "x" in g: r["x"] = bool(g["x"])
    for k in ("sg", "ch", "nw", "cf"):
        if k in g: r[k] = list(g[k])
    if "gh" in g: r["gh"] = g["gh"]
    return r


def reach(cs, tips):
    by = {c[0]: c for c in cs}
    seen, todo = set(), [t for t in tips if t]
    while todo:
        i = todo.pop()
        if i in seen or i not in by: continue
        seen.add(i); todo += by[i][2:]
    return {tuple(by[i]) for i in seen}


def same(exp, real, where):
    """exp: the engine's repo (or None); real: the parsed state. Adds a line to bad for each difference."""
    out = []
    loc = real["local"]
    if exp is None or exp.get("x"):
        if loc is not None: out.append("there is really a repo in ~/notes")
    else:
        if loc is None: out.append("there is really no repo in ~/notes")
        else:
            tips = list(exp["b"].values()) + list(exp["o"].values())
            ec = reach(exp["c"], tips + [exp["b"].get(exp["h"])])
            rc = {tuple(c) for c in loc["c"]}
            if ec != rc: out.append("commits are really %s" % sorted(rc, key=str))
            if exp["b"] != loc["b"]: out.append("branches are really %s" % loc["b"])
            if exp["o"] != loc["o"]: out.append("origin/ labels are really %s" % loc["o"])
            if exp["h"] != loc["h"]: out.append("HEAD is really on %s" % loc["h"])
            for k, name in (("sg", "staged"), ("ch", "changed"), ("nw", "new"), ("cf", "conflict")):
                if sorted(exp[k]) != sorted(loc[k]): out.append("%s files are really %s" % (name, loc[k]))
    if exp is not None:
        eg, rg = exp.get("gh"), real["gh"]
        if (eg is None) != (rg is None): out.append("GitHub really %s" % ("has the repo" if rg else "has no repo"))
        elif eg:
            if reach(eg["c"], list(eg["b"].values())) != {tuple(c) for c in rg["c"]}: out.append("GitHub's commits are really %s" % rg["c"])
            if eg["b"] != rg["b"]: out.append("GitHub's branches are really %s" % rg["b"])
    for x in out: bad.append("%s: %s" % (where, x))


def lines(t):
    return "".join(x + "\n" for x in t)


ids = {}
for U in d["units"]:
    for lab in U["labs"]:
        w = lab["id"]
        start, ran = trace(lab)
        if start is None: bad.append("%s: the lab never ran" % w); continue
        if IDS:
            got = {}
            for s in [start] + [e["after"] for e in ran]:
                for c in ((s["local"] or {}).get("c") or []) + ((s["gh"] or {}).get("c") or []): got[c[1]] = c[0]
            ids[w] = got
        for name, want in (lab.get("files") or {}).items():
            if start["files"].get(name) != want: bad.append("%s: at the start %s really holds %r" % (w, name, start["files"].get(name)))
        R = apply(None, lab["repo"]) if lab.get("repo") else None
        same(R, start, w + " start")
        i = 0
        for k, st in enumerate(lab["steps"], 1):
            ln = st["ln"] if isinstance(st["ln"], list) else [st["ln"]]
            while i < len(ran) and ran[i]["ln"] != ln[0]:
                if ran[i]["out"]: bad.append("%s: line %d printed %r but no step shows it" % (w, ran[i]["ln"], ran[i]["out"]))
                i += 1
            if i == len(ran): bad.append("%s step %d: Git never ran line %d at this point" % (w, k, ln[0])); break
            e = ran[i]; out, i = e["out"], i + 1
            while i < len(ran) and ran[i]["ln"] in ln and ran[i]["ln"] >= e["ln"]:
                e = ran[i]; out += e["out"]; i += 1
            exp = st.get("out"); exp = [] if exp is None else exp if isinstance(exp, list) else [exp]
            if out != lines(exp): bad.append("%s step %d: really printed %r" % (w, k, out))
            if st.get("git"): R = apply(R, st["git"])
            same(R, e["after"], "%s step %d" % (w, k))
            for name, want in (st.get("put") or {}).items():
                if e["after"]["files"].get(name) != want: bad.append("%s step %d: %s really holds %r" % (w, k, name, e["after"]["files"].get(name)))
            if "PWD" in (st.get("set") or {}) and e["after"]["pwd"] != st["set"]["PWD"]: bad.append("%s step %d: really in %s" % (w, k, e["after"]["pwd"]))
        if any(r["out"] for r in ran[i:]): bad.append("%s: Git printed more after the last step: %r" % (w, "".join(r["out"] for r in ran[i:])))
        T = lab["turn"]

        def answer(pick):
            src = "\n".join(T["code"])
            for n, b in enumerate(T["blanks"]): src = src.replace("§%d§" % n, pick(n, b))
            return run(lab, src.split("\n"), extra=T.get("setup") or ())

        want = lines(T["out"])
        for which in range(max(len(b["ok"]) for b in T["blanks"])):
            rc, got = answer(lambda n, b: b["ok"][min(which, len(b["ok"]) - 1)])
            if got != want: bad.append("%s your turn (answer %d): printed %r" % (w, which + 1, got))
        for n, b in enumerate(T["blanks"]):
            for chip, why in (b.get("no") or {}).items():
                if chip not in T["chips"]: continue
                rc, got = answer(lambda m, bb: chip if m == n else bb["ok"][0])
                if got == want: bad.append("%s blank %d, chip %s: it prints the right answer, so it isn't wrong" % (w, n, chip))
                named = [x for x in ERRORS if x in why]
                if named and named[0] not in got: bad.append("%s blank %d, chip %s: the reason says %s, Git says %r" % (w, n, chip, named[0], got[-160:] or "nothing"))
res = {"bad": bad, "labs": sum(len(U["labs"]) for U in d["units"])}
if IDS: res["ids"] = ids
print(json.dumps(res, indent=1 if IDS else None))
