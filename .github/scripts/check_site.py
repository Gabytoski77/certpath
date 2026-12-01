#!/usr/bin/env python3
"""Checks the built CertPath site before it ships.

Run from the repo root:  python3 .github/scripts/check_site.py
Optional: set BASE_SHA to a commit to also check that sw.js VERSION was
bumped whenever index.html changed since that commit.

Uses only the Python standard library, so there is nothing to install.
"""
import base64
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
from html.parser import HTMLParser

ZERO_SHA = "0" * 40
OUTSIDE = re.compile(r"^\s*(https?:)?//", re.I)
# Tags that make the browser fetch something, and the attribute that says where from.
# Ordinary <a href> links to other sites are fine: they load nothing until clicked.
LOADERS = {
    "script": "src", "link": "href", "img": "src", "iframe": "src",
    "source": "src", "video": "src", "audio": "src", "embed": "src",
    "object": "data",
}

failures = []


def fail(msg):
    failures.append(msg)
    print(f"FAIL  {msg}")


def ok(msg):
    print(f"ok    {msg}")


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.outside = []        # (tag, url) loaded from another server
        self.inline_scripts = [] # text of each inline <script>
        self.csp = None
        self._in_inline = False
        self._buf = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        attr = LOADERS.get(tag)
        # rel="canonical" only names the page's own address for search engines; nothing is loaded
        if tag == "link" and (a.get("rel") or "").lower() == "canonical":
            attr = None
        if attr and a.get(attr) and OUTSIDE.match(a[attr]):
            self.outside.append((tag, a[attr]))
        if tag == "meta" and (a.get("http-equiv") or "").lower() == "content-security-policy":
            self.csp = a.get("content") or ""
        if tag == "script" and "src" not in a:
            kind = (a.get("type") or "").lower()
            # JSON data blocks are not executed, so the CSP does not need their hash
            if kind in ("", "text/javascript", "module", "application/javascript"):
                self._in_inline = True
                self._buf = []

    def handle_data(self, data):
        if self._in_inline:
            self._buf.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self._in_inline:
            self.inline_scripts.append("".join(self._buf))
            self._in_inline = False


def directive(csp, name):
    for part in csp.split(";"):
        words = part.split()
        if words and words[0].lower() == name:
            return words[1:]
    return None


def check_index():
    with open("index.html", encoding="utf-8", newline="") as f:
        html = f.read()
    page = Page()
    page.feed(html)
    page.close()

    # 1. Nothing is loaded from another server
    if page.outside:
        for tag, url in page.outside:
            fail(f"index.html loads from an outside server: <{tag}> {url[:80]}")
    else:
        ok("index.html loads nothing from outside servers")

    # 2. A Content Security Policy is present and strict
    if page.csp is None:
        fail("index.html has no Content-Security-Policy meta tag")
        return
    ok("Content-Security-Policy meta tag is present")

    if directive(page.csp, "default-src") != ["'self'"]:
        fail("CSP default-src should be exactly 'self'")
    else:
        ok("CSP default-src is 'self'")

    script_src = directive(page.csp, "script-src") or []
    for bad in ("'unsafe-inline'", "'unsafe-eval'", "*", "http:", "https:"):
        if bad in script_src:
            fail(f"CSP script-src contains {bad}, which would let injected scripts run")
    outside_hosts = [s for s in script_src if not s.startswith("'")]
    if outside_hosts:
        fail(f"CSP script-src allows outside hosts: {' '.join(outside_hosts)}")

    # 3. Every inline script matches a hash in the CSP (a hand-edited script breaks this)
    allowed = {s.strip("'") for s in script_src if s.startswith("'sha256-")}
    missing = 0
    for i, text in enumerate(page.inline_scripts, 1):
        digest = base64.b64encode(hashlib.sha256(text.encode("utf-8")).digest()).decode()
        if f"sha256-{digest}" not in allowed:
            missing += 1
            fail(f"inline script #{i} is not in the CSP (sha256-{digest}); rebuild with the build script")
    if not missing:
        ok(f"all {len(page.inline_scripts)} inline scripts match a CSP hash")


def check_404():
    # 6. The "page not found" page: on-brand, links home, runs no scripts, loads nothing from outside (v2.46)
    if not os.path.isfile("404.html"):
        fail("404.html is missing, so wrong links show GitHub's plain error page")
        return
    with open("404.html", encoding="utf-8", newline="") as f:
        html = f.read()
    page = Page()
    page.feed(html)
    page.close()
    if page.outside:
        for tag, url in page.outside:
            fail(f"404.html loads from an outside server: <{tag}> {url[:80]}")
    if page.inline_scripts or re.search(r"<script\b", html, re.I):
        fail("404.html should not contain any script")
    if page.csp is None:
        fail("404.html has no Content-Security-Policy meta tag")
        return
    if directive(page.csp, "script-src") != ["'none'"] or directive(page.csp, "default-src") != ["'none'"]:
        fail("404.html CSP should have default-src 'none' and script-src 'none'")
    style_src = directive(page.csp, "style-src") or []
    if "'unsafe-inline'" not in style_src:
        allowed = {x.strip("'") for x in style_src if x.startswith("'sha256-")}
        for text in re.findall(r"<style>(.*?)</style>", html, re.S):
            digest = base64.b64encode(hashlib.sha256(text.encode("utf-8")).digest()).decode()
            if f"sha256-{digest}" not in allowed:
                fail("404.html inline style is not in its CSP; rebuild it with make_404.py")
    if 'href="/"' not in html:
        fail("404.html has no link back to the home page")
    if not failures or not any("404.html" in m for m in failures):
        ok("404.html is present, links home, runs no scripts and has a strict CSP")


# ---------- DoD 8140 data against the pinned matrix (v2.47) ----------
PINNED_8140 = os.path.join(".github", "data", "dod8140-v3.0.json")


def js_value(text, i=0):
    """Read one JavaScript literal (object, array, string, number, true/false/null) starting at text[i].
    Object keys may be bare names or quoted. Returns (value, index after it). Never runs any code."""
    def skip(i):
        while i < len(text):
            if text[i] in " \t\r\n":
                i += 1
            elif text.startswith("/*", i):
                i = text.index("*/", i) + 2
            elif text.startswith("//", i):
                i = text.index("\n", i) + 1
            else:
                break
        return i

    def string(i):
        q, i, out = text[i], i + 1, []
        while text[i] != q:
            if text[i] == "\\":
                out.append(text[i + 1])
                i += 2
            else:
                out.append(text[i])
                i += 1
        return "".join(out), i + 1

    i = skip(i)
    c = text[i]
    if c == "{":
        obj, i = {}, skip(i + 1)
        while text[i] != "}":
            if text[i] in "\"'":
                key, i = string(i)
            else:
                m = re.compile(r"[A-Za-z_$][\w$]*").match(text, i)
                key, i = m.group(0), m.end()
            i = skip(i)
            assert text[i] == ":", "expected ':' at %d" % i
            obj[key], i = js_value(text, i + 1)
            i = skip(i)
            if text[i] == ",":
                i = skip(i + 1)
        return obj, i + 1
    if c == "[":
        arr, i = [], skip(i + 1)
        while text[i] != "]":
            v, i = js_value(text, i)
            arr.append(v)
            i = skip(i)
            if text[i] == ",":
                i = skip(i + 1)
        return arr, i + 1
    if c in "\"'":
        return string(i)
    m = re.compile(r"-?\d+(\.\d+)?|true|false|null").match(text, i)
    assert m, "unexpected %r at %d" % (text[i:i + 20], i)
    t = m.group(0)
    return {"true": True, "false": False, "null": None}.get(t, float(t) if "." in t else int(t) if t[0] in "-0123456789" else t), m.end()


def js_var(html, name):
    m = re.search(r"\bvar %s\s*=\s*" % re.escape(name), html)
    if not m:
        return None
    return js_value(html, m.end())[0]


def check_dod8140():
    # 7. The DoD 8140 work-role data and version label match the pinned matrix (Ideas & Fixes #9)
    if not os.path.isfile(PINNED_8140):
        fail(f"{PINNED_8140} is missing, so the DoD 8140 data can't be checked")
        return
    with open(PINNED_8140, encoding="utf-8") as f:
        pin = json.load(f)
    with open("index.html", encoding="utf-8") as f:
        html = f.read()
    before = len(failures)
    try:
        q8, roles, todo, enonly = (js_var(html, n) for n in ("Q8", "Q8_ROLES", "Q8_TODO", "Q8_ENONLY"))
    except Exception as e:  # a malformed literal
        fail(f"DoD 8140 data in index.html could not be read: {e}")
        return
    if not q8 or not roles:
        fail("index.html has no Q8 / Q8_ROLES data")
        return
    if q8.get("ver") != pin["version"]:
        fail(f"DoD 8140 version label is {q8.get('ver')!r}, the pinned matrix is {pin['version']!r}")
    for label in sorted(set(re.findall(r"Matrix V\d+(?:\.\d+)?", html))):
        if label != "Matrix " + pin["version"]:
            fail(f"index.html still mentions '{label}' (pinned matrix is {pin['version']})")
    site, want = set(roles), set(pin["roles"])
    for code in sorted(want - site):
        fail(f"DoD 8140 role {code} is in the pinned matrix but not on the site")
    for code in sorted(site - want):
        fail(f"DoD 8140 role {code} is on the site but not in the pinned matrix")
    for code in sorted(site & want):
        R, P = roles[code], pin["roles"][code]
        if R.get("el") != P["element"]:
            fail(f"DoD 8140 role {code}: element {R.get('el')!r}, pinned {P['element']!r}")
        for lv in ("B", "I", "A"):
            got = R.get(lv)
            if got is None:
                fail(f"DoD 8140 role {code} {pin['levels'][lv]}: not filled in on the site")
                continue
            if len(got) != len(set(got)):
                fail(f"DoD 8140 role {code} {pin['levels'][lv]}: a cert is listed twice")
            extra, missing = sorted(set(got) - set(P[lv])), sorted(set(P[lv]) - set(got))
            if extra:
                fail(f"DoD 8140 role {code} {pin['levels'][lv]}: site lists {', '.join(extra)}, not in the pinned matrix")
            if missing:
                fail(f"DoD 8140 role {code} {pin['levels'][lv]}: pinned matrix lists {', '.join(missing)}, missing on the site")
    todo_codes = {r[0] for el in (todo or {}).values() for r in el}
    if todo_codes != set(pin["no_cert_option"]):
        fail(f"roles shown as 'no cert option' {sorted(todo_codes)} differ from the pinned {sorted(pin['no_cert_option'])}")
    if sorted((enonly or {}).keys()) != sorted(pin["enabler_only_certs"]):
        fail("Q8_ENONLY (certs approved only in Enabler roles) differs from the pinned matrix")
    if len(failures) == before:
        n = sum(len(P[lv]) for P in pin["roles"].values() for lv in ("B", "I", "A"))
        ok(f"DoD 8140 data matches the pinned matrix {pin['version']} ({len(want)} roles, {n} cert listings)")


def inline_guides(html):
    """The small guide index inside index.html (var GUIDES={ "Name":{...}, ... };), one guide per line, plain JSON (v2.83)."""
    a = html.find("var GUIDES={")
    if a < 0:
        return None
    b = html.find("\n};", a)
    if b < 0:
        return None
    try:
        return json.loads(html[a + len("var GUIDES="): b + 2])
    except ValueError:
        return None


def check_guide_dates():
    # Every guide carries checked:"YYYY-MM-DD" (shown on the guide as "Facts last checked"). Missing, malformed or
    # future dates fail; a date older than 45 days only warns (the monthly fact check is due).
    with open("index.html", encoding="utf-8") as f:
        html = f.read()
    guides = inline_guides(html)
    if not guides or len(guides) < 30:
        fail("the guide index (var GUIDES={ ... }; as plain JSON) wasn't found in index.html, so guide dates can't be checked")
        return
    today = datetime.date.today()
    before, stale = len(failures), []
    for name, g in guides.items():
        c = g.get("checked")
        if c is None:
            fail(f'guide "{name}" has no checked:"YYYY-MM-DD" field')
            continue
        try:
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", c):
                raise ValueError
            d = datetime.date.fromisoformat(c)
        except (ValueError, TypeError):
            fail(f'guide "{name}" has a bad checked date {c!r} (use YYYY-MM-DD)')
            continue
        if d > today + datetime.timedelta(days=1):
            fail(f'guide "{name}" has a checked date in the future: {c}')
        elif (today - d).days > 45:
            stale.append(f"{name} ({c}, {(today - d).days} days)")
    if stale:
        print(f"WARN  {len(stale)} guide(s) not fact-checked in over 45 days: " + "; ".join(stale))
    if len(failures) == before:
        ok(f"all {len(guides)} guides have a valid checked date")


def check_guide_files():
    """v2.83: every guide lives in guides/<id>.json, loaded when it opens. The files must match the inline index."""
    sys.path.insert(0, os.path.join("build"))
    import split_guides
    with open("index.html", encoding="utf-8") as f:
        html = f.read()
    guides = inline_guides(html)
    if not guides:
        return  # check_guide_dates already reported it
    before = len(failures)
    if re.search(r'(?m)^GUIDES\["', html):
        fail('index.html still holds a whole guide (GUIDES["..."]=); guides must be in guides/*.json')
    want = {g.get("id") + ".json" for g in guides.values()} | {"_search.json"}
    have = set(os.listdir("guides")) if os.path.isdir("guides") else set()
    for extra in sorted(have - want):
        fail(f"guides/{extra} isn't used by any guide in the index")
    for name, g in guides.items():
        path = f"guides/{g['id']}.json"
        if not os.path.isfile(path):
            fail(f"{path} is missing ({name})")
            continue
        raw = open(path, "rb").read()
        try:
            full = json.loads(raw)
        except ValueError as e:
            fail(f"{path} isn't valid JSON ({e})")
            continue
        if split_guides.sha8(raw) != g.get("lz"):
            fail(f"{path}: its hash doesn't match the index (run python3 build/build_site.py)")
        if full.get("id") != g["id"] or not full.get("quiz"):
            fail(f"{path}: wrong id or no quiz")
        if split_guides.slim(full, g.get("lz")) != g:
            fail(f"{path}: the inline index entry for {name} doesn't match the guide file")
    sp = "guides/_search.json"
    lazy = re.search(r'var GUIDES_LAZY=\{"search":"([0-9a-f]{8})"\};', html)
    if not lazy:
        fail("index.html has no GUIDES_LAZY search hash")
    elif not os.path.isfile(sp) or split_guides.sha8(open(sp, "rb").read()) != lazy.group(1):
        fail(f"{sp} is missing or its hash doesn't match the one in index.html")
    if len(failures) == before:
        ok(f"{len(guides)} guide files + search file match the index and their hashes")


def jpeg_size(path):
    """(width, height) of a baseline or progressive JPEG, read from its SOF marker."""
    with open(path, "rb") as f:
        data = f.read()
    i = 2
    while i < len(data) - 9:
        if data[i] != 0xFF:
            i += 1
            continue
        marker, length = data[i + 1], int.from_bytes(data[i + 2:i + 4], "big")
        if marker in (0xC0, 0xC1, 0xC2):
            return int.from_bytes(data[i + 7:i + 9], "big"), int.from_bytes(data[i + 5:i + 7], "big")
        i += 2 + length
    return None


def check_share_preview():
    # 8. Link previews in Teams, iMessage, email and social apps (Ideas & Fixes #13)
    with open("index.html", encoding="utf-8") as f:
        head = f.read().split("</head>")[0]
    meta = dict(re.findall(r'<meta (?:property|name)="((?:og|twitter):[\w:]+)" content="([^"]*)"', head))
    before = len(failures)
    for key in ("og:title", "og:description", "og:type", "og:url", "og:image", "og:image:width", "og:image:height",
                "og:image:alt", "twitter:card"):
        if not meta.get(key):
            fail(f"share preview: <meta {key}> is missing or empty")
    for key in ("og:url", "og:image", "twitter:image"):
        v = meta.get(key, "")
        if v and not v.startswith("https://mynextcert.com/"):
            fail(f"share preview: {key} should be an https://mynextcert.com/ address, not {v}")
    img = meta.get("og:image", "").replace("https://mynextcert.com/", "")
    if img:
        if not os.path.isfile(img):
            fail(f"share preview: {img} is missing")
        else:
            if os.path.getsize(img) > 300 * 1024:
                fail(f"share preview: {img} is over 300 KB (some apps then skip the picture)")
            size = jpeg_size(img) if img.lower().endswith((".jpg", ".jpeg")) else None
            if size and (str(size[0]), str(size[1])) != (meta.get("og:image:width"), meta.get("og:image:height")):
                fail(f"share preview: {img} is {size[0]}x{size[1]} but the tags say {meta.get('og:image:width')}x{meta.get('og:image:height')}")
    if len(failures) == before:
        ok("share preview tags are complete and point at mynextcert.com")


def alloc(n, domains):
    """Split n questions across domains by weight, largest remainder (same as the page's mxAlloc)."""
    tot = sum(d["w"] for d in domains)
    out, parts, used = {}, [], 0
    for d in domains:
        x = n * d["w"] / tot
        out[d["n"]] = int(x)
        used += int(x)
        parts.append((x - int(x), d["n"]))
    parts.sort(key=lambda p: -p[0])
    i = 0
    while used < n:
        out[parts[i % len(parts)][1]] += 1
        used += 1
        i += 1
    return out


NEW_PBQ_KINDS = ("logsel", "rules", "term", "diagram", "socsim", "pentestlab")


def obj_prefix(d):
    """What a domain's objectives start with: CompTIA-style "1.0" -> "1" (objectives 1.1, 1.2...);
    LPI-style topic "011" -> "011" (objectives 011.1, 011.2...)."""
    return d[:-2] if d.endswith(".0") else d


def check_new_pbq(q, dset):
    """The new PBQ types (v2.84): same rules as vendor/pbq-engine.js, plus the content rules the page can't check:
    every scored part has a non-empty "why", references resolve, and the question has something to get wrong."""
    out = []

    def text(x, n=900):
        return isinstance(x, str) and 0 < len(x.strip()) <= n

    def why(x, label):
        if not isinstance(x, dict) or not text(x.get("why"), 700):
            out.append(f"{label} has no 'why'")
            return
        d = x.get("d", q["d"])
        if "d" in x and x["d"] not in dset:
            out.append(f"{label} has unknown domain {x['d']!r}")
        if "obj" in x and not re.fullmatch(r"\d+\.\d+", str(x["obj"])) or ("obj" in x and str(x["obj"]).split(".")[0] != obj_prefix(d)):
            out.append(f"{label} objective {x.get('obj')!r} doesn't fit domain {d}")

    if not text(q.get("title"), 200) or not text(q.get("scenario")):
        out.append("needs a title and a scenario")
    if "ticket" in q and not text(q["ticket"], 700):
        out.append("bad ticket text")
    k = q["kind"]
    # v2.114: limits the engine's own valid() enforces. A PBQ that breaks one is silently left out of the exam on the
    # page (13 live PBQs were: an R1-style host, "{print $1}" in a command, long diagram hints, LPI objectives)
    if k == "term":
        if "host" in q and not re.fullmatch(r"[A-Za-z0-9-]{1,20}", str(q["host"])):
            out.append(f"host {q['host']!r} must be 1-20 letters, digits or dashes")
        for c in q.get("cmds") or []:
            for r in c.get("run") or []:
                if isinstance(r, str) and re.search(r"[{}]", r.replace("{ip}", "", 1)):
                    out.append(f"command {r[:40]!r} has {{ or }} (only one {{ip}} is allowed)")
        if len(q.get("suggest") or []) > 8:
            out.append("at most 8 suggestion chips")
    elif k == "diagram":
        if "top" in q and not text(q["top"], 40):
            out.append("'top' must be 1-40 characters")
        for s in q.get("slots") or []:
            if "hint" in s and not text(s["hint"], 80):
                out.append(f"spot {s.get('label')!r}: hint must be 1-80 characters")
    elif k == "logsel" and isinstance(q.get("ask"), dict):
        if any(not text(o, 160) for o in q["ask"].get("opts") or []):
            out.append("every ask option must be 1-160 characters")
    if k == "logsel":
        lines = q.get("lines") or []
        if not 3 <= len(lines) <= 30 or not any(l.get("bad") for l in lines) or all(l.get("bad") for l in lines):
            out.append("needs 3-30 lines, with at least one bad and one normal line")
        for i, l in enumerate(lines):
            if not text(l.get("text"), 320) or l.get("bad") not in (0, 1):
                out.append(f"line {i + 1} needs text and bad = 0 or 1")
            why(l, f"line {i + 1}")
        a = q.get("ask")
        if a is not None:
            if not text(a.get("label"), 200) or not 2 <= len(a.get("opts", [])) <= 6 or not isinstance(a.get("a"), int) or not 0 <= a["a"] < len(a.get("opts", [])):
                out.append("ask needs a label, 2-6 options and a valid answer")
            why(a, "ask")
    elif k == "rules":
        rules = q.get("rules") or []
        ids = {r.get("id"): r for r in rules}
        if not 3 <= len(rules) <= 14 or len(ids) != len(rules):
            out.append("needs 3-14 rules with unique ids")
        if sum(1 for r in rules if r.get("need")) < 2 or all(r.get("need") for r in rules):
            out.append("needs at least 2 needed rules and at least 1 decoy rule")
        for r in rules:
            if not text(r.get("text"), 200) or r.get("need") not in (0, 1) or not re.fullmatch(r"[a-z0-9]{1,6}", str(r.get("id"))):
                out.append(f"rule {r.get('id')!r} needs an id, text and need = 0 or 1")
            why(r, f"rule {r.get('id')!r}")
        for b in q.get("before", []):
            if not (ids.get(b.get("a"), {}).get("need") and ids.get(b.get("b"), {}).get("need")) or b["a"] == b["b"]:
                out.append("a 'before' pair must name two different needed rules")
            why(b, "a 'before' pair")
        if "last" in q:
            if not ids.get((q["last"] or {}).get("id"), {}).get("need"):
                out.append("'last' must name a needed rule")
            why(q["last"] or {}, "'last'")
    elif k == "term":
        # v2.113: a suggestion chip runs as typed, so it must be "help" or one of this PBQ's own commands
        # (a chip with a literal {ip}, or a command the lab doesn't define, only ever answered "Not available")
        def _n(x):
            return re.sub(r"^sudo ", "", re.sub(r"\s*;\s*", "; ", re.sub(r"\s+", " ", re.sub(r"[\"']", "", str(x).lower()))).strip())
        def _re(t):
            return re.compile("^" + r"((?:\d{1,3}\.){3}\d{1,3})".join(re.escape(p) for p in _n(t).split("{ip}")) + "$")
        runs = [_re(r) for c in (q.get("cmds") or []) for r in (c.get("run") or []) if isinstance(r, str)]
        for chip in q.get("suggest") or []:
            if _n(chip) != "help" and not any(rx.match(_n(chip)) for rx in runs):
                out.append(f"suggestion {chip!r} is not one of this lab's commands")
        cmds, checks = q.get("cmds") or [], q.get("checks") or []
        if not 2 <= len(cmds) <= 40 or not 2 <= len(checks) <= 8:
            out.append("needs 2-40 commands and 2-8 checks")
        facts = set()
        for c in cmds:
            if not c.get("run") or len(c["run"]) > 16 or not all(text(r, 120) and r.count("{ip}") <= 1 for r in c["run"]) or not isinstance(c.get("out"), str) or len(c.get("out", "")) > 1500:
                out.append(f"command {str((c.get('run') or ['?'])[0])!r} needs 'run' lines and 'out'")
            fx = c.get("fx", [])
            facts.update([fx] if isinstance(fx, str) else fx)
        pats = [re.compile("^" + re.escape(f).replace(re.escape("{ip}"), r"(?:\d{1,3}\.){3}\d{1,3}") + "$") for f in facts]
        known = lambda f: any(p.match(f) for p in pats)  # noqa: E731
        as_list = lambda v: v if isinstance(v, list) else [v]  # noqa: E731
        for c in checks:
            if not text(c.get("t"), 200):
                out.append("every check needs a 't' (what the learner has to do)")
            why(c, f"check {str(c.get('t'))[:30]!r}")
            kinds = [x for x in ("has", "lacks", "after") if x in c]
            if len(kinds) != 1:
                out.append(f"check {str(c.get('t'))[:30]!r} needs exactly one of has / lacks / after")
                continue
            refs = as_list(c["has"] if "has" in c else c["lacks"] if "lacks" in c else c["after"]) + (as_list(c.get("of", [])) if "after" in c else [])
            for f in refs:
                if not known(f):
                    out.append(f"check {str(c.get('t'))[:30]!r} uses '{f}', which no command produces")
    elif k == "diagram":
        slots, devs = q.get("slots") or [], q.get("devs") or []
        if not 2 <= len(slots) <= 8 or len(devs) <= len(slots) or len(devs) > 12:
            out.append("needs 2-8 spots and more devices than spots (so some are decoys)")
        used = [d.get("slot") for d in devs if isinstance(d.get("slot"), int) and d["slot"] >= 0]
        if sorted(used) != list(range(len(slots))):
            out.append("every spot needs exactly one correct device")
        if not any(d.get("slot") == -1 for d in devs):
            out.append("needs at least one decoy device (slot -1)")
        for s in slots:
            if not text(s.get("label"), 60) or not text(s.get("zone"), 40):
                out.append("every spot needs a label and a zone")
        for d in devs:
            if not text(d.get("name"), 40) or not re.fullmatch(r"[a-z0-9]{1,6}", str(d.get("id"))):
                out.append(f"device {d.get('id')!r} needs an id and a name")
            why(d, f"device {d.get('id')!r}")
    elif k == "socsim":
        out.extend(check_socsim(q, dset, why, text))
    elif k == "pentestlab":
        out.extend(check_pentestlab(q, dset, why, text))
    return out


# ---- the SOC Simulator ("socsim", vendor/socsim.js): same limits as the engine, plus the made-up-data rules ----
SS_SEV = ("low", "medium", "high", "critical")
SS_ACT = ("iso", "pwd", "blk", "purge", "mon", "none")
SS_IOCK = ("ip", "domain", "hash", "file")
SS_DOC_NETS = ("192.0.2.", "198.51.100.", "203.0.113.")
SS_REAL_TLDS = {"com", "net", "org", "io", "ru", "cn", "info", "biz", "xyz", "top", "cc", "tk", "ml", "ga", "cf", "gq", "su", "ws", "pw", "us", "uk", "de", "fr", "br", "in", "gov", "mil", "edu", "co", "me", "ly", "onion", "pro", "site", "online", "club", "shop"}


def _ss_secs(t):
    m = re.fullmatch(r"(\d\d):(\d\d):(\d\d)", str(t))
    return int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3]) if m and int(m[1]) < 24 and int(m[2]) < 60 and int(m[3]) < 60 else -1


def _ss_private(ip):
    a = [int(x) for x in ip.split(".")]
    return a[0] == 10 or (a[0] == 172 and 16 <= a[1] <= 31) or (a[0] == 192 and a[1] == 168) or a[0] in (127, 0) or (a[0] == 169 and a[1] == 254)


def check_socsim_data(q):
    """Made-up data only: public IPs from the three documentation ranges, domains under .example/.test, no real indicators."""
    out = []
    blob = json.dumps(q, ensure_ascii=False)
    for ip in sorted(set(re.findall(r"(?<![\d.])(?:\d{1,3}(?:\[\.\]|\.)){3}\d{1,3}(?![\d])", blob))):
        ip = ip.replace("[.]", ".")
        if all(0 <= int(o) <= 255 for o in ip.split(".")) and not ip.startswith(SS_DOC_NETS) and not _ss_private(ip):
            out.append(f"socsim uses the public address {ip}; use only 192.0.2.x, 198.51.100.x or 203.0.113.x (or a private 10.x/172.16.x/192.168.x one)")
    for w in sorted(set(re.findall(r"(?<![\w.-])[a-z0-9][a-z0-9-]*(?:(?:\[\.\]|\.)[a-z0-9-]+)+(?![\w-])", blob.lower()))):
        tld = w.replace("[.]", ".").rsplit(".", 1)[-1]
        if tld in SS_REAL_TLDS:
            out.append(f"socsim uses the domain {w!r}; use only names under .example or .test")
    return out


SS_CORE_PANES = ("al", "siem", "term", "rep")
SS_TOOL_PANES = ("mail", "pcap", "edr", "chef", "evtx", "authlog", "weblog", "kql", "fw", "chat", "cont", "att", "tl", "out", "hunt", "fleet", "signin", "art", "dlp", "audit", "board")


def check_socsim_panes(q, why, facts):
    """v2.104: optional q.panes / q.lead / q.start / q.tools (vendor/socsim-tools.js). Adds the facts the tool screens can log."""
    out = []
    if q.get("start") is not None:
        s = q["start"]
        if not isinstance(s, dict) or s.get("kind") not in ("alert", "user", "intel", "page", "hunt") or not isinstance(s.get("from"), str) or not 0 < len(s["from"]) <= 120 or not isinstance(s.get("body"), str) or not 0 < len(s["body"]) <= 900:
            out.append("socsim 'start' needs kind (alert/user/intel/page/hunt), from (up to 120 characters) and body (up to 900)")
    if "guided" in q and (q["guided"] != 1 or len([c for c in q.get("checks") or [] if "lacks" not in c]) < 2):
        out.append("socsim 'guided' must be 1 and needs 2+ checks that aren't 'lacks' (they become the step list)")
    panes = q.get("panes")
    if panes is None:
        if "lead" in q or "tools" in q:
            out.append("socsim 'lead' and 'tools' need 'panes'")
        return out
    if not isinstance(panes, list) or not 2 <= len(panes) <= 6 or len(set(map(str, panes))) != len(panes) or any(p not in SS_CORE_PANES + SS_TOOL_PANES for p in panes):
        return out + ["socsim 'panes' is 2-6 different ids from " + ", ".join(SS_CORE_PANES + SS_TOOL_PANES)]
    if "al" not in panes or "rep" not in panes:
        out.append("socsim 'panes' must include al (alerts) and rep (case report)")
    if "lead" in q and q["lead"] not in panes:
        out.append("socsim 'lead' must be one of the panes")
    tools = q.get("tools") or {}
    for k in tools:
        if k not in panes or k in SS_CORE_PANES:
            out.append(f"socsim tools.{k} is not a tool pane listed in 'panes'")
    for p in panes:
        if p in SS_TOOL_PANES and not isinstance(tools.get(p), dict):
            out.append(f"socsim pane {p!r} needs data in tools.{p}")
    ints = lambda x, lo, hi: isinstance(x, int) and not isinstance(x, bool) and lo <= x <= hi  # noqa: E731
    text = lambda x, n: isinstance(x, str) and x.strip() != "" and len(x) <= n  # noqa: E731
    for p in panes:
        c = tools.get(p)
        if not isinstance(c, dict):
            continue
        facts.add(p + ":use")
        asks = c.get("asks") or []
        if len(asks) > 3:
            out.append(f"socsim tools.{p} has more than 3 asks")
        for a in asks:
            why(a, f"ask {a.get('id')!r} in tools.{p}")
            if not re.fullmatch(r"[a-z0-9]{1,8}", str(a.get("id"))) or not isinstance(a.get("t"), str) or not a.get("ans"):
                out.append(f"an ask in tools.{p} needs id, t and ans")
            if a.get("line") is not None:   # v2.106 click-the-evidence ask: ans = index of a word in the line
                words = str(a["line"]).split(" ")
                if a.get("opts") is not None or not all(re.fullmatch(r"\d{1,2}", str(x)) and int(x) < len(words) and words[int(x)] for x in (a["ans"] if isinstance(a["ans"], list) else [a["ans"]])):
                    out.append(f"ask {a.get('id')!r} in tools.{p}: a line ask needs ans = the index of a word in the line, and no opts")
                continue
            vs = [o[0] for o in a.get("opts") or []]
            if a.get("opts") is not None and (not 2 <= len(vs) <= 8 or any(x not in vs for x in (a["ans"] if isinstance(a["ans"], list) else [a["ans"]]))):
                out.append(f"ask {a.get('id')!r} in tools.{p}: opts need 2-8 choices and ans must be one of them")
        if p == "mail":
            if not 1 <= len(c.get("msgs") or []) <= 6:
                out.append("tools.mail needs 1-6 msgs")
            for m in c.get("msgs") or []:
                facts.add("mail:open:" + str(m.get("id")))
                if not 1 <= len(m.get("hdr") or []) <= 14 or not re.fullmatch(r"[0-9a-f]{64}", (m.get("att") or {"sha": "0" * 64})["sha"]):
                    out.append(f"mail {m.get('id')!r} needs 1-14 hdr lines and a 64-character lowercase hex att.sha")
                for hd in m.get("hdr") or []:
                    facts.add("mail:hdr:" + re.sub(r"[^a-z0-9-]", "", str(hd.get("k", "")).lower()))
                facts.update(["mail:link", "mail:hash"])
                facts.update(f"mail:link:{i}" for i in range(3))
        elif p == "pcap":
            pk = c.get("pkts") or []
            if not 3 <= len(pk) <= 120 or len({x.get("n") for x in pk}) != len(pk):
                out.append("tools.pcap needs 3-120 packets with different n")
            for x in pk:
                if x.get("proto") not in ("TCP", "UDP", "DNS", "HTTP", "TLS", "ICMP") or not ints(x.get("len"), 20, 65535) or not isinstance(x.get("t"), (int, float)):
                    out.append(f"pcap packet {x.get('n')!r} needs proto, len and t")
                facts.add(f"pcap:pkt:{x.get('n')}")
            for st in c.get("streams") or []:
                facts.add(f"pcap:stream:{st.get('id')}")
            facts.update(["pcap:filter", "pcap:conv"])
        elif p == "edr":
            pr = c.get("procs") or []
            if not 2 <= len(pr) <= 40 or len({x.get("pid") for x in pr}) != len(pr):
                out.append("tools.edr needs 2-40 procs with different pid")
            for x in pr:
                facts.add(f"edr:node:{x.get('pid')}")
            facts.add("edr:isolate")
        elif p == "chef":
            if not 1 <= len(c.get("samples") or []) <= 4:
                out.append("tools.chef needs 1-4 samples")
            for g in c.get("goals") or []:
                facts.add("chef:got:" + str(g.get("fx")))
        elif p == "evtx":   # v2.105
            evs = c.get("evs") or []
            if not 3 <= len(evs) <= 200 or len({x.get("n") for x in evs}) != len(evs):
                out.append("tools.evtx needs 3-200 evs with different n")
            for x in evs:
                if not ints(x.get("id"), 1, 65535) or _ss_secs(x.get("t")) < 0 or x.get("src") not in ("Security", "System", "Sysmon") or x.get("lvl") not in ("Information", "Audit Success", "Audit Failure", "Warning", "Error") or not isinstance(x.get("f"), dict) or not 1 <= len(x["f"]) <= 10 or not text(x.get("msg"), 300) or not text(x.get("pc"), 60):
                    out.append(f"evtx event {x.get('n')!r} needs id, t, src, lvl, pc, msg and 1-10 fields")
                    continue
                facts.update(["evtx:id:%d" % x["id"], "evtx:ev:%s" % x.get("n")] + ["evtx:field:" + k.lower() for k in x["f"]] + ["evtx:group:" + k.lower() for k in x["f"]])
                fx = x.get("fx", [])
                facts.update([fx] if isinstance(fx, str) else fx)
            facts.update(["evtx:filter", "evtx:xml", "evtx:group:eventid", "evtx:group:computer"])
        elif p == "authlog":
            if not 3 <= len(c.get("lines") or []) <= 400 or not all(text(x, 240) for x in c.get("lines") or []):
                out.append("tools.authlog needs 3-400 lines of up to 240 characters")
            facts.update(["authlog:run", "authlog:uniq"] + ["authlog:" + k for k in ("last", "lastb") if c.get(k)])
            for f in c.get("find") or []:
                if not (isinstance(f, list) and len(f) == 2 and re.fullmatch(r"[a-z0-9_]{1,16}", str(f[0])) and text(f[1], 40)):
                    out.append("tools.authlog find entries are [fact, text]")
                    continue
                if not any(f[1].lower() in x.lower() for x in c.get("lines") or []):
                    out.append(f"tools.authlog find text {f[1]!r} is in no log line")
                facts.add("authlog:" + f[0])
        elif p == "weblog":
            rq = c.get("reqs") or []
            if not 3 <= len(rq) <= 200 or len({x.get("n") for x in rq}) != len(rq):
                out.append("tools.weblog needs 3-200 reqs with different n")
            for x in rq + (c.get("waf") or []):
                fx = x.get("fx", [])
                facts.update([fx] if isinstance(fx, str) else fx)
            for x in rq:
                if not ints(x.get("st"), 100, 599) or not ints(x.get("b"), 0, 99999999) or _ss_secs(x.get("t")) < 0:
                    out.append(f"weblog request {x.get('n')!r} needs t, st (status) and b (bytes)")
                facts.add(f"weblog:req:{x.get('n')}")
            facts.update(["weblog:filter", "weblog:decode", "weblog:waf"])
        elif p == "kql":
            facts.add("kql:q")
        elif p == "chat":   # v2.106
            qs = c.get("qs") or []
            ids2 = {x.get("id") for x in qs}
            if not 2 <= len(qs) <= 8 or len(ids2) != len(qs):
                out.append("tools.chat needs 2-8 qs with different ids")
            for g in ("need", "never"):
                if c.get(g) is not None:
                    why(c[g], f"tools.chat {g}")
                    if not c[g].get("ids") or any(i not in ids2 for i in c[g]["ids"]):
                        out.append(f"tools.chat {g}.ids must name questions in qs")
            if c.get("need") is None and c.get("never") is None:
                out.append("tools.chat needs need or never (something to grade)")
            for x in qs:
                facts.add("chat:q:" + str(x.get("id")))
                fx = x.get("fx", [])
                facts.update([fx] if isinstance(fx, str) else fx)
        elif p == "cont":
            acts = c.get("acts") or []
            if not 3 <= len(acts) <= 10 or not any(x.get("kind") == "good" for x in acts) or not any(x.get("kind") == "bad" for x in acts) or any(x.get("kind") not in ("good", "bad", "ok") for x in acts):
                out.append("tools.cont needs 3-10 acts with kind good/bad/ok, at least one good and one bad")
            for g in ("good", "bad"):
                why(c.get(g) or {}, f"tools.cont {g}")
            facts.update("cont:" + str(x.get("id")) for x in acts)
        elif p == "att":
            why(c, "tools.att")
            ids2 = [t[0] for col in c.get("cols") or [] for t in col[1]]
            if len(ids2) < 6 or len(set(ids2)) != len(ids2) or not c.get("ans") or any(t not in ids2 for t in c["ans"]):
                out.append("tools.att needs 6+ different techniques and ans from them")
            facts.add("att:pick")
        elif p == "out":   # v2.107
            why(c, "tools.out")
            if c.get("kind") == "block":
                if not 1 <= len(c.get("want") or []) <= 6:
                    out.append("tools.out (block) needs 1-6 want indicators")
            elif c.get("kind") == "pick":
                o2 = c.get("opts") or []
                if not 4 <= len(o2) <= 8 or not any(o[2] == 1 for o in o2) or not any(o[2] == 0 for o in o2):
                    out.append("tools.out (pick) needs 4-8 opts with at least one right and one wrong line")
            else:
                out.append("tools.out kind must be block or pick")
            facts.add("out:done")
        elif p == "fleet":   # v2.108
            hs = {x.get("h") for x in c.get("hosts") or []}
            pr = c.get("procs") or []
            if not 2 <= len(hs) <= 20 or not 3 <= len(pr) <= 200 or len({x.get("n") for x in pr}) != len(pr) or any(x.get("h") not in hs for x in pr):
                out.append("tools.fleet needs 2-20 hosts and 3-200 procs (different n) on those hosts")
            if any("sha" in x and not re.fullmatch(r"[0-9a-f]{32,64}", str(x["sha"])) for x in pr):
                out.append("tools.fleet proc sha must be a lowercase hex hash (32-64 characters)")
            facts.update(["fleet:q"] + ["fleet:host:" + str(h).lower() for h in hs] + ["fleet:proc:%s" % x.get("n") for x in pr])
            for x in pr:
                fx = x.get("fx", [])
                facts.update([fx] if isinstance(fx, str) else fx)
        elif p == "signin":
            rows = c.get("rows") or []
            if not 3 <= len(rows) <= 200 or len({x.get("n") for x in rows}) != len(rows) or any(x.get("res") not in ("success", "failure", "mfa_required", "interrupted") for x in rows):
                out.append("tools.signin needs 3-200 rows (different n) with res success/failure/mfa_required/interrupted")
            if any(m.get("res") not in ("approved", "denied", "no_response") for m in c.get("mfa") or []):
                out.append("tools.signin mfa res must be approved/denied/no_response")
            facts.update(["signin:filter", "signin:mfa"] + ["signin:user:" + str(x.get("user")).lower() for x in rows] + ["signin:row:%s" % x.get("n") for x in rows])
            for x in rows + (c.get("mfa") or []):
                fx = x.get("fx", [])
                facts.update([fx] if isinstance(fx, str) else fx)
        elif p == "art":
            ids2 = []
            for hx in c.get("hosts") or []:
                for k, items in (hx.get("cats") or {}).items():
                    if k not in ("task", "svc", "run", "lsass", "recent"):
                        out.append(f"tools.art category {k!r} must be task/svc/run/lsass/recent")
                    facts.add("art:%s:%s" % (str(hx.get("h")).lower(), k))
                    for it in items:
                        ids2.append(it.get("id"))
                        fx = it.get("fx", [])
                        facts.update([fx] if isinstance(fx, str) else fx)
                        if it.get("sig") not in ("yes", "no"):
                            out.append(f"tools.art item {it.get('id')!r} needs sig yes/no")
            if len(ids2) < 3 or len(set(ids2)) != len(ids2):
                out.append("tools.art needs 3+ items with different ids")
            if c.get("ans") is not None:
                why(c, "tools.art")
                if not c["ans"] or any(i not in ids2 for i in c["ans"]) or len(c["ans"]) >= len(ids2):
                    out.append("tools.art ans must name some (not all) of its items")
            facts.add("art:mark")
        elif p == "dlp":   # v2.109
            rows = c.get("rows") or []
            if not 3 <= len(rows) <= 200 or len({x.get("n") for x in rows}) != len(rows) or c.get("bin", 5) not in (1, 5, 10, 15):
                out.append("tools.dlp needs 3-200 rows (different n) and bin 1/5/10/15")
            if any(x.get("act") not in ("read", "upload", "export", "mail", "print", "copy") or x.get("unit") not in ("files", "MB", "KB", "rows", "pages") or not isinstance(x.get("qty"), int) for x in rows):
                out.append("tools.dlp rows need act read/upload/export/mail/print/copy, unit files/MB/KB/rows/pages and a whole-number qty")
            facts.update(["dlp:filter"] + ["dlp:who:" + str(x.get("who")).lower() for x in rows] + ["dlp:row:%s" % x.get("n") for x in rows])
            for x in rows:
                fx = x.get("fx", [])
                facts.update([fx] if isinstance(fx, str) else fx)
        elif p == "audit":
            recs, allow = c.get("recs") or [], c.get("allow") or {}
            if not text(c.get("src"), 60) or not isinstance(allow, dict) or not 1 <= len(allow) <= 12 or not 3 <= len(recs) <= 200 or len({x.get("n") for x in recs}) != len(recs) or any(x.get("role") not in allow for x in recs):
                out.append("tools.audit needs src, an allow map (1-12 roles) and 3-200 recs (different n) whose roles are in it")
            facts.update(["audit:filter", "audit:outside", "audit:roles"] + ["audit:user:" + str(x.get("user")).lower() for x in recs] + ["audit:row:%s" % x.get("n") for x in recs])
            for x in recs:
                fx = x.get("fx", [])
                facts.update([fx] if isinstance(fx, str) else fx)
        elif p == "board":
            cards, cols, ans = c.get("cards") or [], c.get("cols") or [], c.get("ans") or {}
            cids, kids = [x.get("id") for x in cards], [x.get("id") for x in cols]
            why(c, "tools.board")
            if not 3 <= len(cards) <= 10 or not 2 <= len(cols) <= 4 or len(set(cids)) != len(cids) or len(set(kids)) != len(kids) or sorted(ans) != sorted(cids) or any(v not in kids for v in ans.values()):
                out.append("tools.board needs 3-10 cards, 2-4 cols and an ans that puts every card in a column")
            elif len(set(ans.values())) < 2:
                out.append("tools.board ans must use at least 2 columns")
            if c.get("first") is not None:
                why(c["first"], "tools.board first")
                if c["first"].get("ans") not in cids:
                    out.append("tools.board first.ans must be a card id")
            facts.update(["board:move", "board:first"])
        elif p == "hunt":
            if not text(c.get("hyp"), 500) or not 1 <= len(c.get("leads") or []) <= 5 or len(c.get("asks") or []) < 2:
                out.append("tools.hunt needs hyp, 1-5 leads and 2-3 asks")
            facts.add("hunt:open")
        elif p == "tl":
            why(c, "tools.tl")
            ids2 = [x.get("id") for x in c.get("items") or []]
            if not 3 <= len(ids2) <= 8 or sorted(c.get("start") or []) != sorted(ids2) or c.get("start") == ids2:
                out.append("tools.tl needs 3-8 items and a start order that is a shuffle of them (not already right)")
            nd = sum(1 for x in c.get("items") or [] if x.get("decoy"))
            if nd > 2 or len(ids2) - nd < 3:
                out.append("tools.tl can have at most 2 decoys and needs at least 3 real steps")
            facts.add("tl:order")
        elif p == "fw":
            fl = c.get("flows") or []
            if not 3 <= len(fl) <= 200 or len({x.get("n") for x in fl}) != len(fl):
                out.append("tools.fw needs 3-200 flows with different n")
            for x in fl:
                if x.get("proto") not in ("TCP", "UDP") or x.get("act") not in ("allow", "deny") or not ints(x.get("b"), 0, 999999999) or not ints(x.get("dp"), 0, 65535):
                    out.append(f"fw flow {x.get('n')!r} needs proto TCP/UDP, act allow/deny, dp and b")
                for k in ("src", "dst", "dp", "act"):
                    facts.add(f"fw:chip:{k}:{x.get(k)}")
                fx = x.get("fx", [])
                facts.update([fx] if isinstance(fx, str) else fx)
            if c.get("rule") is not None:
                why(c["rule"], "tools.fw rule")
                w = c["rule"].get("want") or {}
                if w.get("dir") not in ("in", "out") or not w.get("dst") or not any(x.get("dst") == w.get("dst") for x in fl):
                    out.append("tools.fw rule.want needs dir (in/out) and a dst that appears in the flows")
            facts.update(["fw:rule", "fw:chip", "fw:top"])
    return out


def check_socsim(q, dset, why, text):
    out = []
    ints = lambda x, lo, hi: isinstance(x, int) and not isinstance(x, bool) and lo <= x <= hi  # noqa: E731
    solo = q.get("solo")   # v2.118 single-screen mode: one tool screen, 1-3 graded parts, no alerts / case report / clock
    if solo is not None:
        if solo not in SS_TOOL_PANES:
            out.append("socsim 'solo' must be one tool pane id: " + ", ".join(SS_TOOL_PANES))
        for k in ("panes", "lead", "alerts", "start", "guided", "cmds", "suggest", "suggestq", "vary"):
            if k in q:
                out.append(f"a single-screen socsim (solo) can't have '{k}'")
        if not isinstance(q.get("tools"), dict) or list(q["tools"]) != [solo]:
            out.append("a single-screen socsim needs tools with exactly one key: the solo pane")
        if "minutes" in q and not ints(q["minutes"], 1, 45):
            out.append("socsim 'minutes' is 1 to 45")
        if ("day" in q and not re.fullmatch(r"\d{4}-\d\d-\d\d", str(q["day"]))) or ("now" in q and _ss_secs(q["now"]) < 0):
            out.append("socsim 'day' is YYYY-MM-DD and 'now' is HH:MM:SS")
        alerts = []
    else:
        if not ints(q.get("minutes"), 1, 45):
            out.append("socsim needs 'minutes' (the scenario countdown) from 1 to 45")
        if not re.fullmatch(r"\d{4}-\d\d-\d\d", str(q.get("day", ""))) or _ss_secs(q.get("now")) < 0:
            out.append("socsim needs 'day' (YYYY-MM-DD) and 'now' (HH:MM:SS)")
        alerts = q.get("alerts") or []
        ids = {}
        if not 1 <= len(alerts) <= 12:
            out.append("socsim needs 1-12 alerts")
        for a in alerts:
            aid = a.get("id")
            lab = f"alert {aid!r}"
            if not re.fullmatch(r"[a-z0-9]{1,6}", str(aid)) or aid in ids:
                out.append(f"{lab} needs a unique id (a-z, 0-9, up to 6)")
            if not text(a.get("name"), 120) or a.get("sev") not in SS_SEV or _ss_secs(a.get("t")) < 0 or not text(a.get("host"), 60) or not text(a.get("desc"), 600):
                out.append(f"{lab} needs a name, sev (low/medium/high/critical), t (HH:MM:SS), host and desc")
            if "at" in a and not ints(a["at"], 0, 2700):
                out.append(f"{lab} 'at' must be seconds from 0 to 2700")
            if "after" in a and a["after"] not in ids:
                out.append(f"{lab} 'after' must name an alert listed before it")
            if "sla" in a and not ints(a["sla"], 60, 2700):
                out.append(f"{lab} 'sla' must be seconds from 60 to 2700")
            rep = (a.get("ans") or {}).get("rep")
            if rep is not None:   # v2.107 graded case report
                why(rep, f"{lab} rep")
                ev2 = rep.get("ev") or []
                tp1 = (a.get("ans") or {}).get("tp") == 1
                if not 3 <= len(ev2) <= 6 or len({e[0] for e in ev2}) != len(ev2) or not any(e[2] == 1 for e in ev2) or not any(e[2] == 0 for e in ev2) or any(not re.fullmatch(r"[a-z0-9]{1,4}", str(e[0])) or not text(e[1], 160) for e in ev2):
                    out.append(f"{lab} rep.ev needs 3-6 [id, statement, 1/0] with at least one true and one false statement")
                wl = rep.get("when") if isinstance(rep.get("when"), list) else [rep.get("when")]
                if tp1 != ("when" in rep) or ("when" in rep and (not 1 <= len(wl) <= 3 or any(_ss_secs(t) < 0 for t in wl))):
                    out.append(f"{lab} rep.when (HH:MM:SS, or a list of up to 3) is needed on true positives and only there")
            if "reopens" in a and (a["reopens"] not in ids or ("at" not in a and "after" not in a)):
                out.append(f"{lab} 'reopens' must name an alert listed before it, and the twist alert must arrive later (at or after)")
            ids[aid] = a
            an = a.get("ans") or {}
            if an.get("tp") not in (0, 1):
                out.append(f"{lab} needs ans.tp = 0 or 1")
                continue
            if not text(an.get("why"), 700):
                out.append(f"{lab} ans has no 'why'")
            why(an.get("cls") or {}, f"{lab} cls")
            why(an.get("esc") or {}, f"{lab} esc")
            if "v" in (an.get("esc") or {}) and an["esc"]["v"] not in (0, 1):
                out.append(f"{lab} esc.v must be 0 or 1")
            if an["tp"]:
                for part in ("sev", "tech", "host", "act"):
                    if not an.get(part):
                        out.append(f"{lab} is a true positive, so ans.{part} is needed")
                if not an.get("iocs"):
                    out.append(f"{lab} is a true positive, so it needs at least one ioc")
            if an.get("sev"):
                why(an["sev"], f"{lab} sev")
                if an["sev"].get("v") not in SS_SEV:
                    out.append(f"{lab} sev.v is not a severity")
            if an.get("tech"):
                why(an["tech"], f"{lab} tech")
                if not re.fullmatch(r"T\d{4}(\.\d{3})?", str(an["tech"].get("v"))):
                    out.append(f"{lab} tech.v is not an ATT&CK id")
            if an.get("act"):
                why(an["act"], f"{lab} act")
                if an["act"].get("v") not in SS_ACT:
                    out.append(f"{lab} act.v is not one of {', '.join(SS_ACT)}")
            if an.get("host"):
                why(an["host"], f"{lab} host")
                hv = an["host"].get("v")
                if not (text(hv, 120) or (isinstance(hv, list) and 1 <= len(hv) <= 4 and all(text(x, 120) for x in hv))):
                    out.append(f"{lab} host.v needs text or a short list of text")
            for c in an.get("iocs") or []:
                why(c, f"{lab} ioc {str(c.get('v'))[:20]!r}")
                if c.get("k") not in SS_IOCK or not text(c.get("v"), 200) or c.get("need", 1) not in (0, 1):
                    out.append(f"{lab} has an ioc with a bad k (ip/domain/hash/file), v or need")
            if len(an.get("iocs") or []) > 8:
                out.append(f"{lab} has more than 8 iocs")
        if not any(not a.get("at") and not a.get("after") for a in alerts):
            out.append("socsim needs at least one alert that is in the queue from the start")
        hunt = (q.get("start") or {}).get("kind") == "hunt"
        if (not hunt and not any((a.get("ans") or {}).get("tp") == 1 for a in alerts)) or not any((a.get("ans") or {}).get("tp") == 0 for a in alerts):
            out.append("socsim needs at least one true positive and one false positive alert (a hunt needs only false positives: its finding is the true positive)")
        if hunt and "hunt" not in (q.get("panes") or []):
            out.append("a hunt scenario (start kind hunt) needs the hunt pane")
    ev = q.get("events") or []
    if not (0 if solo is not None else 3) <= len(ev) <= 400:
        out.append("socsim needs 3-400 events")
    facts = set()
    for i, e in enumerate(ev):
        f = e.get("f")
        if _ss_secs(e.get("t")) < 0 or not re.fullmatch(r"[a-z0-9_]{1,16}", str(e.get("i"))) or not re.fullmatch(r"[a-z0-9_:]{1,24}", str(e.get("st"))) or not text(e.get("raw"), 320) or not isinstance(f, dict):
            out.append(f"event {i + 1} needs t (HH:MM:SS), i (index), st (sourcetype), raw and f (fields)")
            continue
        if len(f) > 12 or not all(re.fullmatch(r"[a-z_][a-z0-9_]{0,23}", k) and k not in ("index", "sourcetype") and isinstance(v, str) and len(v) <= 120 for k, v in f.items()):
            out.append(f"event {i + 1} has too many fields, or a bad field name or value (names are lowercase, values are text)")
        fx = e.get("fx", [])
        facts.update([fx] if isinstance(fx, str) else fx)
    for t in q.get("ti") or []:
        if not text(t.get("ind"), 200) or t.get("v") not in ("malicious", "suspicious", "benign") or not text(t.get("note"), 300):
            out.append("a ti entry needs ind, v (malicious/suspicious/benign) and note")
        facts.add("ti:" + str(t.get("ind", "")).lower().strip().rstrip("."))
        fx = t.get("fx", [])
        facts.update([fx] if isinstance(fx, str) else fx)
    if len(q.get("ti") or []) > 30:
        out.append("more than 30 ti entries")
    facts.update(["dec:b64", "dec:url", "dec:defang", "dec:refang"])
    out.extend(check_socsim_panes(dict(q, panes=["al", "rep", solo]) if solo in SS_TOOL_PANES else q, why, facts))
    cmds = q.get("cmds") or []
    if len(cmds) > 30:
        out.append("more than 30 commands")
    for c in cmds:
        if not c.get("run") or len(c["run"]) > 8 or not all(text(r, 120) for r in c["run"]) or not isinstance(c.get("out"), str) or len(c.get("out", "")) > 1500:
            out.append(f"command {str((c.get('run') or ['?'])[0])!r} needs 'run' lines (up to 120 characters each) and 'out'")
        fx = c.get("fx", [])
        facts.update([fx] if isinstance(fx, str) else fx)
    for sq in q.get("suggestq") or []:
        if not text(sq, 200) or "|" in sq and not re.search(r"\|\s*(stats count|table|sort|head)\b", sq):
            out.append(f"suggested search {str(sq)[:30]!r} uses a command the simulator doesn't have")
    as_list = lambda v: v if isinstance(v, list) else [v]  # noqa: E731
    if len(q.get("checks") or []) > 8:
        out.append("more than 8 checks")
    for c in q.get("checks") or []:
        lab = f"check {str(c.get('t'))[:30]!r}"
        if not text(c.get("t"), 200):
            out.append("every check needs a 't' (what the learner has to do)")
        why(c, lab)
        kinds = [x for x in ("has", "lacks", "after") if x in c]
        if len(kinds) != 1:
            out.append(f"{lab} needs exactly one of has / lacks / after")
            continue
        for f in as_list(c["has"] if "has" in c else c["lacks"] if "lacks" in c else c["after"]) + (as_list(c.get("of", [])) if "after" in c else []):
            if f not in facts:
                out.append(f"{lab} uses '{f}', which nothing in the scenario produces")
    out.extend(check_socsim_data(q))
    return out


COMPTIA_GUIDES = ("Security+", "A+", "Network+", "Cloud+", "CySA+", "PenTest+", "SecurityX", "Project+", "Linux+", "Server+", "SecAI+")
ISC2_GUIDES = ("CC", "SSCP", "CGRC", "CCSP", "CISSP")   # v2.113: ISC2 moved to the new PBQ types too
CISCO_GUIDES = ("CCST IT Support", "CCST Networking", "CCST Cybersecurity", "CCNA", "CCNA Cybersecurity",
                "CCNP Enterprise", "CCNP Security", "CCNP Cybersecurity")   # v2.114: and Cisco
LPI_CLOUD_GUIDES = ("Linux Essentials", "Security Essentials", "LPIC-1", "LPIC-2", "Cloud Practitioner",
                    "Solutions Architect Associate", "Security Specialty", "Azure Fundamentals", "Azure Administrator",
                    "Cloud and AI Security Engineer")   # v2.117: LPI, AWS and Azure too
THM_GUIDES = ("SAL1 · Security Analyst L1", "PT1 · Junior Pentester", "SEC1 · Cyber Security 101", "SAL2 · Security Analyst L2")   # v2.118: single-screen tool PBQs
NEW_STYLE_GUIDES = COMPTIA_GUIDES + ISC2_GUIDES + CISCO_GUIDES + LPI_CLOUD_GUIDES + THM_GUIDES
GUIDE_PBQ_COUNT = {"LPIC-1": 4}   # LPIC-1 covers two exams (101 and 102): 2 PBQs each. Every other guide has 2
GUIDE_PBQ_KINDS = ("logsel", "rules", "term", "diagram")   # the new types a guide can show
GUIDE_SOLO_KINDS = ("socsim", "pentestlab")   # v2.118: and a single-screen (solo) SOC Simulator or Pentest Lab screen


def check_guide_pbqs():
    """v2.112: a guide's PBQ practice can use the new PBQ types (same engine as the exams). Those follow the exam rules
    (check_new_pbq, against the domains of the guide's own practice-exam bank). The CompTIA guides use only the new
    types, exactly 2 each (LPIC-1: 4), each of a different kind (v2.112 CompTIA, v2.113 ISC2, v2.114 Cisco,
    v2.117 LPI/AWS/Azure). v2.120: the old table/match types are gone from the app, so no guide or bank may use them.
    v2.118: the TryHackMe guides hold 2 single-screen ("solo") SOC Simulator / Pentest Lab PBQs, each on a different screen."""
    with open("index.html", encoding="utf-8") as f:
        guides = inline_guides(f.read()) or {}
    for name, idx in guides.items():
        try:
            with open(os.path.join("guides", idx["id"] + ".json"), encoding="utf-8") as f:
                g = json.load(f)
        except (OSError, ValueError, KeyError):
            continue   # check_guide_files reports these
        pbqs = g.get("pbqs") or []
        tag = f"guide {name}: PBQ practice"
        dsets = []   # one domain set per practice-exam bank (A+ has two cores, Security+ two versions)
        for path in (g.get("mock") or {}).values():
            try:
                with open(path, encoding="utf-8") as f:
                    dsets.append({d["n"]: d for d in json.load(f).get("domains", [])})
            except (OSError, ValueError, KeyError):
                pass
        ids = [q.get("id") for q in pbqs]
        if len(set(ids)) != len(ids):
            fail(f"{tag}: PBQ ids repeat")
        for q in pbqs:
            if q.get("kind") not in GUIDE_PBQ_KINDS and not (q.get("kind") in GUIDE_SOLO_KINDS and "solo" in q):
                if q.get("kind") in GUIDE_SOLO_KINDS:
                    fail(f"{tag} {q.get('id')}: a guide shows a SOC Simulator / Pentest Lab item only in single-screen mode ('solo')")
                else:   # v2.120: the app no longer shows the old table/match types
                    fail(f"{tag} {q.get('id')}: kind {q.get('kind')!r} can't be shown; use one of {', '.join(GUIDE_PBQ_KINDS)}")
                continue
            if q.get("t") != "pbq" or not all(isinstance(q.get(k), str) and q.get(k).strip() for k in ("id", "short", "dom", "title", "scenario")):
                fail(f"{tag}: {q.get('id')!r} needs t 'pbq' and id, short, dom, title, scenario")
            tries = [check_new_pbq(q, ds) for ds in dsets] or [["the guide has no practice-exam bank to check it against"]]
            if all(tries):   # it must pass against at least one of the guide's banks
                for msg in min(tries, key=len):
                    fail(f"{tag} {q.get('id')}: {msg}")
        if name in NEW_STYLE_GUIDES:
            kinds = [q.get("kind") for q in pbqs]
            n = GUIDE_PBQ_COUNT.get(name, 2)
            if name in THM_GUIDES:   # v2.118: 2 single-screen tool PBQs, each on a different tool screen
                screens = [f"{q.get('kind')}:{q.get('solo')}" for q in pbqs]
                if len(pbqs) != n or any(k not in GUIDE_SOLO_KINDS or "solo" not in q for k, q in zip(kinds, pbqs)) or len(set(screens)) != n:
                    fail(f"{tag}: this guide holds exactly {n} single-screen SOC Simulator / Pentest Lab PBQs, each on a different screen (have {screens})")
            elif len(pbqs) != n or any(k not in GUIDE_PBQ_KINDS for k in kinds) or len(set(kinds)) != n:
                fail(f"{tag}: this guide holds exactly {n} new-type PBQs, each of a different kind (have {kinds})")


def check_wallet_rules():
    """v2.122: My certs restates each guide's renewal facts as data (var WAL_RULES={...}). Every guide needs a rule,
    its years must match the guide's "Valid" fact, its CE number must appear in the guide's Keep-it renewal text, and
    every "renewed by" id must be a guide."""
    sys.path.insert(0, os.path.join("build"))
    import split_guides
    with open("index.html", encoding="utf-8") as f:
        html = f.read()
    guides = inline_guides(html) or {}
    a = html.find("var WAL_RULES=")
    if a < 0:
        fail("index.html has no var WAL_RULES={...} (My certs renewal rules)")
        return
    try:
        rules, _ = split_guides.parse(html, a + len("var WAL_RULES="))
    except Exception as e:  # noqa: BLE001
        fail(f"WAL_RULES isn't plain data: {e}")
        return
    ids, before = {g["id"] for g in guides.values()}, len(failures)
    for name, idx in guides.items():
        gid, R = idx["id"], rules.get(idx["id"])
        if not R:
            fail(f"My certs: guide {name} has no WAL_RULES entry")
            continue
        try:
            with open(os.path.join("guides", gid + ".json"), encoding="utf-8") as f:
                g = json.load(f)
        except (OSError, ValueError):
            continue
        valid = [x for x in g.get("facts", []) if x[0] == "Valid"]
        want = int(valid[0][1]) if valid and str(valid[0][1]).isdigit() else 0
        if R.get("y") != want:
            fail(f"My certs: {name} lasts {want or 'forever'} per the guide, but WAL_RULES says {R.get('y')}")
        keep = " ".join(k.get("text", "") + " " + k.get("after", "") for k in g.get("keep", []) if str(k.get("lab", "")).lower().startswith("renew"))
        if R.get("ce") and not re.search(r"\b%d\b" % R["ce"], keep):
            fail(f"My certs: {name} needs {R['ce']} {R.get('u')} per WAL_RULES, but the guide's renewal text doesn't say {R['ce']}")
        if not R.get("h"):
            fail(f"My certs: {name} has no renewal text (h)")
        for b in R.get("by", []):
            if b not in ids:
                fail(f"My certs: {name} says {b!r} renews it, but no guide has that id")
    for extra in sorted(set(rules) - ids):
        fail(f"My certs: WAL_RULES has {extra!r}, which isn't a guide")
    if len(failures) == before:
        ok(f"My certs: renewal rules for all {len(guides)} guides match their Keep-it facts")


def check_qbank(path, ver):
    """One practice-exam bank: structure, explanations, coverage, pool sizes, duplicates, answer-length tells."""
    tag = f"question bank {path}"
    try:
        with open(path, encoding="utf-8") as f:
            b = json.load(f)
    except Exception as e:
        fail(f"{tag}: can't be read ({e})")
        return
    if os.path.getsize(path) > 600 * 1024:
        fail(f"{tag}: over 600 KB")
    if b.get("app") != "MyNextCert" or b.get("kind") != "qbank" or b.get("v") != 1 or b.get("ver") != ver:
        fail(f"{tag}: header must be app MyNextCert, kind qbank, v 1, ver {ver!r}")
        return
    F, doms = b.get("format") or {}, b.get("domains") or []
    if not (0 < F.get("n", 0) <= 200 and 0 < F.get("min", 0) <= 400 and 0 <= F.get("pbq", -1) <= 10):
        fail(f"{tag}: format needs n, min and pbq in range")
        return
    if sum(d.get("w", 0) for d in doms) != 100:
        fail(f"{tag}: domain weights add up to {sum(d.get('w', 0) for d in doms)}, not 100")
    dset = {d["n"]: d for d in doms}
    ids, texts, before = set(), set(), len(failures)
    mc_long = mc_n = mc_top2 = 0
    per_dom, per_obj = {}, {}
    for q in b.get("q", []):
        qid = q.get("id", "?")
        if not re.fullmatch(r"[a-z0-9-]{3,40}", str(qid)) or qid in ids:
            fail(f"{tag}: bad or repeated id {qid!r}")
        ids.add(qid)
        if q.get("d") not in dset:
            fail(f"{tag}: {qid} has unknown domain {q.get('d')!r}")
            continue
        obj = str(q.get("obj", ""))
        m = re.fullmatch(r"(\d+)\.(\d+)", obj)
        if not m or m.group(1) != obj_prefix(q["d"]) or int(m.group(2)) > dset[q["d"]].get("obj", 99):
            fail(f"{tag}: {qid} objective {obj!r} doesn't fit domain {q['d']}")
        if q.get("t") == "pbq":   # v2.120: the old table/match types were retired; the app no longer shows them
            if q.get("kind") not in NEW_PBQ_KINDS:
                fail(f"{tag}: PBQ {qid} has kind {q.get('kind')!r}; use one of {', '.join(NEW_PBQ_KINDS)}")
                continue
            for pr in check_new_pbq(q, dset):
                fail(f"{tag}: PBQ {qid}: {pr}")
            continue
        o, a = q.get("o", []), q.get("a")
        if not q.get("q") or not (4 <= len(o) <= 6) or not all(isinstance(x, list) and len(x) == 2 and x[0].strip() and x[1].strip() for x in o):
            fail(f"{tag}: {qid} needs a question and 4-6 options, each with an explanation")
            continue
        if len({x[0].strip().lower() for x in o}) != len(o):
            fail(f"{tag}: {qid} repeats an option")
        right = a if q.get("t") == "ms" else [a]
        if not all(isinstance(x, int) and 0 <= x < len(o) for x in right) or len(set(right)) != len(right):
            fail(f"{tag}: {qid} answer index out of range")
            continue
        if q.get("t") == "ms" and (len(right) < 2 or len(o) < len(right) + 2):
            fail(f"{tag}: {qid} multi-select needs 2+ answers and at least 2 wrong options")
        marked = [i for i, x in enumerate(o) if x[1].startswith("Right.")]
        if sorted(marked) != sorted(right):
            fail(f"{tag}: {qid} explanations starting 'Right.' don't match the answer")
        key = re.sub(r"\W+", " ", q["q"].lower()).strip()
        if key in texts:
            fail(f"{tag}: {qid} duplicates another question")
        texts.add(key)
        per_dom[q["d"]] = per_dom.get(q["d"], 0) + 1
        per_obj[obj] = per_obj.get(obj, 0) + 1
        if q.get("t") != "ms":
            mc_n += 1
            others = max(len(x[0]) for i, x in enumerate(o) if i != a)
            if len(o[a][0]) > others:
                mc_long += 1
            # second-longest is a tell too: "never the longest, pick the next one" (v2.94)
            if sum(1 for i, x in enumerate(o) if i != a and len(x[0]) > len(o[a][0])) <= 1:
                mc_top2 += 1
    for d in doms:
        for k in range(1, d.get("obj", 0) + 1):
            if per_obj.get(f"{obj_prefix(d['n'])}.{k}", 0) < 2:
                fail(f"{tag}: objective {obj_prefix(d['n'])}.{k} has fewer than 2 questions")
    need = alloc(F["n"] - F["pbq"], doms)
    for dn, n in need.items():
        if per_dom.get(dn, 0) < n:
            fail(f"{tag}: domain {dn} has {per_dom.get(dn, 0)} questions but a full exam needs {n}")
    pbqs = sum(1 for q in b.get("q", []) if q.get("t") == "pbq")
    if pbqs < F["pbq"]:
        fail(f"{tag}: {pbqs} PBQs but a full exam needs {F['pbq']}")
    # the half-length exam (same sums as the page's mxBuild): half of the items, PBQs scaled down, same domain split
    half = F.get("half") or round(F["n"] / 2)
    half_pbq = min(max(1, round(F["pbq"] * half / F["n"])), half) if F["pbq"] else 0
    if not 0 < half < F["n"]:
        fail(f"{tag}: format.half must be between 1 and n ({F['n']})")
    if pbqs < half_pbq:
        fail(f"{tag}: {pbqs} PBQs but a half exam needs {half_pbq}")
    for dn, n in alloc(half - half_pbq, doms).items():
        if per_dom.get(dn, 0) < n:
            fail(f"{tag}: domain {dn} has {per_dom.get(dn, 0)} questions but a half exam needs {n}")
    if mc_n and mc_long / mc_n > 0.4:
        fail(f"{tag}: the right answer is the longest option in {mc_long}/{mc_n} questions (a giveaway); keep it under 40%")
    if mc_n and mc_top2 / mc_n > 0.85:
        fail(f"{tag}: the right answer is one of the two longest options in {mc_top2}/{mc_n} questions (a giveaway); keep it under 85%, aim for about 50%")
    elif mc_n and mc_top2 / mc_n > 0.65:
        print(f"warn  {tag}: the right answer is one of the two longest options in {round(100 * mc_top2 / mc_n)}% of questions; aim for about 50%")
    if len(failures) == before:
        ok(f"{tag}: {len(ids)} items, every objective covered, full exam fits, longest-answer tell {round(100 * mc_long / max(mc_n, 1))}%, top-two {round(100 * mc_top2 / max(mc_n, 1))}%")


def check_bank_domains(path, ver, gid):
    """A bank's domains must be the guide version's domains (same numbers and names): the results screen and the
    weak-spot tracker look domain names up in the guide by number, so a mismatch shows "Domain 1.0" or the wrong name."""
    tag = f"question bank {path}"
    try:
        with open(f"guides/{gid}.json", encoding="utf-8") as f:
            gdoms = (json.load(f).get("versions") or {}).get(ver, {}).get("domains") or []
        with open(path, encoding="utf-8") as f:
            bdoms = json.load(f).get("domains") or []
    except Exception as e:
        fail(f"{tag}: can't compare with guides/{gid}.json ({e})")
        return
    want = [(d.get("n"), d.get("name")) for d in gdoms]
    got = [(d.get("n"), d.get("name")) for d in bdoms]
    if want != got:
        fail(f"{tag}: domains {got} don't match guide {gid} version {ver} {want}")


def check_qbanks():
    # 9. Practice-exam question banks referenced by the guides (v2.48)
    with open("index.html", encoding="utf-8") as f:
        html = f.read()
    refs = {}
    for g in (inline_guides(html) or {}).values():
        for ver, path in (g.get("mock") or {}).items():
            if not re.fullmatch(r"qbank/[a-z0-9-]{3,40}\.json", path):
                fail(f"question bank path {path!r} must be qbank/<name>.json")
                continue
            refs[path] = (ver, g.get("id"))
    for path, (ver, gid) in sorted(refs.items()):
        if not os.path.isfile(path):
            fail(f"{path} is referenced by a guide but missing")
        else:
            check_qbank(path, ver)
            check_bank_domains(path, ver, gid)
    if os.path.isdir("qbank"):
        for f in sorted(os.listdir("qbank")):
            if f.endswith(".json") and "qbank/" + f not in refs:
                fail(f"qbank/{f} isn't used by any guide (remove it or add it to a guide's mock list)")
    if not refs:
        ok("no practice-exam banks yet")


def sw_version(text):
    m = re.search(r'var\s+VERSION\s*=\s*"(certpath-v\d+)"', text)
    return m.group(1) if m else None


def check_sw():
    with open("sw.js", encoding="utf-8") as f:
        sw = f.read()

    version = sw_version(sw)
    if not version:
        fail('sw.js VERSION should look like "certpath-v37"')
    else:
        ok(f"sw.js VERSION is {version}")

    # 4. Every file the service worker caches on install exists.
    #    One missing file makes the whole install fail, so the app would not work offline.
    m = re.search(r"var\s+SHELL\s*=\s*\[(.*?)\]", sw, re.S)
    if not m:
        fail("sw.js has no SHELL list")
        return version
    files = re.findall(r'"([^"]+)"', m.group(1))
    gone = [p for p in files if not os.path.isfile(p)]
    for p in gone:
        fail(f"sw.js SHELL lists a file that is not in the repo: {p}")
    if not gone:
        ok(f"all {len(files)} files in the sw.js SHELL list exist")
    return version


def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True)


def check_bump(version):
    # 5. If index.html changed, VERSION must change too, or installed phones keep the old copy
    base = os.environ.get("BASE_SHA", "").strip()
    if not base or base == ZERO_SHA:
        print("skip  version-bump check (no BASE_SHA to compare against)")
        return
    if git("cat-file", "-e", f"{base}^{{commit}}").returncode != 0:
        print(f"skip  version-bump check (commit {base[:7]} is not available)")
        return
    if git("diff", "--quiet", base, "HEAD", "--", "index.html").returncode == 0:
        ok("index.html unchanged, so no version bump is needed")
        return
    old = git("show", f"{base}:sw.js")
    old_version = sw_version(old.stdout) if old.returncode == 0 else None
    if old_version and old_version == version:
        fail(f"index.html changed but sw.js VERSION is still {version}; bump it so phones update")
    else:
        ok(f"index.html changed and sw.js VERSION was bumped ({old_version} -> {version})")


WHATS_NEW_MAX = 8   # tests/test_whats_new.py allows 1 to 8 entries


def check_whats_new():
    """The What's new list: at most WHATS_NEW_MAX entries, newest first, top entry = the visible version label.
    Runs here (seconds) so a forgotten trim fails before the 20-minute browser tests do (PR #82)."""
    with open("index.html", encoding="utf-8") as f:
        html = f.read()
    m = re.search(r"\bvar WHATS_NEW\s*=\s*\[(.*?)\n\];", html, re.S)
    if not m:
        fail("WHATS_NEW list not found in index.html")
        return
    rows = re.findall(r'\{v:"(\d+)\.(\d+)",d:"(\d{4}-\d\d-\d\d)"', m.group(1))
    long = [t for t in re.findall(r',t:"((?:[^"\\]|\\.)*)"', m.group(1)) if len(re.sub(r"\\u[0-9a-fA-F]{4}", "x", t)) >= 200]
    if long:
        fail(f"WHATS_NEW line is 200+ characters (tests/test_whats_new.py limit): {long[0][:60]}...")
        return
    if not 1 <= len(rows) <= WHATS_NEW_MAX:
        fail(f"WHATS_NEW has {len(rows)} entries; keep the newest {WHATS_NEW_MAX} (delete the oldest line)")
        return
    vers = [(int(a), int(b)) for a, b, _ in rows]
    dates = [d for _, _, d in rows]
    if vers != sorted(vers, reverse=True) or dates != sorted(dates, reverse=True):
        fail("WHATS_NEW is not newest first (versions and dates must go down)")
        return
    label = re.search(r"<span>v\.(\d+)\.(\d+)</span>", html)
    if label and (int(label.group(1)), int(label.group(2))) != vers[0]:
        fail(f"WHATS_NEW top entry is v{vers[0][0]}.{vers[0][1]} but the version label is v.{label.group(1)}.{label.group(2)}: add a line for this version")
        return
    ok(f"WHATS_NEW: {len(rows)} entries, newest first, top matches the version label")


def main():
    check_index()
    check_404()
    check_dod8140()
    check_guide_dates()
    check_guide_files()
    check_guide_pbqs()
    check_wallet_rules()
    check_share_preview()
    check_whats_new()
    check_qbanks()
    version = check_sw()
    check_bump(version)
    print()
    if failures:
        print(f"{len(failures)} check(s) failed")
        return 1
    print("All checks passed")
    return 0




# ---- the Pentest Lab ("pentestlab", vendor/pentestlab.js): same limits as the engine, plus the made-up-data and legal-lab rules ----
PL_FX = re.compile(r"[a-z0-9-]{1,12}(:[A-Za-z0-9._/ \\-]{1,40}){0,3}")
PL_BAD = re.compile(r"msfvenom|shellcode|\\x[0-9a-f]{2}\\x[0-9a-f]{2}|/bin/(ba)?sh -i|nc -e|bash -i|powershell -enc|<script", re.I)


def check_pentestlab(q, dset, why, text):
    out = []
    ints = lambda x, lo, hi: isinstance(x, int) and not isinstance(x, bool) and lo <= x <= hi  # noqa: E731
    solo = q.get("solo")   # v2.118 single-screen mode: one screen, 1-3 graded parts; no brief, loot, report or clock
    if solo is not None:
        if solo not in ("tm", "wb", "rq", "sb", "sp", "pt", "ad"):
            out.append("pentestlab 'solo' must be one of tm, wb, rq, sb, sp, pt, ad")
        for k in ("brief", "loot", "titles", "rems", "evid", "findings", "msf"):
            if k in q:
                out.append(f"a single-screen pentestlab (solo) can't have '{k}'")
        if len(q.get("checks") or []) > 3:
            out.append("a single-screen pentestlab has at most 3 checks")
    if solo is None and not ints(q.get("minutes"), 1, 45) or solo is not None and "minutes" in q and not ints(q["minutes"], 1, 45):
        out.append("pentestlab needs 'minutes' (the engagement countdown) from 1 to 45")
    b = q.get("brief") or {}
    if solo is not None:
        pass
    elif not text(b.get("client"), 80) or not text(b.get("note"), 400) or not text(b.get("oosWhy"), 500) or not 1 <= len(b.get("rules") or []) <= 8:
        out.append("pentestlab needs brief.client, brief.rules (1-8), brief.note and brief.oosWhy")
    if solo is None and not re.search(r"legal|lab|written permission|authori[sz]", str(b.get("note", "")), re.I):
        out.append("brief.note must say these skills are for legal labs / written permission only")
    if solo is not None and not re.search(r"legal|lab|written permission|authori[sz]", str(q.get("ticket", "")) + " " + str(q.get("scenario", "")), re.I):
        out.append("a single-screen pentestlab's ticket or scenario must say it is a legal lab / written permission")
    hosts = q.get("hosts") or []
    if not (1 if solo is not None else 2) <= len(hosts) <= 6:
        out.append("pentestlab needs 2-6 hosts")
    if not any(h.get("scope") == "in" for h in hosts) or (solo is None and not any(h.get("scope") == "out" for h in hosts)):
        out.append("pentestlab needs at least one in-scope and one out-of-scope host")
    for h in hosts:
        lab = f"host {h.get('ip')!r}"
        if h.get("os") not in ("linux", "windows") or not text(h.get("name"), 30) or len(h.get("ports") or []) > 30:
            out.append(f"{lab} needs os linux/windows, a name and up to 30 ports")
        if h.get("scope") == "out" and not text(h.get("why"), 400):
            out.append(f"{lab} is out of scope and needs a 'why'")
        if len(h.get("web") or []) > 12:
            out.append(f"{lab} has more than 12 pages")
    ips = [h.get("ip") for h in hosts]
    for ip in ips:
        if not re.fullmatch(r"10\.10\.\d{1,3}\.\d{1,3}|192\.0\.2\.\d{1,3}|198\.51\.100\.\d{1,3}|203\.0\.113\.\d{1,3}", str(ip)):
            out.append(f"pentestlab host {ip!r} must be a lab address: 10.10.x.x or 192.0.2.x / 198.51.100.x / 203.0.113.x")
    if len(set(ips)) != len(ips):
        out.append("pentestlab hosts need unique addresses")
    if (solo is None or "attacker" in q) and not re.fullmatch(r"10\.10\.\d{1,3}\.\d{1,3}", str((q.get("attacker") or {}).get("ip", ""))):
        out.append("pentestlab needs attacker.ip as a 10.10.x.x address")
    loot = q.get("loot") or []
    flags = [l for l in loot if l.get("k") == "flag"]
    if solo is None and not flags or len(loot) > 30:
        out.append("pentestlab needs 1-30 loot items, with at least one flag")
    for l in loot:
        if not PL_FX.fullmatch(str(l.get("fx", ""))) or l.get("k") not in ("flag", "cred", "hash", "note"):
            out.append(f"loot item {str(l.get('l'))[:30]!r} needs a fact (fx) and a kind")
        if l.get("k") == "flag":
            why(l, f"flag {str(l.get('l'))[:30]!r}")
            if not re.fullmatch(r"THM\{[A-Za-z0-9_ -]{4,40}\}", str(l.get("v", ""))):
                out.append(f"flag {str(l.get('l'))[:30]!r} must look like THM{{made_up_text}}")
    msf = q.get("msf")
    if msf is not None:
        if not 1 <= len(msf.get("mods") or []) <= 8:
            out.append("msf needs 1-8 modules")
        for m in msf.get("mods") or []:
            if m.get("host") not in ips or m.get("pay") not in (msf.get("payloads") or []) or not str(m.get("name", "")).startswith(("exploit/lab/", "auxiliary/lab/")):
                out.append(f"msf module {m.get('id')!r} needs a lab host, a listed payload and a made-up name under exploit/lab/ or auxiliary/lab/")
    ad = q.get("ad")
    if ad is not None:
        if not 1 <= len(ad.get("edges") or []) <= 12:
            out.append("ad needs 1-12 attack-path edges")
        if "next" in ad:
            why(ad["next"], "ad.next")
        if not re.search(r"\.(example|test|local|lab)$", str(ad.get("domain", ""))):
            out.append("ad.domain must end in .example, .test, .local or .lab")
    inip = {h.get("ip") for h in hosts if h.get("scope") == "in"}
    req = q.get("req")   # v2.110 lab tools
    if req is not None:
        rs = req.get("reqs") or []
        if not 1 <= len(rs) <= 8 or len({r.get("id") for r in rs}) != len(rs) or any(r.get("host") not in inip or r.get("m") not in ("GET", "POST", "PUT", "DELETE") for r in rs):
            out.append("req needs 1-8 requests (different ids) to in-scope hosts with GET/POST/PUT/DELETE")
        for r in rs:
            f = r.get("field") or {}
            if f.get("where") not in ("path", "query", "body", "header", "cookie") or not 2 <= len(f.get("opts") or []) <= 6 or not all(isinstance(o.get("code"), int) and isinstance(o.get("len"), int) and o.get("lines") for o in f.get("opts") or []):
                out.append(f"req {r.get('id')!r} needs a field with where and 2-6 options (code, len, lines)")
    sx = q.get("smbx")
    if sx is not None:
        ids2 = [x.get("id") for x in sx.get("ids") or []]
        if sx.get("host") not in inip or not 1 <= len(ids2) <= 4 or not 1 <= len(sx.get("shares") or []) <= 8 or any(k not in ids2 or v not in ("r", "rw", "-") for s2 in sx.get("shares") or [] for k, v in (s2.get("acc") or {}).items()):
            out.append("smbx needs an in-scope host, 1-4 identities and 1-8 shares whose access uses those identities (r/rw/-)")
    sp = q.get("spray")
    if sp is not None:
        why(sp, "spray")
        if sp.get("host") not in inip or not 2 <= int(sp.get("thr") or 0) <= 10 or not any(u.get("pw") in (sp.get("pws") or []) for u in sp.get("users") or []):
            out.append("spray needs an in-scope host, thr 2-10 and at least one account whose password is in pws")
    pth = q.get("path")
    if pth is not None:
        why(pth, "path")
        mv = pth.get("moves") or []
        if not 3 <= len(mv) <= 10 or not any(m.get("ok") == 1 for m in mv) or not any(m.get("ok") == 0 for m in mv):
            out.append("path needs 3-10 moves, some right (ok 1) and some wrong (ok 0)")
    titles, rems = q.get("titles") or [], q.get("rems") or []
    eids = [e.get("id") for e in q.get("evid") or []]
    if solo is not None:
        pass
    elif not 2 <= len(titles) <= 16 or not 2 <= len(rems) <= 16 or not 2 <= len(eids) <= 40 or len(set(eids)) != len(eids):
        out.append("pentestlab needs 2-16 titles, 2-16 remediations and 2-40 unique evidence lines")
    fs = q.get("findings") or []
    if solo is None and not 1 <= len(fs) <= 8:
        out.append("pentestlab needs 1-8 findings")
    tg = set()
    for h in hosts:
        tg.add(h.get("ip"))
        tg.update("http://%s%s" % (h.get("ip"), w.get("path")) for w in h.get("web") or [])
    for f in fs:
        lab = f"finding {str(f.get('title'))[:30]!r}"
        why(f, lab)
        if f.get("title") not in titles or f.get("rem") not in rems or f.get("sev") not in SS_SEV or f.get("host") not in tg or not f.get("ev") or any(e not in eids for e in f["ev"]):
            out.append(f"{lab} must use a listed title, remediation, severity, host/URL and evidence ids")
    for c in q.get("checks") or []:
        why(c, f"check {str(c.get('t'))[:30]!r}")
    for c in q.get("cmds") or []:   # v2.118: a lab command may wait for a fact the learner earns first
        if c.get("need") is not None and not PL_FX.fullmatch(str(c["need"])):
            out.append(f"command {str((c.get('run') or ['?'])[0])[:30]!r} has a bad 'need' fact name")
    for e in q.get("evid") or []:
        if e.get("fx") is not None and not PL_FX.fullmatch(str(e["fx"])):
            out.append(f"evidence {e.get('id')!r} has a bad fact name")
    blob = json.dumps(q, ensure_ascii=False)
    m = PL_BAD.search(blob)
    if m:
        out.append(f"pentestlab data must not contain exploit or payload code (found {m.group(0)!r}); canned text only")
    out.extend(x.replace("socsim", "pentestlab") for x in check_socsim_data(q))
    return out


if __name__ == "__main__":
    sys.exit(main())
