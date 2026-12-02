"""Run every Code Lab lab in real Python, line by line, and compare with the steps written in the lesson file."""
import contextlib
import copy
import io
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile

ROOT = sys.argv[1]
NODE = """global.window={};require(process.argv[1]+'/vendor/codelab.js');require(process.argv[1]+'/vendor/codelab-python.js');
const L=window.CODELAB_LANGS.python;console.log(JSON.stringify({bad:window.CODELAB.check(L),units:L.units}));"""
d = json.loads(subprocess.run(["node", "-e", NODE, ROOT], capture_output=True, text=True, check=True).stdout)
bad = list(d["bad"])

NORET = object()


def trace(src, where):
    """One entry per line Python ran, in order: the line, the variables after it ran, what it printed, and inside a
    function its own variables (loc) and what it returned (ret). A line that calls one of the lab's functions gives two
    entries: one as the call starts (loc = the values passed in) and one after the function has returned."""
    g, buf, seen, cur = {}, io.StringIO(), [], [None, None]

    def safe(d):
        o = {}
        for k, v in d.items():
            if not k.startswith("__"):
                try: o[k] = copy.deepcopy(v)
                except Exception: o[k] = v   # an open file
        return o

    def snap(loc=None, ret=NORET):
        if cur[0] is None: return
        if loc is None and cur[1].f_code.co_name != "<module>": loc = safe(cur[1].f_locals)
        seen.append({"ln": cur[0], "g": safe(g), "out": buf.getvalue(), "loc": loc, "ret": ret})
        buf.seek(0); buf.truncate()

    def tr(frame, event, arg):
        if frame.f_code.co_filename != "<lab>": return None
        inner = frame.f_code.co_name != "<module>"
        if event == "call" and inner: snap(loc=safe(frame.f_locals)); cur[0] = None
        elif event == "line": snap(); cur[0], cur[1] = frame.f_lineno, frame
        elif event == "return" and inner: snap(loc=safe(frame.f_locals), ret=arg); cur[0], cur[1] = frame.f_back.f_lineno, frame.f_back
        return tr

    code, home = compile(src, "<lab>", "exec"), os.getcwd()
    os.chdir(where)
    try:
        with contextlib.redirect_stdout(buf):
            sys.settrace(tr)
            try: exec(code, g)
            finally: sys.settrace(None)
    finally:
        os.chdir(home)
    snap()
    return seen


def same(a, b):
    try: return json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True)
    except TypeError: return False


def run(src, where, timeout=20):
    return subprocess.run([sys.executable, "-I", "-c", src], capture_output=True, text=True, timeout=timeout, cwd=where)


for U in d["units"]:
    for lab in U["labs"]:
        where = tempfile.mkdtemp()
        for name, lines in (lab.get("files") or {}).items(): pathlib.Path(where, name).write_text("".join(x + "\n" for x in lines))
        w, ran, i = lab["id"], trace("\n".join(lab["code"]), where), 0
        for k, st in enumerate(lab["steps"], 1):
            ln = st["ln"] if isinstance(st["ln"], list) else [st["ln"]]
            while i < len(ran) and ran[i]["ln"] != ln[0]:
                if ran[i]["out"]: bad.append("%s: line %d printed %r but no step shows it" % (w, ran[i]["ln"], ran[i]["out"]))
                i += 1
            if i == len(ran): bad.append("%s step %d: Python never ran line %d at this point" % (w, k, ln[0])); break
            e, out = ran[i], ran[i]["out"]; i += 1
            for extra in ln[1:]:
                if i < len(ran) and ran[i]["ln"] == extra: e, out = ran[i], out + ran[i]["out"]; i += 1
            vars_, loc = e["g"], e["loc"]
            for name, val in (st.get("set") or {}).items():
                if name not in vars_ or not same(vars_[name], val): bad.append("%s step %d: %s is really %r" % (w, k, name, vars_.get(name)))
            for name in st.get("obj") or {}:
                if name not in vars_: bad.append("%s step %d: nothing named %s is stored" % (w, k, name))
            if ("fn" in st) != (loc is not None): bad.append("%s step %d: Python is %s a function here" % (w, k, "inside" if loc is not None else "not inside"))
            elif "fn" in st and not same(loc, st.get("loc") or {}): bad.append("%s step %d: inside the function the variables are really %r" % (w, k, loc))
            if "ret" in st and (e["ret"] is NORET or not same(e["ret"], st["ret"])): bad.append("%s step %d: it really returns %r" % (w, k, None if e["ret"] is NORET else e["ret"]))
            exp = st.get("out"); exp = [] if exp is None else exp if isinstance(exp, list) else [exp]
            if out != "".join(x + "\n" for x in exp): bad.append("%s step %d: really printed %r" % (w, k, out))
            if "ask" in st and eval(st["ask"]) is not st["is"]: bad.append("%s step %d: %s is really %r" % (w, k, st["ask"], eval(st["ask"])))
            for name, pos in (st.get("at") or {}).items():
                box = (loc or {}).get(name, vars_.get(name))
                if not (isinstance(box, dict) and pos in box or isinstance(box, list) and isinstance(pos, int) and 0 <= pos < len(box)): bad.append("%s step %d: the arrow points at nothing in %s" % (w, k, name))
        if any(r["out"] for r in ran[i:]): bad.append("%s: Python printed more after the last step" % w)
        T = lab["turn"]
        for which in range(max(len(b["ok"]) for b in T["blanks"])):
            src = "\n".join(T["code"])
            for n, b in enumerate(T["blanks"]): src = src.replace("§%d§" % n, b["ok"][min(which, len(b["ok"]) - 1)])
            r = run(src, where)
            if r.returncode or r.stdout.rstrip("\n").split("\n") != T["out"]: bad.append("%s your turn (answer %d): %r %s" % (w, which + 1, r.stdout, r.stderr[-120:]))
        for n, b in enumerate(T["blanks"]):
            for chip, why in (b.get("no") or {}).items():
                named = re.findall(r"\w+Error", why)
                if not named: continue
                src = "\n".join(T["code"])
                for m, bb in enumerate(T["blanks"]): src = src.replace("§%d§" % m, chip if m == n else bb["ok"][0])
                try: err = run(src, where, 5).stderr
                except subprocess.TimeoutExpired: err = "never ends"
                if named[0] not in err: bad.append("%s blank %d, chip %s: the reason says %s, Python says %s" % (w, n, chip, named[0], err.strip()[-60:] or "no error"))
print(json.dumps({"bad": bad, "labs": sum(len(U["labs"]) for U in d["units"])}))
