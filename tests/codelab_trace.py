"""Run every Code Lab lab in real Python, line by line, and compare with the steps written in the lesson file."""
import contextlib
import copy
import io
import json
import re
import subprocess
import sys

ROOT = sys.argv[1]
NODE = """global.window={};require(process.argv[1]+'/vendor/codelab.js');require(process.argv[1]+'/vendor/codelab-python.js');
const L=window.CODELAB_LANGS.python;console.log(JSON.stringify({bad:window.CODELAB.check(L),units:L.units}));"""
d = json.loads(subprocess.run(["node", "-e", NODE, ROOT], capture_output=True, text=True, check=True).stdout)
bad = list(d["bad"])

def trace(src):
    """[(line, variables after it ran, what it printed)] for each line Python ran, in order."""
    g, buf, seen, cur = {}, io.StringIO(), [], [None]
    def snap():
        if cur[0] is not None:
            seen.append((cur[0], copy.deepcopy({k: v for k, v in g.items() if not k.startswith("__")}), buf.getvalue()))
            buf.seek(0); buf.truncate()
    def tr(frame, event, arg):
        if frame.f_code.co_filename != "<lab>":
            return None
        if event == "line":
            snap(); cur[0] = frame.f_lineno
        return tr
    code = compile(src, "<lab>", "exec")
    with contextlib.redirect_stdout(buf):
        sys.settrace(tr)
        try:
            exec(code, g)
        finally:
            sys.settrace(None)
    snap()
    return seen

same = lambda a, b: json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True)
for U in d["units"]:
    for lab in U["labs"]:
        w, ran, i = lab["id"], trace("\n".join(lab["code"])), 0
        for k, st in enumerate(lab["steps"], 1):
            ln = st["ln"] if isinstance(st["ln"], list) else [st["ln"]]
            while i < len(ran) and ran[i][0] != ln[0]:
                if ran[i][2]: bad.append("%s: line %d printed %r but no step shows it" % (w, ran[i][0], ran[i][2]))
                i += 1
            if i == len(ran): bad.append("%s step %d: Python never ran line %d at this point" % (w, k, ln[0])); break
            vars_, out = ran[i][1], ran[i][2]; i += 1
            for extra in ln[1:]:
                if i < len(ran) and ran[i][0] == extra: vars_, out = ran[i][1], out + ran[i][2]; i += 1
            for name, val in (st.get("set") or {}).items():
                if name not in vars_ or not same(vars_[name], val): bad.append("%s step %d: %s is really %r" % (w, k, name, vars_.get(name)))
            exp = st.get("out"); exp = [] if exp is None else exp if isinstance(exp, list) else [exp]
            if out != "".join(x + "\n" for x in exp): bad.append("%s step %d: really printed %r" % (w, k, out))
            if "ask" in st and eval(st["ask"]) is not st["is"]: bad.append("%s step %d: %s is really %r" % (w, k, st["ask"], eval(st["ask"])))
            for name, pos in (st.get("at") or {}).items():
                box = vars_.get(name)
                if not (isinstance(box, dict) and pos in box or isinstance(box, list) and isinstance(pos, int) and 0 <= pos < len(box)): bad.append("%s step %d: the arrow points at nothing in %s" % (w, k, name))
        if any(r[2] for r in ran[i:]): bad.append("%s: Python printed more after the last step" % w)
        T = lab["turn"]
        for which in range(max(len(b["ok"]) for b in T["blanks"])):
            src = "\n".join(T["code"])
            for n, b in enumerate(T["blanks"]): src = src.replace("§%d§" % n, b["ok"][min(which, len(b["ok"]) - 1)])
            r = subprocess.run([sys.executable, "-I", "-c", src], capture_output=True, text=True, timeout=20)
            if r.returncode or r.stdout.rstrip("\n").split("\n") != T["out"]: bad.append("%s your turn (answer %d): %r %s" % (w, which + 1, r.stdout, r.stderr[-120:]))
        for n, b in enumerate(T["blanks"]):
            for chip, why in (b.get("no") or {}).items():
                named = re.findall(r"\w+Error", why)
                if not named: continue
                src = "\n".join(T["code"])
                for m, bb in enumerate(T["blanks"]): src = src.replace("§%d§" % m, chip if m == n else bb["ok"][0])
                try: err = subprocess.run([sys.executable, "-I", "-c", src], capture_output=True, text=True, timeout=5).stderr
                except subprocess.TimeoutExpired: err = "never ends"
                if named[0] not in err: bad.append("%s blank %d, chip %s: the reason says %s, Python says %s" % (w, n, chip, named[0], err.strip()[-60:] or "no error"))
print(json.dumps({"bad": bad, "labs": sum(len(U["labs"]) for U in d["units"])}))
