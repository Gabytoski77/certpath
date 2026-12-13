/* MyNextCert Code Lab engine v7 (our own code, not a third-party library).
   Loaded only when the Code Lab page opens. The service worker saves it the first time it is used.

   A lab is pre-written: nothing a learner picks or types is ever run as code. "Watch it run" replays the steps written
   in the language file (vendor/codelab-<language>.js): the line that ran lights up, the boxes show what the computer
   is holding (a list is a row of numbered boxes, a dictionary a column of key -> value; an arrow marks the item a loop
   is on), a test shows as True or False, a function that is running gets its own frame (its variables and what it
   returns), a file the code reads shows its lines with the one being read marked, and one caption says what just
   happened. "Your turn" has blanks to fill by picking a chip (or typing,
   where the device allows it); an answer is right when it matches one of the blank's accepted answers.
   v4 (Bash): a language can set its own keywords (kw), show stored values as plain text (plain), treat ' and " as
   different answers (strict) and name a test's result its own way (tf). A step can show a pipe (pipe: each command
   with the lines it hands on) and a file the code writes (put: file -> its lines now). The hub lists every language
   the page offers (api.langs) and remembers the one in use.
   v5 (Git): a lab can hold a Git repo (lab.repo: how it starts; a step's git: what changed, see gitApply). It shows
   as the files changed and staged, and the commits as a chain of dots with their branch labels, HEAD and origin/...;
   when the lab has a GitHub copy, GitHub's own commits show as a second chain.
   v6 (PowerShell): a language can set what counts as one word when the code is colored (word: Get-Content is one
   word) and show an object's property names without quotes (pk). A pipe can carry objects: a part with cols (the
   property names shown) and rows (each object's values) shows them as a small table instead of lines of text.
   v7 (SQL): a lab can hold a small database (lab.db: table name -> { c: column names, r: rows of text values }). It
   shows as its tables; a step can light up the rows a query keeps (hit: table -> row positions; cut: true marks them
   as rows about to be deleted), change tables (db: table -> its new rows, or null when it is dropped; changed cells
   turn green) and show what a query hands back (res: { c, r }) in a Result box, in place of the Screen. A language
   can set what starts a comment (cm: SQL uses --). Your turn can show a result table (turn.res) instead of out.

   The page builds every screen with createElement / textContent only (no innerHTML), so text from the language file
   can never turn into markup. */
(function () {
  "use strict";
  var LANGS = window.CODELAB_LANGS = window.CODELAB_LANGS || {};
  var SVGNS = "http://www.w3.org/2000/svg";
  var IC = {
    back: "M19 12H5M11 6l-6 6 6 6", fwd: "M5 12h14M13 6l6 6-6 6", play: "M8 5.5v13l10-6.5z", pause: "M8 5v14M16 5v14",
    check: "M5 12.5l4.5 4.5L19 7.5", bulb: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z",
    chev: "M9 6l6 6-6 6", redo: "M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5"
  };
  var KW = /^(?:for|in|if|elif|else|while|def|return|import|from|not|and|or|True|False|None|print|len|range|input|int|str|float|break|continue|is|with|as|open)$/;
  /* the language in use: its keywords, how values show, whether ' and " are the same answer, its words for a test's result */
  var KWX = KW, PLAIN = false, TF = ["True", "False"], WORD = "[A-Za-z_]\\w*", PK = false, CM = "#.*$";
  function useLang(L) {
    CM = L && L.cm ? L.cm : "#.*$";
    KWX = L && L.kw ? new RegExp("^(?:" + L.kw + ")$") : KW;
    WORD = L && L.word ? L.word : "[A-Za-z_]\\w*";
    PK = !!(L && L.pk);
    PLAIN = !!(L && L.plain);
    TF = L && Array.isArray(L.tf) && L.tf.length === 2 ? L.tf : ["True", "False"];
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(cls, text) { var b = el("button", cls, text); b.type = "button"; return b; }
  function icon(name) {
    var s = document.createElementNS(SVGNS, "svg"), p = document.createElementNS(SVGNS, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "lb-ic");
    p.setAttribute("d", IC[name]); s.appendChild(p);
    return s;
  }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }

  /* how a stored value is shown: text in quotes, numbers plain, True / False / None as Python writes them */
  /* a stored thing that is not a plain value (a function, an open file): shown as a dashed box with a short label */
  function Thing(t) { this.t = t; }
  function show(v) {
    if (PLAIN && typeof v === "string") return v === "" ? '""' : v;   /* a shell keeps every value as text: no quotes */
    if (typeof v === "string") return '"' + v.replace(/\n/g, "\\n") + '"';
    if (v instanceof Thing) return v.t;
    if (v === true) return "True";
    if (v === false) return "False";
    if (v === null) return "None";
    if (Array.isArray(v)) return "[" + v.map(show).join(", ") + "]";
    if (typeof v === "object") return "{" + Object.keys(v).map(function (k) { return show(k) + ": " + show(v[k]); }).join(", ") + "}";
    return String(v);
  }
  function many(v) { return !!v && typeof v === "object" && !(v instanceof Thing); }
  /* a list as a row of boxes over their positions, a dictionary as key -> value rows.
     old: what it held before this step (changed boxes turn green); at: the position or key the code is on */
  function group(val, old, at) {
    var list = Array.isArray(val), keys = list ? val.map(function (x, i) { return i; }) : Object.keys(val), g = el("div", "lb-cells" + (list ? "" : " d"));
    if (!keys.length) g.appendChild(el("span", "lb-vbox", list ? "[ ]" : "{ }"));
    keys.forEach(function (k) {
      var fresh = !many(old) || Array.isArray(old) !== list || !(k in old) || show(old[k]) !== show(val[k]);
      var box = el("span", "lb-vbox" + (fresh ? " new" : ""), show(val[k])), ix = el("span", "lb-ix", list ? String(k) : PK ? k : show(k));
      g.appendChild(add(el("span", "lb-cell" + (k === at ? " at" : "")), list ? box : ix, list ? ix : box));
    });
    return g;
  }
  /* one variable: its name over its box (or boxes) */
  function varBox(name, value, isNew, was, at) {
    var thing = value instanceof Thing;
    var box = many(value) ? group(value, isNew ? was : value, at) : el("span", "lb-vbox" + (thing ? " thing" : "") + (isNew ? " new" : ""), show(value));
    var w = add(el("div", "lb-var" + (many(value) ? " wide" : "")), el("span", "lb-vn", name), box);
    if (isNew && was !== undefined && !thing && !many(value) && !many(was) && !(was instanceof Thing)) w.appendChild(el("span", "lb-was", "was " + show(was)));
    return w;
  }
  /* quotes: 'x' and "x" are the same answer (unless the language is strict: in Bash they mean different things);
     spaces around an answer don't matter */
  function norm(a, strict) { var t = String(a == null ? "" : a).trim(); return strict ? t : t.replace(/'/g, '"'); }

  /* ---------- v5: a Git repo ----------
     A repo is { c: commits in the order they were made, each [id, message, parent, second parent of a merge],
     b: branch -> commit id, o: the origin/ labels on this computer (branch -> id), h: the branch HEAD is on,
     sg: files staged, ch: files changed but not staged, nw: new files Git doesn't track yet, cf: files with a merge
     conflict, gh: GitHub's copy { c, b } or null, x: true while this computer has no copy yet (only GitHub has one) }.
     lab.repo is how a lab starts; a step's git changes only what it names: c adds commits, b and o set labels
     (null removes one), h / sg / ch / nw / cf / gh replace what was there. No lab.repo and no git yet = no repo. */
  function copy(o) { var r = {}; Object.keys(o || {}).forEach(function (k) { r[k] = o[k]; }); return r; }
  function gitApply(R, g) {
    var r = R ? { c: R.c.slice(), b: copy(R.b), o: copy(R.o), h: R.h, sg: R.sg, ch: R.ch, nw: R.nw, cf: R.cf, gh: R.gh, x: R.x }
      : { c: [], b: {}, o: {}, h: "main", sg: [], ch: [], nw: [], cf: [], gh: null, x: false };
    var f = { c: {}, l: {}, a: {}, gh: {} }, have = {};
    r.c.forEach(function (c) { have[c[0]] = 1; });
    (g.c || []).forEach(function (c) { if (!have[c[0]]) { r.c.push(c); have[c[0]] = 1; f.c[c[0]] = 1; } });
    ["b", "o"].forEach(function (k) {
      Object.keys(g[k] || {}).forEach(function (n) {
        if (g[k][n] == null) delete r[k][n];
        else if (r[k][n] !== g[k][n]) { r[k][n] = g[k][n]; f.l[(k === "o" ? "origin/" : "") + n] = 1; }
      });
    });
    if (g.h && g.h !== r.h) { r.h = g.h; f.l[g.h] = 1; }
    if ("x" in g) r.x = !!g.x;
    ["sg", "ch", "nw", "cf"].forEach(function (k) { if (g[k]) { if (g[k].join("\n") !== r[k].join("\n")) f.a[k] = 1; r[k] = g[k].slice(); } });
    if ("gh" in g) {
      var old = {};
      ((R && R.gh && R.gh.c) || []).forEach(function (c) { old[c[0]] = 1; });
      if (g.gh) g.gh.c.forEach(function (c) { if (R && !old[c[0]]) f.gh[c[0]] = 1; });
      r.gh = g.gh;
    }
    return { r: r, f: f };
  }
  /* the commits a set of labels can reach (what git log --all shows) */
  function reach(cs, from) {
    var by = {}, seen = {}, todo = from.slice(), id;
    cs.forEach(function (c) { by[c[0]] = c; });
    while (todo.length) { id = todo.pop(); if (!id || seen[id] || !by[id]) continue; seen[id] = 1; todo.push.apply(todo, by[id].slice(2)); }
    return { by: by, seen: seen };
  }
  /* the chain of dots, newest on top. Commits on the main branch's own line sit on the left; the rest of a branch
     sits one step to the right, joined back where it split off (or where it was merged in).
     tags: [{ id, t: the label, k: "h" (HEAD's branch) | "b" | "o", n: just moved }]; fresh: id -> 1 for new commits.
     A row's labels may wrap onto more lines on a small phone, so the dots and lines are drawn by draw(), once the
     rows are on the page (and again when their width changes): each dot sits beside its commit ID. */
  var GLX = [14, 38];
  function gitGraph(cs, tags, trunk, fresh) {
    var rc = reach(cs, tags.map(function (t) { return t.id; })), rows = cs.filter(function (c) { return rc.seen[c[0]]; }).reverse();
    if (!rows.length) return null;
    var lane = {}, x = trunk, ids = {};
    while (x && rc.by[x] && lane[x] == null) { lane[x] = 0; x = rc.by[x][2]; }
    rows.forEach(function (c) { if (lane[c[0]] == null) lane[c[0]] = 1; });
    var w = rows.some(function (c) { return lane[c[0]]; }) ? 52 : 28;
    var svg = document.createElementNS(SVGNS, "svg"), ol = el("ol", "lb-gl"), wrap = add(el("div", "lb-graph"), svg, ol);
    svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", "lb-gsvg"); svg.setAttribute("width", String(w));
    rows.forEach(function (c) {
      var top = add(el("span", "lb-g1"), ids[c[0]] = el("span", "lb-gid", c[0]));
      tags.forEach(function (t) { if (t.id === c[0]) top.appendChild(el("span", "lb-gt " + t.k + (t.n ? " new" : ""), t.k === "h" ? "HEAD \u2192 " + t.t : t.t)); });
      ol.appendChild(add(el("li", fresh[c[0]] ? "new" : null), top, el("span", "lb-gm", c[1])));
    });
    function shape(tag, cls, at) { var e = document.createElementNS(SVGNS, tag); e.setAttribute("class", cls); Object.keys(at).forEach(function (k) { e.setAttribute(k, String(at[k])); }); svg.appendChild(e); }
    wrap.draw = function () {
      var y = {}, h = ol.offsetHeight;
      if (!h) return;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      rows.forEach(function (c) { var g = ids[c[0]]; y[c[0]] = Math.round(g.offsetTop + g.offsetHeight / 2); });
      svg.setAttribute("viewBox", "0 0 " + w + " " + h); svg.setAttribute("height", String(h));
      rows.forEach(function (c) {
        c.slice(2).forEach(function (p) {
          if (y[p] == null) return;
          var x1 = GLX[lane[c[0]]], y1 = y[c[0]], x2 = GLX[lane[p]], y2 = y[p], d;
          if (x1 === x2) d = "M" + x1 + " " + y1 + "V" + y2;
          else if (x1 > x2) d = "M" + x1 + " " + y1 + "V" + (y2 - 22) + "C" + x1 + " " + (y2 - 8) + " " + x2 + " " + (y2 - 14) + " " + x2 + " " + y2;   /* back to where the branch split off */
          else d = "M" + x1 + " " + y1 + "C" + x1 + " " + (y1 + 14) + " " + x2 + " " + (y1 + 8) + " " + x2 + " " + (y1 + 22) + "V" + y2;   /* a merge, to the branch it brought in */
          shape("path", "lb-ge" + (lane[c[0]] || lane[p] ? " b" : ""), { d: d });
        });
      });
      rows.forEach(function (c) { shape("circle", "lb-gd" + (lane[c[0]] ? " b" : "") + (fresh[c[0]] ? " new" : ""), { cx: GLX[lane[c[0]]], cy: y[c[0]], r: 6.5 }); });
    };
    return wrap;
  }
  /* the repo panel: changed and staged files, then the commits (and GitHub's, when the lab has a copy there) */
  function repoView(R, f, opt) {
    var box = el("div", "lb-repo");
    if (!R) return add(box, el("p", "lb-plab", "Repo"), el("p", "lb-none", "No repo in this folder yet."));
    f = f || { c: {}, l: {}, a: {}, gh: {} };
    if (opt.areas) {
      var ar = el("div", "lb-areas");
      [["Changed", "not staged", ["ch", "nw", "cf"]], ["Staged", "goes in the next commit", ["sg"]]].forEach(function (a) {
        var b = el("div", "lb-ab" + (a[2].some(function (k) { return f.a[k]; }) ? " new" : "")), list = el("ul", "lb-af");
        a[2].forEach(function (k) { R[k].forEach(function (n) { list.appendChild(add(el("li"), el("span", null, n), k === "nw" ? el("span", "lb-gt o", "new") : k === "cf" ? el("span", "lb-gt x", "conflict") : null)); }); });
        if (!list.firstChild) list.appendChild(el("li", "lb-fx", "Nothing"));
        ar.appendChild(add(b, add(el("p", "lb-at"), el("b", null, a[0]), document.createTextNode(" · " + a[1])), list));
      });
      add(box, el("p", "lb-plab", "Files"), ar);
    }
    var tags = [];
    if (R.x) add(box, el("p", "lb-plab", "This computer"), el("p", "lb-none", "No copy of the repo here yet."));
    else Object.keys(R.b).forEach(function (n) { tags.push({ id: R.b[n], t: n, k: n === R.h ? "h" : "b", n: !!f.l[n] }); });
    Object.keys(R.o).forEach(function (n) { tags.push({ id: R.o[n], t: "origin/" + n, k: "o", n: !!f.l["origin/" + n] }); });
    tags.sort(function (a, b) { return (a.k === "h" ? 0 : a.k === "b" ? 1 : 2) - (b.k === "h" ? 0 : b.k === "b" ? 1 : 2); });
    var g = R.x ? null : gitGraph(R.c, tags, R.b.main || R.b[R.h], f.c);
    if (!R.x) add(box, el("p", "lb-plab", opt.gh ? "Commits on this computer" : "Commits"), g || add(el("p", "lb-none"), document.createTextNode("No commits yet. "), el("span", "lb-gt h", "HEAD \u2192 " + R.h)));
    if (opt.gh) {
      var gt = [], G = R.gh;
      if (G) Object.keys(G.b).forEach(function (n) { gt.push({ id: G.b[n], t: n, k: "b", n: false }); });
      var gg = G ? gitGraph(G.c, gt, G.b.main, f.gh) : null;
      add(box, el("p", "lb-plab lb-gh", "Commits on GitHub"), gg || el("p", "lb-none", G ? "No commits on GitHub yet." : "Not on GitHub yet."));
    }
    return box;
  }

  /* one line of code as colored pieces. part: a function that draws blank number k (Your turn) */
  function paint(line, text, part) {
    var bits = String(text).split(/§(\d+)§/), i;
    for (i = 0; i < bits.length; i++) {
      if (i % 2) { line.appendChild(part(+bits[i])); continue; }
      var re = new RegExp("(\"[^\"]*\"|'[^']*')|(" + CM + ")|(\\b\\d+(?:\\.\\d+)?\\b)|(" + WORD + ")", "g"), s = bits[i], last = 0, m;
      while ((m = re.exec(s))) {
        if (m.index > last) line.appendChild(document.createTextNode(s.slice(last, m.index)));
        var c = m[1] ? "s" : m[2] ? "c" : m[3] ? "n" : KWX.test(m[4]) ? "k" : "";
        if (c) line.appendChild(el("span", c, m[0])); else line.appendChild(document.createTextNode(m[0]));
        last = m.index + m[0].length;
      }
      if (last < s.length) line.appendChild(document.createTextNode(s.slice(last)));
    }
  }

  /* v7: a table of text values: 1 to 4 column names (c) and at most 6 rows (r), one value per column. Laid out with
     2 spaces between columns it must fit 30 characters, so it fits next to the strip on a 320 px phone. */
  function gridOk(g) {
    if (!g || !Array.isArray(g.c) || !g.c.length || g.c.length > 4 || !Array.isArray(g.r) || g.r.length > 6) return false;
    if (g.c.some(function (t) { return typeof t !== "string" || !t; }) || g.r.some(function (x) { return !Array.isArray(x) || x.length !== g.c.length || x.some(function (t) { return typeof t !== "string"; }); })) return false;
    return g.c.reduce(function (n, t, k) { return n + Math.max.apply(null, [t.length].concat(g.r.map(function (x) { return x[k].length; }))); }, 0) + 2 * (g.c.length - 1) <= 30;
  }
  /* which cells a change made: a table that is new, rows added at the end (INSERT), or cells that changed in place
     (UPDATE). Fewer rows than before (DELETE) marks nothing: the step before showed which rows go. */
  function gridNew(old, now) {
    if (!old) return { all: true };
    var m = {};
    if (now.r.length < old.r.length) return m;
    now.r.forEach(function (row, i) {
      row.forEach(function (v, k) { if (i >= old.r.length || old.r[i][k] !== v || old.c[k] !== now.c[k]) { m[i] = m[i] || {}; m[i][k] = 1; } });
    });
    return m;
  }
  /* what the computer holds after the first n steps of a lab */
  function stateAt(lab, n) {
    var vars = [], seen = {}, out = [], fresh = {}, freshOut = -1, lines = [], st = null, i, files = {}, names = [], put = {};
    var R = lab.repo ? gitApply(null, lab.repo).r : null, gf = null, ga;
    var tabs = {}, tnames = [], tnew = {};
    Object.keys(lab.db || {}).forEach(function (t) { tnames.push(t); tabs[t] = lab.db[t]; });
    Object.keys(lab.files || {}).forEach(function (f) { names.push(f); files[f] = lab.files[f]; });
    for (i = 0; i < n; i++) {
      st = lab.steps[i]; fresh = {}; freshOut = -1; put = {}; gf = null; tnew = {};
      if (st.git) { ga = gitApply(R, st.git); R = ga.r; gf = ga.f; }
      if (st.db) Object.keys(st.db).forEach(function (t) {
        if (st.db[t] == null) { delete tabs[t]; tnames = tnames.filter(function (x) { return x !== t; }); return; }
        if (!(t in tabs)) tnames.push(t);
        tnew[t] = gridNew(tabs[t], st.db[t]); tabs[t] = st.db[t];
      });
      if (st.put) Object.keys(st.put).forEach(function (f) { if (!(f in files)) names.push(f); files[f] = st.put[f]; put[f] = 1; });
      [st.set, st.obj].forEach(function (src, isObj) {
        if (src) Object.keys(src).forEach(function (k) {
          if (!seen[k]) { seen[k] = { name: k }; vars.push(seen[k]); }
          seen[k].was = seen[k].has ? seen[k].value : undefined; seen[k].has = true; seen[k].value = isObj ? new Thing(src[k]) : src[k]; fresh[k] = 1;
        });
      });
      if (st.out != null) { var said = [].concat(st.out); said.forEach(function (o) { out.push(String(o)); }); freshOut = said.length ? out.length - 1 : -1; }   /* v5: out: [] = the line printed nothing */
    }
    if (st) lines = [].concat(st.ln);
    return { vars: vars, out: out, fresh: fresh, freshOut: freshOut, lines: lines, step: st, prev: n > 1 ? lab.steps[n - 2] : null, repo: R, gitNew: gf,
      files: names.map(function (f) { return { name: f, lines: files[f], put: !!put[f] }; }),
      tables: tnames.map(function (t) { return { name: t, g: tabs[t], nw: tnew[t] || {} }; }) };
  }

  /* v5: a repo's commits and labels must make sense at every step (every label and parent points at a commit) */
  function gitCheck(lab, no) {
    var R = null, k = 0;
    function okC(c) { return Array.isArray(c) && c.length >= 2 && c.length <= 4 && /^[0-9a-f]{7}$/.test(c[0]) && typeof c[1] === "string" && c[1].length && c[1].length <= 40; }
    function test(r, where) {
      var ids = {};
      if (!r.c.every(okC)) return no(where + ": a commit is [7-character id, message (40), parent(s)]");
      r.c.forEach(function (c) { ids[c[0]] = 1; });
      r.c.forEach(function (c) { c.slice(2).forEach(function (p) { if (p && !ids[p]) no(where + ": commit " + c[0] + " has a parent that isn't there"); }); });
      ["b", "o"].forEach(function (x) { Object.keys(r[x]).forEach(function (n) { if (!ids[r[x][n]]) no(where + ": label " + n + " points at a commit that isn't there"); }); });
      ["sg", "ch", "nw", "cf"].forEach(function (x) { if (!Array.isArray(r[x])) no(where + ": " + x + " must be a list of files"); });
      if (r.gh) {
        var gid = {};
        if (!Array.isArray(r.gh.c) || !r.gh.c.every(okC) || !r.gh.b) return no(where + ": gh needs c and b");
        r.gh.c.forEach(function (c) { gid[c[0]] = 1; });
        Object.keys(r.gh.b).forEach(function (n) { if (!gid[r.gh.b[n]]) no(where + ": GitHub's " + n + " points at a commit that isn't there"); });
      }
    }
    if (lab.repo) { R = gitApply(null, lab.repo).r; test(R, "repo"); }
    (lab.steps || []).forEach(function (s) { k++; if (s.git) { R = gitApply(R, s.git).r; test(R, "step " + k); } });
  }

  /* v6: a pipe part that carries objects: 1 to 4 property names (cols) and at most 6 objects (rows), one text value
     per name; laid out as a table with 2 spaces between columns, it must fit 30 characters (a phone, no wrapping) */
  function objRows(p) {
    var c = p.cols, r = p.rows;
    if (!Array.isArray(c) || !c.length || c.length > 4 || !Array.isArray(r) || r.length > 6 || p.out != null) return false;
    if (c.some(function (t) { return typeof t !== "string" || !t; }) || r.some(function (x) { return !Array.isArray(x) || x.length !== c.length || x.some(function (t) { return typeof t !== "string"; }); })) return false;
    var wide = c.reduce(function (n, t, k) { return n + Math.max.apply(null, [t.length].concat(r.map(function (x) { return x[k].length; }))); }, 0) + 2 * (c.length - 1);
    return wide <= 30;
  }

  /* problems in a language file (used by the tests; an empty list means it is fine) */
  function check(L) {
    var bad = [], ids = {}, strict = !!L && !!L.strict;
    function shortLines(a, n, w) { return Array.isArray(a) && a.length <= n && a.every(function (t) { return typeof t === "string" && t.length <= w; }); }
    function no(where, msg) { bad.push(where + ": " + msg); }
    if (!L || !L.id || !L.name || !Array.isArray(L.units) || !L.units.length) return ["the language needs id, name and units"];
    L.units.forEach(function (U) {
      if (!U.id || !U.name || !Array.isArray(U.labs) || !U.labs.length) { no(U.id || "unit", "needs id, name and labs"); return; }
      U.labs.forEach(function (lab) {
        var w = lab.id || "lab", T = lab.turn;
        if (!lab.id || ids[lab.id]) no(w, "missing or repeated id"); ids[lab.id] = 1;
        if (!lab.title || !lab.file || !lab.topic) no(w, "needs title, file and topic");
        if (!Array.isArray(lab.code) || !lab.code.length || lab.code.length > 10) no(w, "needs 1 to 10 lines of code");
        else if (lab.code.some(function (c) { return typeof c !== "string" || c.length > 46 || /§/.test(c); })) no(w, "a code line is too long (46) or has a blank");
        var files = lab.files || {};
        Object.keys(files).forEach(function (f) {
          if (!Array.isArray(files[f]) || !files[f].length || files[f].length > 6 || files[f].some(function (t) { return typeof t !== "string" || t.length > 30; })) no(w, "file " + f + " needs 1 to 6 lines of at most 30 characters");
        });
        if (!Array.isArray(lab.steps) || !lab.steps.length) no(w, "needs steps");
        else lab.steps.forEach(function (s, k) {
          var lns = [].concat(s.ln);
          if (!lns.length || lns.some(function (n) { return !(n >= 1 && n <= lab.code.length); })) no(w, "step " + (k + 1) + " points at a line that isn't there");
          if (!s.cap || !s.why || s.cap.length > 90 || s.why.length > 150) no(w, "step " + (k + 1) + " needs cap (90) and why (150)");
          if (!s.set && s.out == null && s.is == null && !s.obj && !s.fn && !s.put && !s.pipe && !s.git && !s.db && !s.res && !s.hit) no(w, "step " + (k + 1) + " stores nothing, prints nothing and tests nothing");
          if (s.res && !gridOk(s.res)) no(w, "step " + (k + 1) + ": res needs c and r (at most 4 columns, 6 rows, 30 wide)");
          if (s.put) Object.keys(s.put).forEach(function (f) { if (!shortLines(s.put[f], 6, 30)) no(w, "step " + (k + 1) + ": file " + f + " can hold at most 6 lines of at most 30 characters"); });
          if (s.pipe && (!Array.isArray(s.pipe) || s.pipe.length < 2 || s.pipe.length > 5 || s.pipe.some(function (p) { return !p || typeof p.cmd !== "string" || !p.cmd || p.cmd.length > 33 || (p.cols ? !objRows(p) : !shortLines(p.out, 6, 30)); })))
            no(w, "step " + (k + 1) + ": a pipe is 2 to 5 commands (cmd, at most 33 characters) each with out (at most 6 lines of 30) or cols and rows (at most 6 objects, a table at most 30 wide)");
          if ((s.loc || "ret" in s) && !s.fn) no(w, "step " + (k + 1) + ": loc and ret need fn (the call they belong to)");
          if (s.read) Object.keys(s.read).forEach(function (f) { if (!files[f] || !(s.read[f] >= 1 && s.read[f] <= files[f].length)) no(w, "step " + (k + 1) + " reads a line that isn't in " + f); });
          if ((s.is != null) !== (s.ask != null) || (s.is != null && typeof s.is !== "boolean")) no(w, "step " + (k + 1) + ": a test needs ask (the test with its values) and is (true or false)");
        });
        if (lab.repo || (Array.isArray(lab.steps) && lab.steps.some(function (s) { return s.git; }))) gitCheck(lab, no.bind(null, w));
        /* v7: every table fits a phone at every step, and lit rows are rows that table has right then */
        if (lab.db || (Array.isArray(lab.steps) && lab.steps.some(function (s) { return s.db || s.hit; }))) {
          var tb = {};
          Object.keys(lab.db || {}).forEach(function (t) { if (!gridOk(lab.db[t])) no(w, "table " + t + " needs c and r (at most 4 columns, 6 rows, 30 wide)"); tb[t] = lab.db[t]; });
          (lab.steps || []).forEach(function (s, k) {
            Object.keys(s.db || {}).forEach(function (t) { if (s.db[t] == null) delete tb[t]; else if (!gridOk(s.db[t])) no(w, "step " + (k + 1) + ": table " + t + " needs c and r (at most 4 columns, 6 rows, 30 wide)"); else tb[t] = s.db[t]; });
            Object.keys(s.hit || {}).forEach(function (t) {
              if (!tb[t] || !Array.isArray(s.hit[t]) || s.hit[t].some(function (x) { return !(x >= 0 && x < tb[t].r.length && x === Math.floor(x)); })) no(w, "step " + (k + 1) + " lights a row " + t + " doesn't have");
            });
          });
        }
        if (!T || !T.task || !Array.isArray(T.code) || !Array.isArray(T.chips) || !Array.isArray(T.blanks)) { no(w, "needs a Your turn part"); return; }
        var found = T.code.join("\n").match(/§\d+§/g) || [];
        if (found.length !== T.blanks.length || found.some(function (f, k) { return f !== "§" + k + "§"; })) no(w, "the blanks in the code must be §0§, §1§... in order, one per entry in blanks");
        T.blanks.forEach(function (b, k) {
          if (!Array.isArray(b.ok) || !b.ok.length) { no(w, "blank " + k + " has no right answer"); return; }
          var oks = b.ok.map(function (a) { return norm(a, strict); });
          if (!T.chips.some(function (c) { return oks.indexOf(norm(c, strict)) >= 0; })) no(w, "blank " + k + " can't be solved by picking a chip");
          T.chips.forEach(function (c) { if (oks.indexOf(norm(c, strict)) < 0 && !(b.no && b.no[c])) no(w, "blank " + k + ": chip " + c + " has no reason why it is wrong"); });
        });
        if (T.chips.length < 2 || T.chips.length > 6) no(w, "needs 2 to 6 chips");
        if (T.res != null && !gridOk(T.res)) no(w, "Your turn: res needs c and r (at most 4 columns, 6 rows, 30 wide)");
        if (((!Array.isArray(T.out) || !T.out.length) && !T.res) || !T.done) no(w, "needs out (or res) and done");
        if (!Array.isArray(T.hints) || T.hints.length !== 3) no(w, "needs exactly 3 hints");
      });
    });
    return bad;
  }

  /* v7: a table of the database or a result: column names on top, one row per record.
     opt: { hit: row positions a query keeps, cut: they are about to be deleted, nw: the cells this step changed } */
  function gridView(g, opt, cls) {
    opt = opt || {};
    var t = el("table", "lb-sl lb-st lb-db" + (cls ? " " + cls : "") + (opt.nw && opt.nw.all ? " new" : "")), hr = el("tr"), tb = el("tbody"), lit = {};
    (opt.hit || []).forEach(function (i) { lit[i] = 1; });
    g.c.forEach(function (c) { var th = el("th", null, c); th.scope = "col"; hr.appendChild(th); });
    g.r.forEach(function (row, i) {
      var tr = el("tr", lit[i] ? (opt.cut ? "cut" : "hit") : null), m = opt.nw && !opt.nw.all ? opt.nw[i] : null;
      row.forEach(function (v, k) {
        var td = el("td", m && m[k] ? "new" : null, v);
        if (!k && lit[i]) td.appendChild(el("span", "vh", opt.cut ? " (to delete)" : " (kept)"));
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    if (!g.r.length) { var td = el("td", "lb-fx", "no rows"); td.colSpan = g.c.length; tb.appendChild(add(el("tr"), td)); }
    return add(t, add(el("thead"), hr), tb);
  }
  function rows(n) { return n + (n === 1 ? " row" : " rows"); }

  /* api: { load(), save(obj), lite(), reduced, langs() -> [{id, name, tag, blurb}], lang(id) -> Promise<bool>, top() } */
  function mount(host, api) {
    var P = api.load(), LIST = (api.langs && api.langs()) || [{ id: "python", name: "Python", tag: "Py", blurb: "" }];
    if (!P || typeof P !== "object" || Array.isArray(P)) P = {};   /* saved progress from a bad or hand-made backup: start fresh */
    var first = LIST.some(function (x) { return x.id === P.cur; }) ? P.cur : LIST[0].id;
    var S = { view: "hub", lang: first, u: 0, l: 0, mode: "watch", step: 0, err: "" }, timer = 0, gro = null;
    function obj(x) { return !!x && typeof x === "object" && !Array.isArray(x); }
    function prog() {
      var p = P[S.lang];
      if (!obj(p)) p = P[S.lang] = {};
      if (!obj(p.done)) p.done = {};
      return p;
    }
    function save() { api.save(P); }
    function still() { return api.reduced || api.lite(); }
    function stop() { if (timer) { clearInterval(timer); timer = 0; } }
    function L() { return LANGS[S.lang]; }
    function lab() { return L().units[S.u].labs[S.l]; }
    function clear() { stop(); if (gro) { gro.disconnect(); gro = null; } while (host.firstChild) host.removeChild(host.firstChild); }
    function focusOn(e) { if (e) try { e.focus({ preventScroll: true }); } catch (err) { /* older browsers */ } }

    function openLab(u, l, keep) {
      S.view = "lab"; S.u = u; S.l = l; S.mode = "watch"; S.step = 0; S.turn = null;
      prog().at = lab().id; save(); draw();
      if (!keep) api.top();
      focusOn(host.querySelector(".lb-back"));
    }
    function nextOpen() {   /* the first lab not done yet (or the very first one) */
      var p = prog(), U = L().units, i, j;
      for (i = 0; i < U.length; i++) for (j = 0; j < U[i].labs.length; j++) if (!p.done[U[i].labs[j].id]) return [i, j];
      return null;
    }
    function count(U) { var p = prog(); return U.labs.filter(function (x) { return p.done[x.id]; }).length; }

    /* ---------- the hub: where you left off, the languages, the units ---------- */
    function hub() {
      var lang = L(), p = prog(), nx = nextOpen(), wrap = el("div", "lb-hub"), left = el("div", "lb-col"), right = el("div", "lb-col");
      var all = 0, done = 0;
      lang.units.forEach(function (U) { all += U.labs.length; done += count(U); });

      var card = el("section", "lb-cont"), go = btn("lb-wb");
      if (nx) {
        var nl = lang.units[nx[0]].labs[nx[1]];
        add(card, add(el("div", "lb-r"), el("p", "lb-lab", done ? "Pick up where you left off" : "Start here"), el("span", "lb-tag v", lang.name)),
          add(el("div", "lb-c"), el("h3", "lb-ct", lang.units[nx[0]].name), el("p", "lb-cs", "Lab " + (nx[1] + 1) + " of " + lang.units[nx[0]].labs.length + " · " + nl.title)));
        add(go, document.createTextNode(done ? "Continue" : "Start"), icon("fwd"));
        go.addEventListener("click", function () { openLab(nx[0], nx[1]); });
      } else {
        add(card, add(el("div", "lb-r"), el("p", "lb-lab", "All labs done"), el("span", "lb-tag v", lang.name)),
          add(el("div", "lb-c"), el("h3", "lb-ct", "You finished every lab here"), el("p", "lb-cs", (lang.soon || []).length ? "More units are on the way. You can redo any lab." : "That is the whole course. You can redo any lab.")));
        add(go, document.createTextNode("Redo the first lab"), icon("redo"));
        go.addEventListener("click", function () { openLab(0, 0); });
      }
      var bar = el("div", "lb-bar"), fill = el("span");
      fill.style.width = (all ? Math.round(done / all * 100) : 0) + "%"; bar.appendChild(fill);
      bar.setAttribute("role", "img"); bar.setAttribute("aria-label", done + " of " + all + " labs done");
      add(card, bar, go);

      /* v4: one button per language; the one in use is pressed. Each keeps its own progress. */
      var langs = el("div", "lb-langs");
      langs.setAttribute("role", "group"); langs.setAttribute("aria-label", "Languages");
      LIST.forEach(function (x) {
        var on = x.id === S.lang, d = obj(P[x.id]) && obj(P[x.id].done) ? Object.keys(P[x.id].done).length : 0, b = btn("lb-lang" + (on ? " on" : ""));
        b.setAttribute("aria-pressed", String(on));
        add(b, el("span", "lb-lt", x.tag), add(el("span", "lb-c"),
          add(el("span", "lb-r2"), el("b", null, x.name), on ? el("span", "lb-tag", "Open") : d ? el("span", "lb-tag o", d + " done") : null),
          el("span", "lb-cs", x.blurb || "")));
        b.addEventListener("click", function () { pick(x.id); });
        langs.appendChild(b);
      });
      add(left, card, el("p", "lb-lab lb-sec", "Languages"), langs, el("p", "lb-more", "More languages later, one at a time."));

      var list = el("ol", "lb-units"), n = 0;
      lang.units.forEach(function (U, ui) {
        var c = count(U), full = c === U.labs.length, cur = nx && nx[0] === ui, b = btn("lb-unit" + (cur ? " now" : "")), num = el("span", "lb-un" + (full ? " done" : ""));
        n++;
        if (full) num.appendChild(icon("check")); else num.textContent = String(n);
        add(b, num, add(el("span", "lb-c"), el("b", null, U.name), el("span", "lb-mono", U.labs.length + " labs · " + c + " done")),
          full ? el("span", "lb-mono", "Done") : cur && c ? el("span", "lb-tag v", "Lab " + (nx[1] + 1) + " of " + U.labs.length) : null, icon("chev"));
        b.addEventListener("click", function () { var k = 0; while (k < U.labs.length - 1 && p.done[U.labs[k].id]) k++; openLab(ui, full ? 0 : k); });
        list.appendChild(add(el("li"), b));
      });
      (lang.soon || []).forEach(function (name) {
        n++;
        list.appendChild(add(el("li"), add(el("div", "lb-unit soon"), el("span", "lb-un", String(n)), add(el("span", "lb-c"), el("b", null, name)), el("span", "lb-tag o", "Soon"))));
      });
      add(right, add(el("div", "lb-uh"), el("h3", "lb-ut", lang.name + " units"), el("span", "lb-mono", done + " of " + all + " labs done")), list);
      add(host, el("p", "lb-intro", "Learn to code by watching each line run, then try it yourself. Nothing to install, and every lab works without typing."),
        S.err ? el("p", "lb-bad", S.err) : null, add(wrap, left, right));
      S.err = "";
    }
    /* switch language: load its lessons the first time, then show its hub */
    function pick(id) {
      if (id === S.lang) return;
      var x = LIST.filter(function (y) { return y.id === id; })[0];
      stop(); clear(); host.className = "lb at-hub";
      host.appendChild(el("p", "lb-msg", "Loading " + x.name + "…"));
      api.lang(id).then(function (ok) {
        if (ok && LANGS[id] && !check(LANGS[id]).length) { S.lang = id; P.cur = id; save(); }
        else S.err = "Code Lab couldn't load " + x.name + ". Check your connection, then try again.";
        S.view = "hub"; draw(); focusOn(host.querySelector(".lb-lang.on"));
      });
    }

    /* ---------- a lab ---------- */
    function labTop() {
      var U = L().units[S.u], lb = lab(), p = prog(), top = el("div", "lb-top"), back = btn("lb-back"), dots = el("div", "lb-dots"), segs = el("div", "lb-segs");
      add(back, icon("back"), document.createTextNode("Code Lab"));
      back.addEventListener("click", function () { S.view = "hub"; draw(); api.top(); focusOn(host.querySelector(".lb-wb")); });
      add(top, back, el("span", "lb-lab", "Unit " + (S.u + 1) + " · Lab " + (S.l + 1) + " of " + U.labs.length));
      dots.setAttribute("role", "group"); dots.setAttribute("aria-label", "Labs in this unit");
      U.labs.forEach(function (x, k) {
        var d = btn("lb-dot" + (k === S.l ? " on" : "") + (p.done[x.id] ? " done" : ""));
        if (p.done[x.id]) d.appendChild(icon("check")); else d.textContent = String(k + 1);
        d.setAttribute("aria-label", "Lab " + (k + 1) + ": " + x.title + (p.done[x.id] ? " (done)" : ""));
        if (k === S.l) d.setAttribute("aria-current", "step");
        d.addEventListener("click", function () { if (k !== S.l) openLab(S.u, k, true); });
        dots.appendChild(d);
      });
      segs.setAttribute("role", "group"); segs.setAttribute("aria-label", "Parts of this lab");
      [["watch", "1 · Watch it run"], ["turn", "2 · Your turn"]].forEach(function (m) {
        var b = btn("lb-seg" + (S.mode === m[0] ? " on" : ""), m[1]);
        b.setAttribute("aria-pressed", String(S.mode === m[0]));
        b.addEventListener("click", function () { if (S.mode !== m[0]) { S.mode = m[0]; draw(); focusOn(host.querySelector(".lb-seg.on")); } });
        segs.appendChild(b);
      });
      add(host, top, el("h3", "lb-h", lb.title), dots, segs);
    }
    function fileBar(lb, extra) {
      return add(el("div", "lb-fh"), el("i", "lb-fd"), el("span", "lb-fn", lb.file), el("span", "lb-grow"), extra || el("span", "lb-ft", lb.topic), el("span", "lb-tag v", L().name));
    }

    function watch() {
      var lb = lab(), n = lb.steps.length, card = el("section", "lb-card"), body = el("div", "lb-body"), code = el("ol", "lb-code"), pic = el("div", "lb-pic");
      var cap = el("p", "lb-cap"), why = el("p", "lb-why"), ctl = el("div", "lb-ctl"), bBack = btn("lb-gb"), bNext = btn("lb-wb"), bPlay = btn("lb-gb lb-play"), pos = el("span", "lb-mono lb-pos");
      var lis = lb.code.map(function (t, k) { var li = el("li"), s = el("span", "lb-ln"); add(li, el("b", null, String(k + 1)), s); paint(s, t); code.appendChild(li); return li; });
      cap.setAttribute("aria-live", "polite");
      var vars = el("div", "lb-vars"), out = el("div", "lb-out"), pipe = el("div", "lb-pipe");
      var files = lb.files || lb.steps.some(function (s) { return s.put; }) ? el("div", "lb-files") : null;
      var stores = lb.steps.some(function (s) { return s.set || s.obj || s.fn; });
      /* v5: a lab with a repo shows it; the Files row only when some step has changed or staged files, GitHub only when there is a copy there */
      var hasRepo = !!lb.repo || lb.steps.some(function (s) { return s.git; }), repo = hasRepo ? el("div", "lb-rp") : null, ropt = { areas: false, gh: false };
      /* v7: a lab with a database shows its tables, and a Result box (what the line hands back) in place of the Screen */
      var isDb = !!lb.db || lb.steps.some(function (s) { return s.db || s.res || s.hit; }), dbv = isDb ? el("div", "lb-dbv") : null;
      if (hasRepo) [lb.repo].concat(lb.steps.map(function (s) { return s.git; })).forEach(function (g) {
        if (!g) return;
        if (["sg", "ch", "nw", "cf"].some(function (k) { return g[k] && g[k].length; })) ropt.areas = true;
        if (g.gh) ropt.gh = true;
      });

      function drawGraphs() { [].forEach.call(repo.querySelectorAll(".lb-graph"), function (g) { if (g.draw) g.draw(); }); }
      if (repo && window.ResizeObserver) { gro = new ResizeObserver(function () { drawGraphs(); }); gro.observe(repo); }
      function render(moved) {
        var st = stateAt(lb, S.step);
        lis.forEach(function (li, k) { li.className = st.lines.indexOf(k + 1) >= 0 ? "hl" : ""; });
        var at = (st.step && st.step.at) || {};
        while (vars.firstChild) vars.removeChild(vars.firstChild);
        while (out.firstChild) out.removeChild(out.firstChild);
        if (files) {
          while (files.firstChild) files.removeChild(files.firstChild);
          st.files.forEach(function (f) {
            var rd = st.step && st.step.read ? st.step.read[f.name] : 0, ol = el("ol", "lb-fl" + (f.put ? " new" : ""));
            f.lines.forEach(function (t, k) { ol.appendChild(add(el("li", k + 1 === rd ? "at" : ""), el("b", null, String(k + 1)), el("span", null, t))); });
            if (!f.lines.length) ol.appendChild(el("li", "lb-fx", "Empty file"));
            add(files, el("p", "lb-plab", "File " + f.name + (f.put ? " · just written" : "")), ol);
          });
        }
        if (repo) { while (repo.firstChild) repo.removeChild(repo.firstChild); repo.appendChild(repoView(st.repo, st.gitNew, ropt)); drawGraphs(); }
        if (dbv) {
          while (dbv.firstChild) dbv.removeChild(dbv.firstChild);
          var hit = (st.step && st.step.hit) || {}, cut = !!(st.step && st.step.cut);
          if (!st.tables.length) add(dbv, el("p", "lb-plab", "Tables"), el("p", "lb-none", "No tables yet."));
          st.tables.forEach(function (t) {
            var h = hit[t.name], say = "Table " + t.name + " · " + (h ? h.length + " of " + rows(t.g.r.length) + (cut ? " to delete" : " kept") : rows(t.g.r.length)) + (t.nw.all ? " · new" : "");
            add(dbv, el("p", "lb-plab", say), add(el("div", "lb-dbw"), gridView(t.g, { hit: h, cut: cut, nw: t.nw })));
          });
        }
        /* a pipe: each command, the lines it hands to the next one, and where the last lines go */
        while (pipe.firstChild) pipe.removeChild(pipe.firstChild);
        pipe.hidden = !(st.step && st.step.pipe);
        if (!pipe.hidden) {
          var stg = el("ol", "lb-stages"), sp = st.step, to = sp.out != null ? "Screen" : sp.put ? "File " + Object.keys(sp.put)[0] : sp.set ? "Stored in " + Object.keys(sp.set)[0] : "";
          var objs = sp.pipe.some(function (g) { return g.cols; });
          sp.pipe.forEach(function (g, k) {
            var li = el("li", "lb-stage"), sl, n = g.cols ? g.rows.length : g.out.length;
            if (g.cols) {
              /* v6: objects, as a small table: one row per object, one column per property shown */
              sl = el("table", "lb-sl lb-st");
              var hr = el("tr");
              g.cols.forEach(function (c) { var th = el("th", null, c); th.scope = "col"; hr.appendChild(th); });
              add(sl, add(el("thead"), hr));
              var tb = el("tbody");
              g.rows.forEach(function (r) { var tr = el("tr"); r.forEach(function (v) { tr.appendChild(el("td", null, v)); }); tb.appendChild(tr); });
              if (!g.rows.length) { var td = el("td", "lb-fx", "no objects"); td.colSpan = g.cols.length; tb.appendChild(add(el("tr"), td)); }
              sl.appendChild(tb);
            } else {
              sl = el("ol", "lb-sl");
              g.out.forEach(function (t) { sl.appendChild(el("li", null, t)); });
              if (!g.out.length) sl.appendChild(el("li", "lb-fx", "no lines"));
            }
            li.style.setProperty("--k", String(k));
            add(stg, add(li, add(el("div", "lb-sh"), el("span", "lb-sn", String(k + 1)), el("code", "lb-scmd", g.cmd),
              el("span", "lb-mono", n + (g.cols ? (n === 1 ? " object" : " objects") : (n === 1 ? " line" : " lines")))), sl));
          });
          add(pipe, el("p", "lb-plab", objs ? "Pipe · objects flow down" : "Pipe · lines flow down"), stg, to ? add(el("p", "lb-pend"), icon("fwd"), document.createTextNode(to)) : null);
        }
        /* v4: a lab that never stores anything (only prints, pipes or writes files) shows no Stored box at all */
        if (stores) vars.appendChild(el("p", "lb-plab", "Stored"));
        if (!st.vars.length) { if (stores) vars.appendChild(el("p", "lb-none", "Nothing stored yet.")); }
        else {
          var row = el("div", "lb-vrow");
          st.vars.forEach(function (v) { row.appendChild(varBox(v.name, v.value, st.fresh[v.name], v.was, at[v.name])); });
          vars.appendChild(row);
        }
        if (st.step && st.step.fn) {
          var fr = el("div", "lb-frame"), loc = st.step.loc || {}, old = st.prev && st.prev.fn === st.step.fn ? st.prev.loc || {} : null, frow = el("div", "lb-vrow");
          fr.appendChild(el("p", "lb-plab", "Inside " + st.step.fn));
          Object.keys(loc).forEach(function (k) {
            var had = !!old && k in old;
            frow.appendChild(varBox(k, loc[k], !had || show(old[k]) !== show(loc[k]), had ? old[k] : undefined, at[k]));
          });
          if (frow.firstChild) fr.appendChild(frow);
          if ("ret" in st.step) fr.appendChild(add(el("p", "lb-ret"), el("span", null, "return"), el("span", "lb-vbox new", show(st.step.ret))));
          vars.appendChild(fr);
        }
        if (st.step && st.step.is != null) add(vars, el("p", "lb-plab lb-ck", "Test"),
          add(el("div", "lb-test " + (st.step.is ? "t" : "f")), el("span", "lb-ask", st.step.ask), el("span", "lb-is", st.step.is ? TF[0] : TF[1])));
        if (isDb) {
          /* v7: only what this line hands back: a result table, an error, or nothing (a line that changes a table) */
          var sr = st.step && st.step.res, so = st.step && st.step.out != null ? [].concat(st.step.out) : null;
          out.appendChild(el("p", "lb-plab", "Result" + (sr ? " · " + rows(sr.r.length) : "")));
          if (sr) out.appendChild(add(el("div", "lb-dbw"), gridView(sr, null, "lb-rt")));
          else if (so && so.length) so.forEach(function (o) { out.appendChild(el("p", "lb-ol new", o)); });
          else out.appendChild(el("p", "lb-none", st.step && st.step.db ? "This line changes a table. It hands back no rows." : "No result yet."));
        } else {
        out.appendChild(el("p", "lb-plab", "Screen"));
        if (!st.out.length) out.appendChild(el("p", "lb-none", "Nothing printed yet."));
        else st.out.forEach(function (o, k) { out.appendChild(el("p", "lb-ol" + (k === st.freshOut ? " new" : ""), o)); });
        }
        cap.textContent = st.step ? st.step.cap : "Press Next to run line 1.";
        while (why.firstChild) why.removeChild(why.firstChild);
        if (st.step) add(why, el("b", null, "This line: "), document.createTextNode(st.step.why));
        else why.textContent = lb.code.length + " lines, " + n + " steps. You decide when each line runs.";
        pos.textContent = S.step ? "Step " + S.step + " of " + n : "Ready";
        bBack.disabled = S.step === 0;
        while (bNext.firstChild) bNext.removeChild(bNext.firstChild);
        add(bNext, document.createTextNode(S.step === n ? "Your turn" : "Next"), icon("fwd"));
        if (moved && S.step === n) stop();
        paintPlay();
      }
      function paintPlay() {
        while (bPlay.firstChild) bPlay.removeChild(bPlay.firstChild);
        add(bPlay, icon(timer ? "pause" : "play"), document.createTextNode(timer ? "Pause" : "Play"));
        bPlay.setAttribute("aria-pressed", String(!!timer));
      }
      add(bBack, icon("back"), document.createTextNode("Back"));
      bBack.addEventListener("click", function () { stop(); if (S.step > 0) { S.step--; render(); } });
      bNext.addEventListener("click", function () {
        stop();
        if (S.step < n) { S.step++; render(true); } else { S.mode = "turn"; draw(); focusOn(host.querySelector(".lb-seg.on")); }
      });
      bPlay.addEventListener("click", function () {
        if (timer) { stop(); paintPlay(); return; }
        if (S.step === n) S.step = 0;
        S.step++; render(true);
        if (S.step < n) { timer = setInterval(function () { if (S.step < n) { S.step++; render(true); } else stop(); }, 1700); paintPlay(); }
      });
      add(ctl, bBack, still() ? null : bPlay, pos, bNext);
      add(pic, files, repo, dbv, vars, pipe, out, cap);
      add(host, add(card, fileBar(lb), add(body, code, pic), ctl), why);
      render();
    }

    function turn() {
      var lb = lab(), T = lb.turn, n = T.blanks.length;
      var t = S.turn = S.turn || { fill: T.blanks.map(function () { return ""; }), sel: 0, type: false, hint: 0, res: null };
      var task = el("section", "lb-task"), hints = el("ol", "lb-hints"), bHint = btn("lb-hint");
      var card = el("section", "lb-card"), code = el("ol", "lb-code"), chips = el("div", "lb-chips"), res = el("div", "lb-res"), row = el("div", "lb-row");
      var mode = el("span", "lb-mode"), bPick = btn("lb-mb", "Pick"), bType = btn("lb-mb", "Type"), parts = [];
      res.setAttribute("aria-live", "polite");

      function paintHints() {
        while (hints.firstChild) hints.removeChild(hints.firstChild);
        T.hints.slice(0, t.hint).forEach(function (h) { hints.appendChild(el("li", null, h)); });
        hints.hidden = !t.hint;
        while (bHint.firstChild) bHint.removeChild(bHint.firstChild);
        add(bHint, icon("bulb"), document.createTextNode(t.hint >= 3 ? "All 3 hints shown" : t.hint ? "Next hint (" + (t.hint + 1) + " of 3)" : "Hint"));
        bHint.disabled = t.hint >= 3;
      }
      bHint.addEventListener("click", function () { if (t.hint < 3) { t.hint++; paintHints(); } });
      add(task, add(el("div", "lb-r"), el("p", "lb-lab", "Your turn"), bHint), el("p", "lb-tt", T.task), hints);

      function blank(k) {
        var bad = t.res && t.res.bad && t.res.bad[k], e;
        if (t.type) {
          e = el("input", "lb-in" + (bad ? " bad" : "")); e.type = "text"; e.value = t.fill[k]; e.size = 7;
          e.setAttribute("aria-label", "Blank " + (k + 1) + " of " + n); e.setAttribute("autocapitalize", "off"); e.setAttribute("autocomplete", "off"); e.setAttribute("spellcheck", "false");
          e.addEventListener("input", function () { t.fill[k] = e.value; });
          /* preventDefault: Run moves the focus to "Next lab", and without it the same Enter would press that button too */
          e.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); run(); } });
        } else {
          e = btn("lb-blank" + (k === t.sel ? " sel" : "") + (bad ? " bad" : "") + (t.fill[k] ? "" : " empty"), t.fill[k] || "___");
          e.setAttribute("aria-label", "Blank " + (k + 1) + " of " + n + (t.fill[k] ? ": " + t.fill[k] : ", empty") + (k === t.sel ? ", selected" : ""));
          e.addEventListener("click", function () { t.sel = k; if (t.fill[k]) { t.fill[k] = ""; t.res = null; } paint2(); focusOn(parts[k]); });
        }
        parts[k] = e;
        return e;
      }
      function paint2() {
        while (code.firstChild) code.removeChild(code.firstChild);
        T.code.forEach(function (ln, k) { var li = el("li"), s = el("span", "lb-ln"); add(li, el("b", null, String(k + 1)), s); paint(s, ln, blank); code.appendChild(li); });
        chips.hidden = t.type;
        bPick.setAttribute("aria-pressed", String(!t.type)); bType.setAttribute("aria-pressed", String(t.type));
        bPick.className = "lb-mb" + (t.type ? "" : " on"); bType.className = "lb-mb" + (t.type ? " on" : "");
        paintRes();
      }
      function paintRes() {
        var r = t.res, okNow = r && r.ok;
        while (res.firstChild) res.removeChild(res.firstChild);
        while (row.firstChild) row.removeChild(row.firstChild);
        res.appendChild(el("p", "lb-plab", T.res ? (r && r.ok ? (T.res.n ? "Table " + T.res.n + " now · " : "Result · ") + rows(T.res.r.length) : "Result") : "Screen"));
        if (!r) res.appendChild(el("p", "lb-none", "Fill the blanks, then press Run."));
        else if (r.ok) {
          if (T.res) res.appendChild(add(el("div", "lb-dbw"), gridView(T.res, null, "lb-rt")));
          else T.out.forEach(function (o) { res.appendChild(el("p", "lb-ol new", o)); });
          res.appendChild(add(el("p", "lb-good"), icon("check"), document.createTextNode("Correct. " + T.done)));
        } else res.appendChild(el("p", "lb-bad", r.msg));
        var bRun = btn(okNow ? "lb-gb" : "lb-wb"), U = L().units[S.u], last = S.l === U.labs.length - 1, more = S.u < L().units.length - 1, bNext;
        add(bRun, icon(okNow ? "redo" : "play"), document.createTextNode(okNow ? "Try again" : "Run"));
        bRun.addEventListener("click", function () {
          if (okNow) { S.turn = null; draw(); focusOn(host.querySelector(".lb-blank,.lb-in")); } else run();
        });
        row.appendChild(bRun);
        if (okNow) {
          bNext = btn("lb-wb");
          add(bNext, document.createTextNode(!last ? "Next lab" : more ? "Next unit" : "Back to Code Lab"), icon("fwd"));
          bNext.addEventListener("click", function () {
            if (last && !more) { S.view = "hub"; draw(); api.top(); focusOn(host.querySelector(".lb-wb")); } else if (last) openLab(S.u + 1, 0); else openLab(S.u, S.l + 1);
          });
          row.appendChild(bNext);
        }
      }
      function run() {
        var bad = {}, msg = "", k, v, strict = !!L().strict;
        for (k = 0; k < n; k++) if (!norm(t.fill[k])) { t.res = { ok: false, bad: {}, msg: "Fill every blank first." }; t.sel = k; paint2(); return; }
        for (k = 0; k < n; k++) {
          v = norm(t.fill[k], strict);
          if (T.blanks[k].ok.map(function (a) { return norm(a, strict); }).indexOf(v) < 0) {
            bad[k] = 1;
            if (!msg) {
              var why = T.blanks[k].no || {}, hit = Object.keys(why).filter(function (c) { return norm(c, strict) === v; })[0];
              msg = "Not yet. Blank " + (k + 1) + ": " + (hit ? why[hit] : "that isn't what this spot needs. Try a hint.");
            }
          }
        }
        if (msg) { t.res = { ok: false, bad: bad, msg: msg }; paint2(); if (t.type) focusOn(parts[+Object.keys(bad)[0]]); return; }
        t.res = { ok: true }; prog().done[lb.id] = 1; save(); draw();
        focusOn(host.querySelector(".lb-row .lb-wb"));
      }
      T.chips.forEach(function (c) {
        var b = btn("lb-chip", c);
        b.addEventListener("click", function () {
          var k = t.sel, j;
          t.fill[k] = c; t.res = null;
          for (j = 1; j <= n; j++) if (!t.fill[(k + j) % n]) { t.sel = (k + j) % n; break; }
          paint2();
        });
        chips.appendChild(b);
      });
      bPick.addEventListener("click", function () { if (t.type) { t.type = false; paint2(); } });
      bType.addEventListener("click", function () { if (!t.type) { t.type = true; t.res = null; paint2(); focusOn(parts[0]); } });
      mode.setAttribute("role", "group"); mode.setAttribute("aria-label", "How to fill the blanks");
      add(mode, bPick, bType);
      add(host, task, add(card, fileBar(lb, mode), code, chips, res), row);
      paintHints(); paint2();
    }

    function draw() {
      clear(); useLang(L());
      host.className = "lb " + (S.view === "hub" ? "at-hub" : "at-lab");
      if (S.view === "hub") { hub(); return; }
      labTop();
      if (S.mode === "watch") watch(); else turn();
    }

    function boot(id, again) {
      api.lang(id).then(function (ok) {
        if (ok && LANGS[id] && !check(LANGS[id]).length) { S.lang = id; draw(); return; }
        if (!again && id !== LIST[0].id) { boot(LIST[0].id, true); return; }   /* the language last used didn't load: fall back to the first */
        clear(); host.appendChild(el("p", "lb-msg", "Code Lab couldn't load its lessons. Check your connection, then open this page again."));
      });
    }
    boot(S.lang);
    return { stop: stop };
  }

  window.CODELAB = { v: 7, mount: mount, check: check, stateAt: stateAt };
})();
