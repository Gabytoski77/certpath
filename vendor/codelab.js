/* MyNextCert Code Lab engine v3 (our own code, not a third-party library).
   Loaded only when the Code Lab page opens. The service worker saves it the first time it is used.

   A lab is pre-written: nothing a learner picks or types is ever run as code. "Watch it run" replays the steps written
   in the language file (vendor/codelab-<language>.js): the line that ran lights up, the boxes show what the computer
   is holding (a list is a row of numbered boxes, a dictionary a column of key -> value; an arrow marks the item a loop
   is on), a test shows as True or False, a function that is running gets its own frame (its variables and what it
   returns), a file the code reads shows its lines with the one being read marked, and one caption says what just
   happened. "Your turn" has blanks to fill by picking a chip (or typing,
   where the device allows it); an answer is right when it matches one of the blank's accepted answers.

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
      var box = el("span", "lb-vbox" + (fresh ? " new" : ""), show(val[k])), ix = el("span", "lb-ix", list ? String(k) : show(k));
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
  /* quotes: 'x' and "x" are the same answer; spaces around an answer don't matter */
  function norm(a) { return String(a == null ? "" : a).trim().replace(/'/g, '"'); }

  /* one line of code as colored pieces. part: a function that draws blank number k (Your turn) */
  function paint(line, text, part) {
    var bits = String(text).split(/§(\d+)§/), i;
    for (i = 0; i < bits.length; i++) {
      if (i % 2) { line.appendChild(part(+bits[i])); continue; }
      var re = /("[^"]*"|'[^']*')|(#.*$)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g, s = bits[i], last = 0, m;
      while ((m = re.exec(s))) {
        if (m.index > last) line.appendChild(document.createTextNode(s.slice(last, m.index)));
        var c = m[1] ? "s" : m[2] ? "c" : m[3] ? "n" : KW.test(m[4]) ? "k" : "";
        if (c) line.appendChild(el("span", c, m[0])); else line.appendChild(document.createTextNode(m[0]));
        last = m.index + m[0].length;
      }
      if (last < s.length) line.appendChild(document.createTextNode(s.slice(last)));
    }
  }

  /* what the computer holds after the first n steps of a lab */
  function stateAt(lab, n) {
    var vars = [], seen = {}, out = [], fresh = {}, freshOut = -1, lines = [], st = null, i;
    for (i = 0; i < n; i++) {
      st = lab.steps[i]; fresh = {}; freshOut = -1;
      [st.set, st.obj].forEach(function (src, isObj) {
        if (src) Object.keys(src).forEach(function (k) {
          if (!seen[k]) { seen[k] = { name: k }; vars.push(seen[k]); }
          seen[k].was = seen[k].has ? seen[k].value : undefined; seen[k].has = true; seen[k].value = isObj ? new Thing(src[k]) : src[k]; fresh[k] = 1;
        });
      });
      if (st.out != null) { [].concat(st.out).forEach(function (o) { out.push(String(o)); }); freshOut = out.length - 1; }
    }
    if (st) lines = [].concat(st.ln);
    return { vars: vars, out: out, fresh: fresh, freshOut: freshOut, lines: lines, step: st, prev: n > 1 ? lab.steps[n - 2] : null };
  }

  /* problems in a language file (used by the tests; an empty list means it is fine) */
  function check(L) {
    var bad = [], ids = {};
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
          if (!s.set && s.out == null && s.is == null && !s.obj && !s.fn) no(w, "step " + (k + 1) + " stores nothing, prints nothing and tests nothing");
          if ((s.loc || "ret" in s) && !s.fn) no(w, "step " + (k + 1) + ": loc and ret need fn (the call they belong to)");
          if (s.read) Object.keys(s.read).forEach(function (f) { if (!files[f] || !(s.read[f] >= 1 && s.read[f] <= files[f].length)) no(w, "step " + (k + 1) + " reads a line that isn't in " + f); });
          if ((s.is != null) !== (s.ask != null) || (s.is != null && typeof s.is !== "boolean")) no(w, "step " + (k + 1) + ": a test needs ask (the test with its values) and is (true or false)");
        });
        if (!T || !T.task || !Array.isArray(T.code) || !Array.isArray(T.chips) || !Array.isArray(T.blanks)) { no(w, "needs a Your turn part"); return; }
        var found = T.code.join("\n").match(/§\d+§/g) || [];
        if (found.length !== T.blanks.length || found.some(function (f, k) { return f !== "§" + k + "§"; })) no(w, "the blanks in the code must be §0§, §1§... in order, one per entry in blanks");
        T.blanks.forEach(function (b, k) {
          if (!Array.isArray(b.ok) || !b.ok.length) { no(w, "blank " + k + " has no right answer"); return; }
          var oks = b.ok.map(norm);
          if (!T.chips.some(function (c) { return oks.indexOf(norm(c)) >= 0; })) no(w, "blank " + k + " can't be solved by picking a chip");
          T.chips.forEach(function (c) { if (oks.indexOf(norm(c)) < 0 && !(b.no && b.no[c])) no(w, "blank " + k + ": chip " + c + " has no reason why it is wrong"); });
        });
        if (T.chips.length < 2 || T.chips.length > 6) no(w, "needs 2 to 6 chips");
        if (!Array.isArray(T.out) || !T.out.length || !T.done) no(w, "needs out and done");
        if (!Array.isArray(T.hints) || T.hints.length !== 3) no(w, "needs exactly 3 hints");
      });
    });
    return bad;
  }

  /* api: { load(), save(obj), lite(), reduced, lang(id) -> Promise<bool>, top() } */
  function mount(host, api) {
    var P = api.load() || {}, S = { view: "hub", lang: "python", u: 0, l: 0, mode: "watch", step: 0 }, timer = 0;
    function prog() { var p = P[S.lang] = P[S.lang] || {}; p.done = p.done || {}; return p; }
    function save() { api.save(P); }
    function still() { return api.reduced || api.lite(); }
    function stop() { if (timer) { clearInterval(timer); timer = 0; } }
    function L() { return LANGS[S.lang]; }
    function lab() { return L().units[S.u].labs[S.l]; }
    function clear() { stop(); while (host.firstChild) host.removeChild(host.firstChild); }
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

      var py = add(el("div", "lb-lang on"), el("span", "lb-lt", lang.tag),
        add(el("div", "lb-c"), add(el("div", "lb-r2"), el("b", null, lang.name), el("span", "lb-tag", "Start here")), el("p", "lb-cs", lang.blurb)));
      var cpp = add(el("div", "lb-lang"), el("span", "lb-lt", "C++"),
        add(el("div", "lb-c"), add(el("div", "lb-r2"), el("b", null, "C++"), el("span", "lb-tag o", "Next")), el("p", "lb-cs", "Being built after Python.")));
      add(left, card, el("p", "lb-lab lb-sec", "Languages"), py, cpp, el("p", "lb-more", "More languages later, one at a time."));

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
      add(host, el("p", "lb-intro", "Learn to code by watching each line run, then try it yourself. Nothing to install, and every lab works without typing."), add(wrap, left, right));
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
      var vars = el("div", "lb-vars"), out = el("div", "lb-out"), files = lb.files ? el("div", "lb-files") : null;

      function render(moved) {
        var st = stateAt(lb, S.step);
        lis.forEach(function (li, k) { li.className = st.lines.indexOf(k + 1) >= 0 ? "hl" : ""; });
        var at = (st.step && st.step.at) || {};
        while (vars.firstChild) vars.removeChild(vars.firstChild);
        while (out.firstChild) out.removeChild(out.firstChild);
        if (files) {
          while (files.firstChild) files.removeChild(files.firstChild);
          Object.keys(lb.files).forEach(function (name) {
            var rd = st.step && st.step.read ? st.step.read[name] : 0, ol = el("ol", "lb-fl");
            lb.files[name].forEach(function (t, k) { ol.appendChild(add(el("li", k + 1 === rd ? "at" : ""), el("b", null, String(k + 1)), el("span", null, t))); });
            add(files, el("p", "lb-plab", "File " + name), ol);
          });
        }
        vars.appendChild(el("p", "lb-plab", "Stored"));
        if (!st.vars.length) vars.appendChild(el("p", "lb-none", "Nothing stored yet."));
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
          add(el("div", "lb-test " + (st.step.is ? "t" : "f")), el("span", "lb-ask", st.step.ask), el("span", "lb-is", st.step.is ? "True" : "False")));
        out.appendChild(el("p", "lb-plab", "Screen"));
        if (!st.out.length) out.appendChild(el("p", "lb-none", "Nothing printed yet."));
        else st.out.forEach(function (o, k) { out.appendChild(el("p", "lb-ol" + (k === st.freshOut ? " new" : ""), o)); });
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
      add(pic, files, vars, out, cap);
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
        res.appendChild(el("p", "lb-plab", "Screen"));
        if (!r) res.appendChild(el("p", "lb-none", "Fill the blanks, then press Run."));
        else if (r.ok) {
          T.out.forEach(function (o) { res.appendChild(el("p", "lb-ol new", o)); });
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
        var bad = {}, msg = "", k, v;
        for (k = 0; k < n; k++) if (!norm(t.fill[k])) { t.res = { ok: false, bad: {}, msg: "Fill every blank first." }; t.sel = k; paint2(); return; }
        for (k = 0; k < n; k++) {
          v = norm(t.fill[k]);
          if (T.blanks[k].ok.map(norm).indexOf(v) < 0) {
            bad[k] = 1;
            if (!msg) {
              var why = T.blanks[k].no || {}, hit = Object.keys(why).filter(function (c) { return norm(c) === v; })[0];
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
      clear();
      host.className = "lb " + (S.view === "hub" ? "at-hub" : "at-lab");
      if (S.view === "hub") { hub(); return; }
      labTop();
      if (S.mode === "watch") watch(); else turn();
    }

    api.lang(S.lang).then(function (ok) {
      if (!ok || !L() || check(L()).length) { clear(); host.appendChild(el("p", "lb-msg", "Code Lab couldn't load its lessons. Check your connection, then open this page again.")); return; }
      draw();
    });
    return { stop: stop };
  }

  window.CODELAB = { v: 3, mount: mount, check: check, stateAt: stateAt };
})();
