"""Run every SQL lab of Code Lab in real SQLite and compare with the steps written in vendor/codelab-sql.js.

Each lab gets a fresh database in memory, built from the lab's tables (a column whose values are all whole numbers
is INTEGER, the rest TEXT). The code is cut into statements: a statement ends on a line that ends with ; (or on the
last line); a line that starts with -- is a comment and belongs to the statement under it. Every step points at lines
of one statement, steps go in statement order and every statement has a step.

Checked per statement, in order:
- lit rows (hit): for each table the step lights, the rows of that table that take part, worked out from the
  statement's own FROM / JOIN / WHERE (or UPDATE / DELETE ... WHERE) as far as the step's last line goes (so a step
  on the first lines of a query lights what those lines keep). Worked out before the statement runs.
- a test (ask): SELECT (ask) really is TRUE or FALSE.
- slots (set on a lab with bind): each :name shown holds the value the lab hands over.
- then the statement runs. A step's res is exactly what it hands back (column names and values); a step's out is
  exactly "Error: " + SQLite's message when it fails; a statement that hands back rows has a step with res; one that
  fails has a step with out; and after it, every table in the database is exactly what the steps say (lab.db with
  each step's db applied).
Your turn: every accepted answer, put in the blank, gives exactly turn.res (the result of the last statement, or the
whole table turn.res.n when it has a name); no wrong chip gives it (or it would be a right answer); and a wrong chip
whose reason quotes a SQLite error really fails with it. Turns start from turn.db when there is one.

Python's own sqlite3 module runs it, so there is nothing to download."""
import json
import re
import sqlite3
import subprocess
import sys

ROOT = sys.argv[1]
NODE = """global.window={};require(process.argv[1]+'/vendor/codelab.js');require(process.argv[1]+'/vendor/codelab-sql.js');
const L=window.CODELAB_LANGS.sql;console.log(JSON.stringify({bad:window.CODELAB.check(L),units:L.units}));"""
d = json.loads(subprocess.run(["node", "-e", NODE, ROOT], capture_output=True, text=True, check=True).stdout)
bad = list(d["bad"])
# SQLite's wording for the errors a reason may quote
ERRORS = ("syntax error", "no such column", "unrecognized token", "row value misused", "wrong number of arguments", "misuse of aggregate", "incomplete input")


def text(v):
    return "NULL" if v is None else str(v)


def build(tables):
    con = sqlite3.connect(":memory:", isolation_level=None)
    for name, g in tables.items():
        types = []
        for k, col in enumerate(g["c"]):
            vals = [r[k] for r in g["r"]]
            types.append("INTEGER" if vals and all(re.fullmatch(r"-?\d+", v) for v in vals) else "TEXT")
        con.execute("CREATE TABLE %s (%s)" % (name, ", ".join("%s %s" % (c, t) for c, t in zip(g["c"], types))))
        for r in g["r"]:
            con.execute("INSERT INTO %s VALUES (%s)" % (name, ", ".join("?" * len(r))), [int(v) if t == "INTEGER" else v for v, t in zip(r, types)])
    return con


def dump(con):
    out = {}
    for (name,) in con.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"):
        cols = [x[1] for x in con.execute("PRAGMA table_info(%s)" % name)]
        rows = [[text(v) for v in r] for r in con.execute("SELECT * FROM %s ORDER BY rowid" % name)]
        out[name] = {"c": cols, "r": rows}
    return out


def statements(code):
    """[(first line, last line, text)] with 1-based line numbers"""
    out, start, buf = [], None, []
    for i, line in enumerate(code, 1):
        if start is None:
            start = i
        buf.append(line)
        s = line.strip()
        if (s.endswith(";") and not s.startswith("--")) or i == len(code):
            out.append((start, i, "\n".join(buf)))
            start, buf = None, []
    return out


def strip_comments(sql):
    """the statement without -- comments (quotes respected), on one line"""
    out, i, q = [], 0, False
    while i < len(sql):
        ch = sql[i]
        if q:
            out.append(ch)
            if ch == "'":
                if sql[i + 1:i + 2] == "'":
                    out.append("'"); i += 1
                else:
                    q = False
        elif ch == "'":
            q = True; out.append(ch)
        elif sql.startswith("--", i):
            while i < len(sql) and sql[i] != "\n":
                i += 1
            continue
        else:
            out.append(ch)
        i += 1
    return re.sub(r"\s+", " ", "".join(out)).strip().rstrip(";").strip()


KEYS = ("FROM", "WHERE", "GROUP BY", "HAVING", "ORDER BY", "LIMIT", "SET")


def clauses(sql):
    """top-level clause -> its text (outside quotes and brackets)"""
    marks, depth, q, i = [], 0, False, 0
    while i < len(sql):
        ch = sql[i]
        if q:
            if ch == "'":
                if sql[i + 1:i + 2] == "'": i += 1
                else: q = False
        elif ch == "'": q = True
        elif ch == "(": depth += 1
        elif ch == ")": depth -= 1
        elif depth == 0 and (i == 0 or not (sql[i - 1].isalnum() or sql[i - 1] == "_")):
            for k in KEYS:
                if sql.upper().startswith(k, i) and not (sql[i + len(k):i + len(k) + 1].isalnum() or sql[i + len(k):i + len(k) + 1] == "_"):
                    marks.append((i, k)); i += len(k) - 1; break
        i += 1
    out = {"HEAD": sql[:marks[0][0]].strip() if marks else sql}
    for n, (pos, k) in enumerate(marks):
        end = marks[n + 1][0] if n + 1 < len(marks) else len(sql)
        out[k] = sql[pos + len(k):end].strip()
    return out


def hits(con, sql, bind):
    """table -> positions of the rows the statement (as far as it is written) keeps, or None when it reads no table"""
    c = clauses(strip_comments(sql))
    head = c["HEAD"].upper()
    if head.startswith("SELECT") and "FROM" in c:
        frm = c["FROM"]
    elif head.startswith("UPDATE"):
        frm = c["HEAD"].split()[1]
    elif head.startswith("DELETE") and "FROM" in c:
        frm = c["FROM"]
    else:
        return None
    names = re.findall(r"(?:^|\bJOIN\s+)(\w+)", frm)
    where = (" WHERE " + c["WHERE"]) if "WHERE" in c else ""
    out = {}
    for t in names:
        order = [r[0] for r in con.execute("SELECT rowid FROM %s ORDER BY rowid" % t)]
        got = {r[0] for r in con.execute("SELECT DISTINCT %s.rowid FROM %s%s" % (t, frm, where), bind)}
        out[t] = [k for k, rid in enumerate(order) if rid in got]
    return out


def run(con, sql, bind):
    try:
        cur = con.execute(sql, bind)
        if cur.description is None:
            return ("none", None)
        return ("rows", {"c": [x[0] for x in cur.description], "r": [[text(v) for v in r] for r in cur.fetchall()]})
    except (sqlite3.Error, sqlite3.Warning) as e:
        return ("err", str(e))


def grid(g):
    return {"c": g["c"], "r": g["r"]}


def apply_db(state, change):
    for t, g in (change or {}).items():
        if g is None: state.pop(t, None)
        else: state[t] = grid(g)


labs = 0
for U in d["units"]:
    for lab in U["labs"]:
        labs += 1
        w = lab["id"]
        bind = lab.get("bind") or {}
        con = build(lab.get("db") or {})
        expect = {t: grid(g) for t, g in (lab.get("db") or {}).items()}
        stm = statements(lab["code"])
        for k, line in enumerate(lab["code"], 1):
            if ";" in line.rstrip()[:-1] and not line.strip().startswith("--") and "--" not in line:
                bad.append("%s line %d: one statement per line end (a ; in the middle)" % (w, k))
        owner, last = [], -1
        for k, s in enumerate(lab["steps"], 1):
            lns = s["ln"] if isinstance(s["ln"], list) else [s["ln"]]
            hit = [n for n, (a, b, _) in enumerate(stm) if all(a <= x <= b for x in lns)]
            if not hit:
                bad.append("%s step %d: its lines are not all in one statement" % (w, k)); owner.append(-1); continue
            if hit[0] < last:
                bad.append("%s step %d: steps must follow the statements in order" % (w, k))
            last = hit[0]
            owner.append(hit[0])
        for n, (a, b, sql) in enumerate(stm):
            mine = [(k, s) for k, s in enumerate(lab["steps"], 1) if owner[k - 1] == n]
            if not mine:
                bad.append("%s lines %d-%d: no step for this statement" % (w, a, b)); continue
            for k, s in mine:
                lns = s["ln"] if isinstance(s["ln"], list) else [s["ln"]]
                if "hit" in s:
                    part = "\n".join(lab["code"][a - 1:max(lns)])
                    got = hits(con, part, bind)
                    if got is None:
                        bad.append("%s step %d lights rows, but these lines read no table" % (w, k))
                    else:
                        if sorted(s["hit"]) != sorted(got):
                            bad.append("%s step %d lights tables %s; the query reads %s" % (w, k, sorted(s["hit"]), sorted(got)))
                        for t, want in s["hit"].items():
                            if t in got and sorted(want) != got[t]:
                                bad.append("%s step %d: in %s the query keeps rows %s, not %s" % (w, k, t, got[t], sorted(want)))
                if "ask" in s:
                    try:
                        v = bool(con.execute("SELECT (%s)" % s["ask"]).fetchone()[0])
                        if v != s["is"]: bad.append("%s step %d: %s is %s" % (w, k, s["ask"], v))
                    except sqlite3.Error as e:
                        bad.append("%s step %d: ask fails: %s" % (w, k, e))
                for name, v in (s.get("set") or {}).items():
                    if not name.startswith(":") or bind.get(name[1:]) != v:
                        bad.append("%s step %d: slot %s doesn't hold %r" % (w, k, name, v))
            kind, val = run(con, sql, bind)
            res = [s for _, s in mine if "res" in s]
            outs = [s for _, s in mine if s.get("out") is not None]
            if kind == "rows":
                if not res: bad.append("%s lines %d-%d hand back rows but no step shows them (res)" % (w, a, b))
                for s in res:
                    if grid(s["res"]) != val: bad.append("%s lines %d-%d hand back %s, not %s" % (w, a, b, json.dumps(val), json.dumps(grid(s["res"]))))
            elif kind == "err":
                if [s["out"] for s in outs] != [["Error: " + val]] and [s["out"] for s in outs] != ["Error: " + val]:
                    bad.append("%s lines %d-%d fail with %r; a step must show exactly that" % (w, a, b, "Error: " + val))
            else:
                if res: bad.append("%s lines %d-%d hand back no rows, but a step shows res" % (w, a, b))
            if kind != "err" and outs: bad.append("%s lines %d-%d don't fail, but a step shows an error" % (w, a, b))
            for _, s in mine: apply_db(expect, s.get("db"))
            now = dump(con)
            if now != expect:
                bad.append("%s after lines %d-%d the tables are %s, not %s" % (w, a, b, json.dumps(now), json.dumps(expect)))

        # Your turn
        T = lab["turn"]
        want = grid(T["res"]) if T.get("res") else None

        def answer(fill):
            code = "\n".join(T["code"])
            for i, f in enumerate(fill):
                code = code.replace("§%d§" % i, f)
            c2 = build(T.get("db") or lab.get("db") or {})
            b2 = T.get("bind") or bind
            got = ("none", None)
            for _, _, sql in statements(code.split("\n")):
                got = run(c2, sql, b2)
                if got[0] == "err": return got
            if T.get("res") and T["res"].get("n"):
                tab = dump(c2).get(T["res"]["n"])
                return ("rows", tab) if tab else ("err", "no table " + T["res"]["n"])
            return got

        if want is None:
            bad.append("%s Your turn: SQL turns show a result table (res)" % w)
            continue
        firsts = [b["ok"][0] for b in T["blanks"]]
        for bi, B in enumerate(T["blanks"]):
            for ok in B["ok"]:
                fill = list(firsts); fill[bi] = ok
                got = answer(fill)
                if got != ("rows", want):
                    bad.append("%s Your turn: answer %r gives %s" % (w, ok, json.dumps(got)))
            for chip in T["chips"]:
                if chip in B["ok"]: continue
                fill = list(firsts); fill[bi] = chip
                got = answer(fill)
                if got == ("rows", want):
                    bad.append("%s Your turn: wrong chip %r gives the right result" % (w, chip))
                why = (B.get("no") or {}).get(chip, "")
                for e in ERRORS:
                    if e in why and not (got[0] == "err" and e in got[1]):
                        bad.append("%s Your turn: chip %r should fail with %r, got %s" % (w, chip, e, json.dumps(got)))

print(json.dumps({"labs": labs, "bad": bad}, indent=1))
