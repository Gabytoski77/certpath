"""Run every Bash lab of Code Lab in real Bash, line by line, and compare with the steps written in vendor/codelab-bash.js.

Each lab runs in its own temporary home folder (/home/ana in the lessons) holding the lab's files. A DEBUG trap writes
a marker before every command Bash runs: the line number, then (just before the next marker) the variables the lab
shows, the folder it is in and the files it writes. That gives, for every line that ran: what it printed, and what was
stored and written once it had run. Paths print as /home/ana/..., whatever the real temporary folder is.

Checked per step: the line really runs at that point (a step may cover several lines: a pipe split over lines, a loop
line with its body), stores the values in set, writes the lines in put, prints out, and a test (ask) really is true
or false. A pipe step: its commands joined with | are the code on those lines, and each command's lines are what that
part of the pipe really hands on. Your turn: every accepted answer prints the expected lines; a wrong chip must NOT
print them (or it would be a right answer), and a wrong chip whose reason quotes a Bash error really gives that error."""
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = sys.argv[1]
NODE = """global.window={};require(process.argv[1]+'/vendor/codelab.js');require(process.argv[1]+'/vendor/codelab-bash.js');
const L=window.CODELAB_LANGS.bash;console.log(JSON.stringify({bad:window.CODELAB.check(L),units:L.units}));"""
d = json.loads(subprocess.run(["node", "-e", NODE, ROOT], capture_output=True, text=True, check=True).stdout)
bad = list(d["bad"])
# Bash's own wording for the errors a reason may quote
# (only wording that is the same in every Bash and coreutils version: newer ones say "integer expected" where older
# ones say "integer expression expected", and word bad options differently)
ERRORS = ("command not found", "No such file or directory", "unexpected EOF", "syntax error", "invalid number",
          "Not a directory", "Is a directory")
ENV = {"PATH": "/usr/local/bin:/usr/bin:/bin", "LC_ALL": "C", "COLUMNS": "60", "TERM": "dumb"}
# ls in a terminal prints its names across the line; with no terminal it prints one per line. -C makes the trace show
# what a learner would really see. Some ls versions (uutils, on CI's Ubuntu 26.04) pad the columns with tabs:
# expand turns them into the spaces a terminal shows. Errors still go to stderr, untouched.
LS = 'ls() { command ls -C "$@" | expand; }'


def setup(lab):
    """A fresh temporary folder with home/ana holding the lab's files. Returns (folder, home)."""
    where = os.path.realpath(tempfile.mkdtemp())
    home = pathlib.Path(where, "home", "ana")
    home.mkdir(parents=True)
    for name, lines in (lab.get("files") or {}).items():
        f = home / name
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text("".join(x + "\n" for x in lines))
    return where, str(home)


def bash(script, where, home, cwd=None, timeout=20):
    path = pathlib.Path(where, "run.sh")
    path.write_text(script)
    env = dict(ENV, HOME=home)
    r = subprocess.run(["bash", "--norc", "--noprofile", str(path)], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=timeout, cwd=cwd or home, env=env)
    return r.returncode, r.stdout.replace(where, ""), r.stderr.replace(where, "")


def trace(lab):
    where, home = setup(lab)
    names = ["PWD"] + sorted({k for st in lab["steps"] for k in (st.get("set") or {}) if k != "PWD"})
    files = sorted({f for st in lab["steps"] for f in (st.get("put") or {})})
    dump = ('__v() { local __n; for __n in %s; do if [ -n "${!__n+x}" ]; then printf "\\036V%%s\\035%%s\\037" "$__n" "${!__n}"; fi; done; '
            'for __n in %s; do if [ -f "$HOME/$__n" ]; then printf "\\036F%%s\\035" "$__n"; cat "$HOME/$__n"; printf "\\037"; fi; done; '
            'printf "\\036S\\037"; }; ') % (" ".join(names), " ".join(files) or "''")
    pre = LS + "; " + dump + "trap '__v; printf \"\\036L%s\\037\" \"$((LINENO-1))\"' DEBUG; trap '__v' EXIT\n"
    code, out, err = bash(pre + "\n".join(lab["code"]) + "\n", where, home)
    if err.strip(): bad.append("%s: Bash wrote an error: %s" % (lab["id"], err.strip()[-160:]))
    # split into: ("L", n), ("T", text printed), ("S", {vars}, {files})
    seq, i = [], 0
    for m in re.finditer(r"\036(L)(\d+)\037|\036V([^\035]*)\035([^\037]*)\037|\036F([^\035]*)\035([^\037]*)\037|\036S\037|([^\036]+)", out):
        if m.group(1): seq.append(("L", int(m.group(2))))
        elif m.group(3) is not None: seq.append(("V", m.group(3), m.group(4)))
        elif m.group(5) is not None: seq.append(("F", m.group(5), m.group(6)))
        elif m.group(7): seq.append(("T", m.group(7)))
        else: seq.append(("S",))
    # collapse V/F runs ended by S into one state
    states, cur, items = [], ({}, {}), []
    for x in seq:
        if x[0] == "V": cur[0][x[1]] = x[2]
        elif x[0] == "F": cur[1][x[1]] = x[2].split("\n")[:-1] if x[2] else []
        elif x[0] == "S": items.append(("S", cur)); cur = ({}, {})
        else: items.append(x)
    ran, last = [], None
    for x in items:
        if x[0] == "S":
            last = x[1]
            if ran and ran[-1]["after"] is None: ran[-1]["after"] = last
        elif x[0] == "L":
            if x[1] >= 1: ran.append({"ln": x[1], "out": "", "before": last, "after": None})
        elif ran: ran[-1]["out"] += x[1]
    shutil.rmtree(where, ignore_errors=True)
    return ran


def flat(t):
    return re.sub(r"\s+", " ", t).strip()


def state_script(state):
    """Bash that puts back a recorded state: the folder and the variables."""
    v, _ = state
    lines = ["cd %s" % shq(v.get("PWD", "~"))]
    lines += ["%s=%s" % (k, shq(x)) for k, x in v.items() if k != "PWD"]
    return "\n".join(lines) + "\n"


def shq(x):
    return "'" + str(x).replace("'", "'\\''") + "'"


def real(state, where):
    """A recorded state, with /home/ana paths turned back into the real temporary folder."""
    v, f = state
    return ({k: (where + x if k == "PWD" and x.startswith("/home/") else x) for k, x in v.items()}, f)


for U in d["units"]:
    for lab in U["labs"]:
        w, ran, i = lab["id"], trace(lab), 0
        for k, st in enumerate(lab["steps"], 1):
            ln = st["ln"] if isinstance(st["ln"], list) else [st["ln"]]
            while i < len(ran) and ran[i]["ln"] != ln[0]:
                if ran[i]["out"]: bad.append("%s: line %d printed %r but no step shows it" % (w, ran[i]["ln"], ran[i]["out"]))
                i += 1
            if i == len(ran): bad.append("%s step %d: Bash never ran line %d at this point" % (w, k, ln[0])); break
            e = ran[i]; out, before, i = e["out"], e["before"], i + 1
            while i < len(ran) and ran[i]["ln"] in ln and ran[i]["ln"] >= e["ln"]:
                e = ran[i]; out += e["out"]; i += 1
            after = e["after"] or ({}, {})
            for name, val in (st.get("set") or {}).items():
                if after[0].get(name) != str(val): bad.append("%s step %d: %s is really %r" % (w, k, name, after[0].get(name)))
            for name, lines in (st.get("put") or {}).items():
                if after[1].get(name) != lines: bad.append("%s step %d: %s really holds %r" % (w, k, name, after[1].get(name)))
            exp = st.get("out"); exp = [] if exp is None else exp if isinstance(exp, list) else [exp]
            if out != "".join(x + "\n" for x in exp): bad.append("%s step %d: really printed %r" % (w, k, out))
            if "ask" in st or "pipe" in st:
                where, home = setup(lab)
                pre = LS + "\n" + state_script(real(before or ({}, {}), where))
                if "ask" in st:
                    rc = bash(pre + st["ask"] + "\n", where, home)[0]
                    if (rc == 0) is not st["is"]: bad.append("%s step %d: %s is really %s" % (w, k, st["ask"], rc == 0))
                if "pipe" in st:
                    cmds = [p["cmd"] for p in st["pipe"]]
                    if flat(" | ".join(cmds)) not in flat(" ".join(lab["code"][n - 1] for n in ln)):
                        bad.append("%s step %d: the pipe's commands are not the code on lines %s" % (w, k, ln))
                    for n, p in enumerate(st["pipe"]):
                        rc, got, err = bash(pre + " | ".join(cmds[:n + 1]) + "\n", where, home)
                        if got != "".join(x + "\n" for x in p["out"]): bad.append("%s step %d: pipe part %d really hands on %r" % (w, k, n + 1, got))
                shutil.rmtree(where, ignore_errors=True)
        if any(r["out"] for r in ran[i:]): bad.append("%s: Bash printed more after the last step" % w)
        T = lab["turn"]

        def answer(pick):
            src = "\n".join(T["code"])
            for n, b in enumerate(T["blanks"]): src = src.replace("§%d§" % n, pick(n, b))
            where, home = setup(lab)
            try: return bash(LS + "\n" + src + "\n", where, home, timeout=5)
            except subprocess.TimeoutExpired: return 124, "", "never ends"
            finally: shutil.rmtree(where, ignore_errors=True)

        want = "".join(x + "\n" for x in T["out"])
        for which in range(max(len(b["ok"]) for b in T["blanks"])):
            rc, got, err = answer(lambda n, b: b["ok"][min(which, len(b["ok"]) - 1)])
            if got != want or err.strip(): bad.append("%s your turn (answer %d): printed %r %s" % (w, which + 1, got, err.strip()[-120:]))
        for n, b in enumerate(T["blanks"]):
            for chip, why in (b.get("no") or {}).items():
                if chip not in T["chips"]: continue
                rc, got, err = answer(lambda m, bb: chip if m == n else bb["ok"][0])
                if got == want and not err.strip(): bad.append("%s blank %d, chip %s: it prints the right answer, so it isn't wrong" % (w, n, chip))
                named = [e for e in ERRORS if e in why]
                if named and named[0] not in err: bad.append("%s blank %d, chip %s: the reason says %s, Bash says %s" % (w, n, chip, named[0], err.strip()[-80:] or "no error"))
print(json.dumps({"bad": bad, "labs": sum(len(U["labs"]) for U in d["units"])}))
