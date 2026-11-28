/* MyNextCert SOC Simulator tool screens v1 (our own code, not a third-party library).
   Loaded by the practice-exam code only when a "socsim" scenario lists a pane that vendor/socsim.js does not have built in
   (q.panes). It adds four screens through SOCSIM.addPane(id, {title, tab, valid, render, facts, parts}):
     mail  "Phishing inbox"   inbox, a rendered email, its raw headers (click one for a one-line meaning), defanged links, an attachment hash
     pcap  "Packet viewer"    packet list, detail tree, hex bytes, follow-stream text, a display-filter subset and a Conversations view
     edr   "Process tree"     a keyboard-friendly tree of processes with their network and file events, and an "Isolate host" button
     chef  "Decoder recipe"   chain decoders (Base64, hex, UTF-16LE, URL, ROT13, gunzip, defang, refang) and read the output
   All data is made up and lives in the question (q.tools.<pane>). Nothing from the data or the learner is ever run: the packet
   filter is parsed by hand (no eval, no RegExp built from input), every learner-facing string goes through textContent or esc(),
   and no screen here animates anything. Each screen can log "facts" (what the learner looked at) and grade up to 2 "asks". */
(function () {
  "use strict";
  var S = window.SOCSIM;
  if (!S || S.v !== 1 || S.tools) return;
  var U = S.util, str = U.str, int = U.int, has = U.has, nrm = U.nrm, list = U.list;

  /* ---------- small helpers ---------- */
  function h(tag, cls, text, attrs) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text !== undefined) d.textContent = text;
    if (attrs) Object.keys(attrs).forEach(function (k) { d.setAttribute(k, attrs[k]); });
    return d;
  }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function ipOk(s) {
    if (typeof s !== "string") return false;
    var a = s.split(".");
    return a.length === 4 && a.every(function (x) { return x.length >= 1 && x.length <= 3 && /^\d+$/.test(x) && +x <= 255; });
  }
  function slug(k) { return String(k).toLowerCase().replace(/[^a-z0-9-]/g, ""); }
  function hms(t) { return typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(t); }

  /* ---------- graded questions ("asks"), shared by every screen: a pick list or a short text answer ---------- */
  function asksOk(q, c, ds) {
    if (c.asks === undefined) return true;
    if (!Array.isArray(c.asks) || c.asks.length > 2) return false;
    var seen = {};
    return c.asks.every(function (a) {
      if (!a || !/^[a-z0-9]{1,8}$/.test(a.id) || seen[a.id] || !str(a.t, 200) || !U.pw(q, a, ds)) return false;
      seen[a.id] = 1;
      var an = list(a.ans);
      if (!an.length || an.length > 4 || !an.every(function (x) { return str(x, 120); })) return false;
      if (a.opts === undefined) return true;
      if (!Array.isArray(a.opts) || a.opts.length < 2 || a.opts.length > 8) return false;
      var vs = [];
      if (!a.opts.every(function (o) { return Array.isArray(o) && o.length === 2 && str(o[0], 60) && str(o[1], 140) && vs.indexOf(o[0]) < 0 && vs.push(o[0]); })) return false;
      return an.every(function (x) { return vs.indexOf(x) >= 0; });
    });
  }
  function asksUi(ctx, id, c, host) {
    if (!c.asks || !c.asks.length) return;
    var st = ctx.st(id), f = h("form", "st-asks", undefined, { "aria-label": "Questions for this screen", autocomplete: "off", novalidate: "" });
    f.addEventListener("submit", function (e) { e.preventDefault(); });
    c.asks.forEach(function (a) {
      var lab = h("label", "st-ask"), inp, cur = st[a.id] || "";
      add(lab, h("span", "", a.t));
      if (a.opts) {
        inp = h("select"); add(inp, h("option", "", "Choose...", { value: "" }));
        a.opts.forEach(function (o) { var op = h("option", "", o[1], { value: o[0] }); if (o[0] === cur) op.selected = true; inp.appendChild(op); });
      } else { inp = h("input", "", undefined, { type: "text", maxlength: "120", spellcheck: "false", autocapitalize: "off" }); inp.value = cur; }
      inp.id = "st-ask-" + id + "-" + a.id; inp.setAttribute("data-lk", ""); if (ctx.up()) inp.disabled = true;
      inp.addEventListener("input", function () { st[a.id] = inp.value.slice(0, 120); ctx.save(); });
      lab.appendChild(inp); f.appendChild(lab);
    });
    host.appendChild(add(h("div", "st-box"), h("h4", "st-h4", "Questions"), f));
  }
  function asksParts(c, it, id) {
    var st = (it.pick.px || {})[id] || {};
    return (c.asks || []).map(function (a) {
      var v = st[a.id] || "", good = list(a.ans).some(function (x) { return nrm(x) === nrm(v); });
      function lab(x) { var o = a.opts && a.opts.filter(function (z) { return z[0] === x; })[0]; return o ? o[1] : x; }
      return { ok: good, t: a.t, ans: lab(list(a.ans)[0]), you: v ? lab(v) : "not answered", why: a.why, d: a.d, obj: a.obj };
    });
  }

  /* ---------- mail: Phishing inbox ---------- */
  var HMEAN = {
    "received": "One line added by every mail server that handled the message. Read the chain from the bottom (first server) up to the top (your server).",
    "return-path": "Where bounces go (the real envelope sender). If it does not match From, the sender may be spoofing.",
    "reply-to": "Where your reply goes. A Reply-To on a different domain than From is a common phishing sign.",
    "from": "The name and address the reader sees. Anyone can type anything here, so it proves nothing alone.",
    "to": "Who the message was addressed to.", "subject": "The subject line the sender chose.", "date": "When the sending system says it was sent.",
    "message-id": "A unique ID made by the sending system. The part after @ should match the sender's real mail system.",
    "authentication-results": "The receiving server's checks. SPF: is the sending server allowed for the domain? DKIM: is the signature valid? DMARC: does the From domain's policy pass?",
    "x-mailer": "The program that wrote the message. Mass-mailing tools here can be a clue.", "x-originating-ip": "The address the sender connected from, as logged by the first server."
  };
  function arRes(v, k) {   /* "spf=fail (reason)" -> "fail", found by hand */
    var low = String(v).toLowerCase(), i = low.indexOf(k + "="), j;
    if (i < 0) return "";
    i += k.length + 1; j = i;
    while (j < low.length && low.charAt(j) >= "a" && low.charAt(j) <= "z") j++;
    return low.slice(i, j);
  }
  function mean(hd) {
    var k = slug(hd.k), m = hd.note || HMEAN[k] || "A header added by a mail system.";
    if (k === "authentication-results") m += " Here: SPF " + (arRes(hd.v, "spf") || "none") + ", DKIM " + (arRes(hd.v, "dkim") || "none") + ", DMARC " + (arRes(hd.v, "dmarc") || "none") + ".";
    return m;
  }
  var mail = {
    title: "Phishing inbox", tab: "Inbox",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.msgs) || c.msgs.length < 1 || c.msgs.length > 6) return false;
      var seen = {};
      return c.msgs.every(function (m) {
        if (!m || !/^[a-z0-9]{1,6}$/.test(m.id) || seen[m.id] || !str(m.from, 120) || !str(m.to, 120) || !str(m.subj, 160) || !str(m.date, 40) || !str(m.body, 1500)) return false;
        seen[m.id] = 1;
        if (!Array.isArray(m.hdr) || m.hdr.length < 1 || m.hdr.length > 14 || !m.hdr.every(function (x) { return x && str(x.k, 40) && slug(x.k) && str(x.v, 300) && (x.note === undefined || str(x.note, 200)); })) return false;
        if (m.links !== undefined && !(Array.isArray(m.links) && m.links.length <= 3 && m.links.every(function (l) { return l && str(l.label, 120) && str(l.url, 200); }))) return false;
        if (m.att !== undefined && !(m.att && str(m.att.name, 80) && str(m.att.size, 20) && typeof m.att.sha === "string" && /^[0-9a-f]{64}$/.test(m.att.sha))) return false;
        return true;
      }) && asksOk(q, c, ds);
    },
    facts: function (q, c, s) { return ["mail:" + s.split("|").join(":").replace(/:$/, "")]; },
    parts: function (q, c, it) { return asksParts(c, it, "mail"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), box = h("div", "st-mail"), inbox = h("ul", "st-list", undefined, { "aria-label": "Inbox" }), view = h("div", "st-msg");
      function cur() { return c.msgs.filter(function (m) { return m.id === st.m; })[0] || c.msgs[0]; }
      function drawList() {
        clear(inbox);
        c.msgs.forEach(function (m) {
          var li = h("li"), b = h("button", "st-row", undefined, { type: "button", "aria-pressed": String(m === cur()) });
          add(b, h("b", "", m.subj), h("span", "st-sub", m.from + " · " + m.date));
          b.addEventListener("click", function () { st.m = m.id; st.h = ""; ctx.act(id, "open|" + m.id); ctx.save(); drawList(); drawMsg(); });
          inbox.appendChild(add(li, b));
        });
      }
      function drawMsg() {
        var m = cur(), mn = h("p", "st-mean st-hm", "Click a header line to see what it means.", { role: "status" });
        clear(view);
        add(view, h("h4", "st-h4", "Email as the reader sees it"));
        var card = h("div", "st-mailcard");
        add(card, h("p", "", "From: " + m.from), h("p", "", "To: " + m.to), h("p", "", "Subject: " + m.subj), h("p", "st-sub", "Date: " + m.date));
        m.body.split("\n\n").forEach(function (para) { card.appendChild(h("p", "", para)); });
        if (m.links && m.links.length) {
          var ul = h("ul", "st-links", undefined, { "aria-label": "Links in this email" });
          m.links.forEach(function (l, n) {
            var li = h("li"), b = h("button", "st-btn", "Show real target", { type: "button", "aria-expanded": "false" }), t = h("code", "st-tgt", ctx.defang(l.url));
            t.hidden = true;
            b.addEventListener("click", function () { var o = t.hidden; t.hidden = !o; b.setAttribute("aria-expanded", String(o)); b.textContent = o ? "Hide real target" : "Show real target"; if (o) ctx.act(id, "link|" + n); });
            add(li, h("span", "", "Link text: " + l.label), b, t); ul.appendChild(li);
          });
          card.appendChild(ul);
        }
        if (m.att) {
          var a = h("div", "st-att"), res = h("p", "st-mean", "", { role: "status" }), lb = h("button", "st-btn", "Look up hash in threat intel", { type: "button" }), sp = h("p", "", "SHA-256: ");
          lb.setAttribute("data-lk", ""); if (ctx.up()) lb.disabled = true;
          lb.addEventListener("click", function () { res.textContent = ctx.lookup(m.att.sha); ctx.act(id, "hash"); });
          sp.appendChild(h("code", "st-tgt", m.att.sha));
          add(a, h("p", "", "Attachment: " + m.att.name + " (" + m.att.size + ")"), sp, lb, res);
          card.appendChild(a);
        }
        view.appendChild(card);
        add(view, h("h4", "st-h4", "Raw headers"));
        var hl = h("ul", "st-hdrs", undefined, { "aria-label": "Raw headers" });
        m.hdr.forEach(function (x, n) {
          var li = h("li"), b = h("button", "st-hd", undefined, { type: "button", "aria-pressed": String(st.h === String(n)) });
          add(b, h("b", "", x.k + ": "), document.createTextNode(x.v));
          b.addEventListener("click", function () {
            st.h = String(n); mn.textContent = x.k + ": " + mean(x); ctx.act(id, "hdr|" + slug(x.k)); ctx.save();
            hl.querySelectorAll("button").forEach(function (o, j) { o.setAttribute("aria-pressed", String(j === n)); });
          });
          hl.appendChild(add(li, b));
        });
        add(view, hl, mn);
        if (st.h && m.hdr[+st.h]) mn.textContent = m.hdr[+st.h].k + ": " + mean(m.hdr[+st.h]);
        asksUi(ctx, id, c, view);
      }
      add(box, inbox, view); host.appendChild(box);
      drawList(); drawMsg();
    }
  };

  /* ---------- pcap: Packet viewer ---------- */
  var PROTOS = ["TCP", "UDP", "DNS", "HTTP", "TLS", "ICMP"];
  var NOVAL = ["tcp", "udp", "dns", "http", "tls", "ip", "http.request"], IPF = ["ip.addr", "ip.src", "ip.dst"], PORTF = ["tcp.port", "udp.port"];
  function isTcp(p) { return p.proto === "TCP" || p.proto === "HTTP" || p.proto === "TLS"; }
  function isUdp(p) { return p.proto === "UDP" || p.proto === "DNS"; }
  function isW(ch) { return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || (ch >= "0" && ch <= "9") || ch === "." || ch === "_" || ch === "-"; }
  function ftok(s) {   /* the display filter -> tokens, by hand */
    var out = [], i = 0, c, j;
    if (s.length > 200) return { err: "Filter is too long (200 characters at most)." };
    while (i < s.length) {
      c = s.charAt(i);
      if (c === " " || c === "\t") { i++; continue; }
      if (c === "(" || c === ")" || c === "!") { out.push({ t: c }); i++; continue; }
      if (c === "&" || c === "|") { if (s.charAt(i + 1) !== c) return { err: "Use && and || (two characters) to combine tests." }; out.push({ t: c + c }); i += 2; continue; }
      if (c === "=") { if (s.charAt(i + 1) !== "=") return { err: "Use == to compare." }; out.push({ t: "==" }); i += 2; continue; }
      if (c === "\"") { j = s.indexOf("\"", i + 1); if (j < 0) return { err: "A quote is not closed." }; out.push({ t: "s", v: s.slice(i + 1, j) }); i = j + 1; continue; }
      j = i; while (j < s.length && isW(s.charAt(j))) j++;
      if (j === i) return { err: "Unexpected character \"" + c + "\"." };
      out.push({ t: "w", v: s.slice(i, j) }); i = j;
    }
    return { toks: out };
  }
  function fparse(s) {   /* tokens -> a small tree, or { err } (never throws) */
    var r, T, pos = 0, err = "";
    try { r = ftok(String(s)); } catch (e) { return { err: "Could not read that filter." }; }
    if (r.err) return r;
    T = r.toks;
    if (!T.length) return { err: "Type a filter, for example tcp.port == 443." };
    function fail(m) { if (!err) err = m; return null; }
    function atom(d) {
      var t = T[pos];
      if (d > 12) return fail("Too many brackets.");
      if (!t) return fail("The filter ends too early.");
      if (t.t === "(") { pos++; var x = or(d + 1); if (!x) return null; if (!T[pos] || T[pos].t !== ")") return fail("A ( has no matching )."); pos++; return x; }
      if (t.t === "!") { pos++; var y = atom(d + 1); return y && { not: y }; }
      if (t.t !== "w") return fail("Expected a field name such as tcp or ip.addr.");
      var f = t.v.toLowerCase(), nx; pos++; nx = T[pos];
      if (NOVAL.indexOf(f) >= 0) return { f: f };
      if (IPF.indexOf(f) >= 0 || PORTF.indexOf(f) >= 0) {
        if (!nx || nx.t !== "==") return fail(f + " needs == and a value.");
        var v = T[pos + 1]; pos += 2;
        if (!v || v.t !== "w") return fail("Expected a value after ==.");
        if (IPF.indexOf(f) >= 0 && !ipOk(v.v)) return fail("\"" + v.v.slice(0, 30) + "\" is not an IPv4 address.");
        if (PORTF.indexOf(f) >= 0 && !(/^\d{1,5}$/.test(v.v) && +v.v <= 65535)) return fail("\"" + v.v.slice(0, 30) + "\" is not a port number.");
        return { f: f, v: v.v };
      }
      if (f === "dns.qry.name") {
        if (!nx || nx.t !== "w" || nx.v.toLowerCase() !== "contains") return fail("dns.qry.name needs contains and a quoted word.");
        var w = T[pos + 1]; pos += 2;
        if (!w || w.t !== "s") return fail("Put the word in quotes, for example dns.qry.name contains \"example\".");
        return { f: f, v: w.v.toLowerCase() };
      }
      return fail("Unknown field \"" + t.v.slice(0, 30) + "\". This viewer knows tcp, udp, dns, http, tls, ip, ip.addr, ip.src, ip.dst, tcp.port, udp.port, http.request and dns.qry.name.");
    }
    function and(d) { var a = atom(d); while (a && T[pos] && T[pos].t === "&&") { pos++; var b = atom(d); a = b && { and: [a, b] }; } return a; }
    function or(d) { var a = and(d); while (a && T[pos] && T[pos].t === "||") { pos++; var b = and(d); a = b && { or: [a, b] }; } return a; }
    var tree = or(0);
    if (tree && pos < T.length) fail("Unexpected \"" + (T[pos].v || T[pos].t) + "\" (join tests with && or ||).");
    return err || !tree ? { err: err || "Could not read that filter." } : { tree: tree };
  }
  function fmatch(n, p) {
    if (n.not) return !fmatch(n.not, p);
    if (n.and) return fmatch(n.and[0], p) && fmatch(n.and[1], p);
    if (n.or) return fmatch(n.or[0], p) || fmatch(n.or[1], p);
    switch (n.f) {
      case "ip": return true;
      case "tcp": return isTcp(p);
      case "udp": return isUdp(p);
      case "dns": return p.proto === "DNS";
      case "http": return p.proto === "HTTP";
      case "tls": return p.proto === "TLS";
      case "http.request": return p.proto === "HTTP" && !!(p.http && p.http.m);
      case "ip.addr": return p.src === n.v || p.dst === n.v;
      case "ip.src": return p.src === n.v;
      case "ip.dst": return p.dst === n.v;
      case "tcp.port": return isTcp(p) && (String(p.sp) === String(+n.v) || String(p.dp) === String(+n.v));
      case "udp.port": return isUdp(p) && (String(p.sp) === String(+n.v) || String(p.dp) === String(+n.v));
      case "dns.qry.name": return !!(p.dns && p.dns.q.toLowerCase().indexOf(n.v) >= 0);
    }
    return false;
  }
  function conversations(pk) {
    var map = {}, order = [];
    pk.forEach(function (p) {
      var k = p.src < p.dst ? p.src + "|" + p.dst : p.dst + "|" + p.src, cv = map[k];
      if (!cv) { cv = map[k] = { a: p.src, b: p.dst, n: 0, bytes: 0, t0: p.t, t1: p.t, starts: [], seen: {} }; order.push(cv); }
      cv.n++; cv.bytes += p.len; cv.t0 = Math.min(cv.t0, p.t); cv.t1 = Math.max(cv.t1, p.t);
      var ea = p.src + ":" + p.sp, eb = p.dst + ":" + p.dp, g = p.proto === "ICMP" ? "p" + p.n : ea < eb ? ea + ">" + eb : eb + ">" + ea;   /* one connection = one pair of IP:port ends */
      if (!has(cv.seen, g)) { cv.seen[g] = 1; cv.starts.push(p.t); }
    });
    order.forEach(function (cv) { cv.starts.sort(function (x, y) { return x - y; }); cv.gaps = cv.starts.slice(1).map(function (t, i) { return t - cv.starts[i]; }); });
    return order;
  }
  function hexdump(s) {
    var rows = [], i, j, line, asc, c;
    for (i = 0; i < s.length; i += 16) {
      line = ("000" + i.toString(16)).slice(-4) + "  "; asc = "";
      for (j = 0; j < 16; j++) {
        if (i + j < s.length) { c = s.charCodeAt(i + j) & 255; line += ("0" + c.toString(16)).slice(-2) + " "; asc += c >= 32 && c < 127 ? String.fromCharCode(c) : "."; } else line += "   ";
        if (j === 7) line += " ";
      }
      rows.push(line + " " + asc);
    }
    return rows.join("\n");
  }
  var pcap = {
    title: "Packet viewer", tab: "Packets",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.pkts) || c.pkts.length < 3 || c.pkts.length > 120) return false;
      var seen = {}, sid = {};
      if (c.streams !== undefined) {
        if (!Array.isArray(c.streams) || c.streams.length > 6) return false;
        if (!c.streams.every(function (s) { var g = s && int(s.id, 1, 20) && !has(sid, s.id) && str(s.title, 80) && str(s.text, 1500); if (g) sid[s.id] = 1; return g; })) return false;
      }
      return c.pkts.every(function (p) {
        if (!p || !int(p.n, 1, 999) || seen[p.n] || typeof p.t !== "number" || !isFinite(p.t) || p.t < 0 || p.t > 99999 || !ipOk(p.src) || !ipOk(p.dst) || PROTOS.indexOf(p.proto) < 0 || !int(p.len, 20, 65535) || !str(p.info, 160)) return false;
        seen[p.n] = 1;
        if (p.proto !== "ICMP" && !(int(p.sp, 0, 65535) && int(p.dp, 0, 65535))) return false;
        if (p.proto === "DNS" && !(p.dns && str(p.dns.q, 100) && (p.dns.a === undefined || str(p.dns.a, 100)))) return false;
        if (p.proto === "HTTP" && !(p.http && str(p.http.host, 100) && (p.http.m === undefined || (str(p.http.m, 8) && str(p.http.uri, 200))))) return false;
        if (p.pay !== undefined && !str(p.pay, 200)) return false;
        if (p.flags !== undefined && !str(p.flags, 20)) return false;
        return p.stream === undefined || has(sid, p.stream);
      }) && asksOk(q, c, ds);
    },
    facts: function (q, c, s) {
      var i = s.indexOf("|"), k = s.slice(0, i), v = s.slice(i + 1);
      if (k === "filter") return fparse(v).err ? [] : ["pcap:filter"];
      return ["pcap:" + k + (v ? ":" + v : "")];
    },
    parts: function (q, c, it) { return asksParts(c, it, "pcap"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), pk = c.pkts.slice().sort(function (a, b) { return a.n - b.n; });
      var bar = h("div", "st-bar", undefined, { role: "group", "aria-label": "Packet viewer views" }), vp = h("button", "st-btn", "Packets", { type: "button" }), vc = h("button", "st-btn", "Conversations", { type: "button" });
      var main = h("div");
      add(bar, vp, vc); add(host, bar, main);
      function setV(v) { st.v = v; vp.setAttribute("aria-pressed", String(v === "pk")); vc.setAttribute("aria-pressed", String(v === "cv")); (v === "pk" ? drawPk : drawCv)(); }
      vp.addEventListener("click", function () { setV("pk"); ctx.save(); });
      vc.addEventListener("click", function () { ctx.act(id, "conv|"); setV("cv"); ctx.save(); });
      function drawCv() {
        clear(main);
        var tb = h("table", "st-tab"), cap = h("caption", "st-sub", "Who talked to whom. Look at the gaps between connections: a steady number is a beacon."), th = h("thead"), tr = h("tr");
        ["Between", "Packets", "Bytes", "Duration (s)", "Connections", "Gaps between connections (s)"].forEach(function (x) { tr.appendChild(h("th", "", x, { scope: "col" })); });
        add(tb, cap, add(th, tr));
        var tbd = h("tbody");
        conversations(pk).forEach(function (cv) {
          var r = h("tr");
          [cv.a + " ↔ " + cv.b, String(cv.n), String(cv.bytes), (cv.t1 - cv.t0).toFixed(1), String(cv.starts.length), cv.gaps.length ? cv.gaps.map(function (g) { return g.toFixed(1); }).join(", ") : "none"].forEach(function (x) { r.appendChild(h("td", "", x)); });
          tbd.appendChild(r);
        });
        tb.appendChild(tbd);
        add(main, add(h("div", "st-scroll", undefined, { role: "region", "aria-label": "Conversations table", tabindex: "0" }), tb));
        asksUi(ctx, id, c, main);
      }
      function drawPk() {
        clear(main);
        var form = h("form", "st-filter", undefined, { autocomplete: "off" }), lab = h("label", "st-sub", "Display filter", { "for": "st-pf" }), inp = h("input", "", undefined, { id: "st-pf", type: "text", maxlength: "120", spellcheck: "false", autocapitalize: "off", placeholder: "tcp.port == 443 && ip.addr == 10.10.1.5" });
        var go = h("button", "st-btn", "Apply", { type: "submit" }), no = h("button", "st-btn", "Clear", { type: "button" }), msg = h("p", "st-err", "", { role: "alert" }), cnt = h("p", "st-sub", "", { role: "status" });
        var tw = h("div", "st-scroll", undefined, { role: "region", "aria-label": "Packet list", tabindex: "0" }), tb = h("table", "st-tab"), tbd = h("tbody"), th = h("thead"), tr = h("tr");
        var det = h("div", "st-det"), hx = h("pre", "st-hex", "", { role: "region", tabindex: "0", "aria-label": "Packet bytes" }), fol = h("div", "st-follow");
        inp.value = st.f || "";
        add(form, lab, inp, go, no);
        ["No.", "Time", "Source", "Destination", "Protocol", "Length", "Info"].forEach(function (x) { tr.appendChild(h("th", "", x, { scope: "col" })); });
        add(tb, add(th, tr), tbd);
        add(main, form, msg, cnt, add(tw, tb), det, hx, fol);
        function sel(n) {
          st.s = String(n); ctx.act(id, "pkt|" + n); ctx.save();
          var p = pk.filter(function (x) { return x.n === n; })[0];
          tbd.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.n === String(n))); });
          clear(det); clear(fol); hx.textContent = "";
          if (!p) return;
          function layer(name, rows) { var d = h("details", "st-layer", undefined, { open: "" }), u = h("ul"); add(d, h("summary", "", name)); rows.forEach(function (r) { u.appendChild(h("li", "", r)); }); return add(d, u); }
          det.appendChild(h("h4", "st-h4", "Packet details"));
          det.appendChild(layer("Frame " + p.n + ": " + p.len + " bytes", ["Time since start: " + p.t.toFixed(3) + " s", "Protocol: " + p.proto]));
          det.appendChild(layer("Internet Protocol", ["Source: " + p.src, "Destination: " + p.dst]));
          if (p.proto !== "ICMP") det.appendChild(layer(isTcp(p) ? "Transmission Control Protocol" : "User Datagram Protocol", ["Source port: " + p.sp, "Destination port: " + p.dp].concat(p.flags ? ["Flags: " + p.flags] : [])));
          if (p.dns) det.appendChild(layer("Domain Name System", ["Query name: " + p.dns.q].concat(p.dns.a ? ["Answer: " + p.dns.a] : [])));
          if (p.http) det.appendChild(layer("Hypertext Transfer Protocol", ["Host: " + p.http.host].concat(p.http.m ? ["Request: " + p.http.m + " " + p.http.uri] : [])));
          if (p.proto === "TLS") det.appendChild(layer("Transport Layer Security", ["Encrypted application data (the content is not readable here)"]));
          hx.textContent = p.pay ? "Payload bytes" + (p.len - 54 > p.pay.length && p.proto !== "TLS" ? " (first " + p.pay.length + " shown)" : "") + "\n" + hexdump(p.pay) : "No payload bytes were captured for this packet.";
          var s = (c.streams || []).filter(function (z) { return z.id === p.stream; })[0];
          if (s) {
            var fb = h("button", "st-btn", "Follow stream: " + s.title, { type: "button" }), out = h("pre", "st-hex", "", { role: "region", tabindex: "0", "aria-label": "Followed stream text" });
            fb.addEventListener("click", function () { out.textContent = s.text; ctx.act(id, "stream|" + s.id); ctx.say("Showing " + s.title); });
            add(fol, fb, out);
          }
        }
        function draw() {
          var f = (st.f || "").trim(), tree = null;
          msg.textContent = "";
          if (f) { var r = fparse(f); if (r.err) msg.textContent = "Filter problem: " + r.err + " Showing every packet."; else tree = r.tree; }
          clear(tbd);
          var shown = pk.filter(function (p) { return !tree || fmatch(tree, p); });
          shown.forEach(function (p) {
            var row = h("tr", "st-r-" + p.proto.toLowerCase()), b = h("button", "st-btn st-no", String(p.n), { type: "button", "aria-pressed": "false", "data-n": String(p.n), "aria-label": "Packet " + p.n });
            b.addEventListener("click", function () { sel(p.n); });
            row.appendChild(add(h("td"), b));
            [p.t.toFixed(3), p.src, p.dst, p.proto, String(p.len), p.info].forEach(function (x) { row.appendChild(h("td", "", x)); });
            tbd.appendChild(row);
          });
          cnt.textContent = "Showing " + shown.length + " of " + pk.length + " packets" + (tree ? " (filtered)" : "") + ".";
          if (st.s) { var b2 = tbd.querySelector("button[data-n=\"" + String(+st.s) + "\"]"); if (b2) b2.setAttribute("aria-pressed", "true"); }
        }
        form.addEventListener("submit", function (e) { e.preventDefault(); st.f = inp.value.slice(0, 120); ctx.act(id, "filter|" + st.f); ctx.save(); draw(); });
        no.addEventListener("click", function () { inp.value = ""; st.f = ""; ctx.save(); draw(); inp.focus(); });
        draw();
        if (st.s && +st.s) sel(+st.s);
        asksUi(ctx, id, c, main);
      }
      setV(st.v === "cv" ? "cv" : "pk");
    }
  };

  /* ---------- edr: Process tree ---------- */
  var edr = {
    title: "Process tree", tab: "Processes",
    valid: function (q, c, ds) {
      if (!c || !str(c.host, 60) || !Array.isArray(c.procs) || c.procs.length < 2 || c.procs.length > 40) return false;
      var seen = {};
      return c.procs.every(function (p) {
        if (!p || !int(p.pid, 1, 99999) || seen[p.pid] || !int(p.ppid, 0, 99999) || !str(p.img, 120) || !str(p.cmd, 400) || !str(p.user, 60) || !hms(p.t)) return false;
        seen[p.pid] = 1;
        return (p.net === undefined || (Array.isArray(p.net) && p.net.length <= 4 && p.net.every(function (x) { return str(x, 120); }))) && (p.files === undefined || (Array.isArray(p.files) && p.files.length <= 4 && p.files.every(function (x) { return str(x, 160); })));
      }) && asksOk(q, c, ds);
    },
    facts: function (q, c, s) { return ["edr:" + s.split("|").join(":").replace(/:$/, "")]; },
    parts: function (q, c, it) { return asksParts(c, it, "edr"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), byPid = {}, kids = {}, roots = [], open = {}, selPid = st.s ? +st.s : 0, vis = [];
      c.procs.forEach(function (p) { byPid[p.pid] = p; });
      c.procs.forEach(function (p) { if (p.ppid && byPid[p.ppid] && p.ppid !== p.pid) (kids[p.ppid] = kids[p.ppid] || []).push(p); else roots.push(p); });
      roots.forEach(function (p) { open[p.pid] = 1; });
      var tree = h("ul", "st-tree", undefined, { role: "tree", "aria-label": "Process tree for " + c.host }), det = h("div", "st-det", undefined, { "aria-live": "polite" }), iso = h("button", "st-btn", "Isolate host", { type: "button" }), isost = h("p", "st-mean", "", { role: "status" });
      function build(list2, level, parent) {
        list2.forEach(function (p) {
          var li = h("li", "st-ti", undefined, { role: "treeitem", "aria-level": String(level), "aria-selected": "false", tabindex: "-1", "data-pid": String(p.pid) }), k = kids[p.pid];
          if (k) li.setAttribute("aria-expanded", String(!!open[p.pid]));
          li.appendChild(h("span", "st-tl", (k ? (open[p.pid] ? "▾ " : "▸ ") : "• ") + p.img + " (PID " + p.pid + ")"));
          parent.appendChild(li);
          if (k && open[p.pid]) { var g = h("ul", "", undefined, { role: "group" }); li.appendChild(g); build(k, level + 1, g); }
        });
      }
      function byId(pid) { return vis.filter(function (x) { return +x.dataset.pid === pid; })[0]; }
      function draw(focusPid) {
        clear(tree); build(roots, 1, tree);
        vis = Array.prototype.slice.call(tree.querySelectorAll("[role=treeitem]"));
        var cur = byId(selPid) || vis[0];
        vis.forEach(function (x) { x.tabIndex = x === cur ? 0 : -1; x.setAttribute("aria-selected", String(selPid > 0 && +x.dataset.pid === selPid)); });
        if (focusPid) { var f = byId(focusPid); if (f) f.focus(); }
      }
      function show(pid) {
        var p = byPid[pid]; if (!p) return;
        selPid = pid; st.s = String(pid); ctx.act(id, "node|" + pid); ctx.save();
        vis.forEach(function (x) { x.setAttribute("aria-selected", String(+x.dataset.pid === pid)); x.tabIndex = +x.dataset.pid === pid ? 0 : -1; });
        clear(det); add(det, h("h4", "st-h4", "Process details"));
        var dl = h("dl", "st-dl"), par = byPid[p.ppid];
        [["Image", p.img], ["Command line", p.cmd], ["User", p.user], ["Started", p.t + " UTC"], ["PID / parent PID", p.pid + " / " + p.ppid + (par ? " (" + par.img + ")" : "")]].forEach(function (r) { add(dl, h("dt", "", r[0]), h("dd", "", r[1])); });
        add(det, dl);
        [["Network events", p.net], ["File events", p.files]].forEach(function (r) {
          add(det, h("h5", "st-h5", r[0]));
          if (r[1] && r[1].length) { var u = h("ul"); r[1].forEach(function (x) { u.appendChild(h("li", "", x)); }); det.appendChild(u); } else det.appendChild(h("p", "st-sub", "None recorded."));
        });
      }
      tree.addEventListener("keydown", function (e) {
        var t = e.target.closest("[role=treeitem]"); if (!t || e.target !== t) return;
        var i = vis.indexOf(t), pid = +t.dataset.pid, to = null, k = kids[pid];
        if (e.key === "ArrowDown") to = vis[i + 1];
        else if (e.key === "ArrowUp") to = vis[i - 1];
        else if (e.key === "Home") to = vis[0];
        else if (e.key === "End") to = vis[vis.length - 1];
        else if (e.key === "ArrowRight") { if (k && !open[pid]) { open[pid] = 1; e.preventDefault(); draw(pid); return; } if (k) to = vis[i + 1]; }
        else if (e.key === "ArrowLeft") {
          if (k && open[pid]) { open[pid] = 0; e.preventDefault(); draw(pid); return; }
          var pp = byPid[pid].ppid; if (pp && byPid[pp] && pp !== pid) to = byId(pp);
        } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(pid); return; }
        if (to) { e.preventDefault(); to.focus(); show(+to.dataset.pid); }
      });
      tree.addEventListener("click", function (e) {
        var t = e.target.closest("[role=treeitem]"); if (!t) return;
        var pid = +t.dataset.pid;
        if (kids[pid] && e.target.closest(".st-tl") === t.firstChild) { open[pid] = !open[pid]; selPid = pid; draw(pid); }
        show(pid);
      });
      iso.setAttribute("data-lk", ""); if (ctx.up()) iso.disabled = true;
      function isoText() { return "Host " + c.host + " is isolated from the network (simulated). Recorded as an action."; }
      iso.addEventListener("click", function () { st.i = "1"; ctx.act(id, "isolate|"); ctx.save(); isost.textContent = isoText(); ctx.say(isoText()); });
      if (st.i) isost.textContent = isoText();
      add(host, h("p", "st-sub", "Endpoint view of " + c.host + ". Tab into the tree, then use the arrow keys to move and Right and Left to open and close a branch."), tree, det, add(h("div", "st-box"), iso, isost));
      draw(0); if (selPid && byPid[selPid]) show(selPid);
      asksUi(ctx, id, c, host);
    }
  };

  /* ---------- chef: Decoder recipe ---------- */
  var ENC = typeof TextEncoder !== "undefined" ? new TextEncoder() : null, DEC8 = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;
  function t8(u) { return DEC8.decode(u); }
  function bad(m) { throw new Error(m); }
  var STEPS = [
    ["b64", "From Base64", function (u) {
      var t = t8(u).replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/"), bin, o, i;
      if (!t || !/^[A-Za-z0-9+/]*={0,2}$/.test(t)) bad("From Base64: this is not valid Base64.");
      while (t.length % 4) t += "=";
      try { bin = atob(t); } catch (e) { bad("From Base64: this is not valid Base64."); }
      o = new Uint8Array(bin.length); for (i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
      return o;
    }],
    ["hex", "From Hex", function (u) {
      var t = t8(u).replace(/0x|\\x/gi, "").replace(/[\s,:]/g, ""), o, i;
      if (!t || t.length % 2 || !/^[0-9a-fA-F]+$/.test(t)) bad("From Hex: expected pairs of hex digits (0-9, a-f).");
      o = new Uint8Array(t.length / 2); for (i = 0; i < o.length; i++) o[i] = parseInt(t.substr(i * 2, 2), 16);
      return o;
    }],
    ["u16", "Decode UTF-16LE", function (u) { return ENC.encode(new TextDecoder("utf-16le").decode(u)); }],
    ["url", "URL decode", function (u) { try { return ENC.encode(decodeURIComponent(t8(u).replace(/\+/g, " "))); } catch (e) { bad("URL decode: not valid percent-encoding."); } }],
    ["r13", "ROT13", function (u) {
      return ENC.encode(t8(u).replace(/[a-zA-Z]/g, function (ch) { var b = ch <= "Z" ? 65 : 97; return String.fromCharCode((ch.charCodeAt(0) - b + 13) % 26 + b); }));
    }],
    ["gz", "Gunzip", function (u, syncOnly) {
      if (syncOnly || typeof DecompressionStream === "undefined" || typeof Blob === "undefined" || !Blob.prototype.stream) bad("Gunzip is not available here (this browser has no DecompressionStream).");
      var rd = new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip")).getReader(), parts = [], n = 0;
      function pump() {
        return rd.read().then(function (r) {
          if (r.done) { var o = new Uint8Array(n), at = 0; parts.forEach(function (x) { o.set(x, at); at += x.length; }); return o; }
          n += r.value.length;
          if (n > 200000) { rd.cancel(); bad("Gunzip: the result is over 200 KB, so it was stopped."); }
          parts.push(r.value); return pump();
        });
      }
      return pump().catch(function (e) { throw new Error(e && /^Gunzip/.test(e.message) ? e.message : "Gunzip: this is not gzip data."); });
    }],
    ["dfg", "Defang", function (u) { return ENC.encode(U.defang(t8(u))); }],
    ["rfg", "Refang", function (u) { return ENC.encode(U.refang(t8(u))); }]
  ];
  function stepOf(k) { return STEPS.filter(function (s) { return s[0] === k; })[0]; }
  function chain(ids, text, syncOnly, cb) {   /* run the recipe; cb(errMessage, outputText) */
    var u, i = 0;
    if (!ENC || !DEC8) return cb("This browser cannot run the decoder.", "");
    u = ENC.encode(String(text).slice(0, 20000));
    (function next() {
      if (i >= ids.length) { var o = t8(u); return cb("", o.length > 20000 ? o.slice(0, 20000) : o); }
      var s = stepOf(ids[i++]), r;
      try { r = s[2](u, syncOnly); } catch (e) { return cb(e.message, ""); }
      if (r && typeof r.then === "function") r.then(function (x) { u = x; next(); }, function (e) { cb(e.message, ""); });
      else { u = r; next(); }
    })();
  }
  function recipeIds(s) { return s ? s.split(",").filter(function (k) { return !!stepOf(k); }).slice(0, 8) : []; }
  var chef = {
    title: "Decoder recipe", tab: "Decoder",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.samples) || c.samples.length < 1 || c.samples.length > 4) return false;
      var seen = {};
      if (!c.samples.every(function (s) { var g = s && /^[a-z0-9]{1,8}$/.test(s.id) && !seen[s.id] && str(s.label, 80) && str(s.text, 3000); if (g) seen[s.id] = 1; return g; })) return false;
      if (c.goals !== undefined && !(Array.isArray(c.goals) && c.goals.length <= 4 && c.goals.every(function (g) { return g && /^[a-z0-9-]{1,24}$/.test(g.fx) && str(g.has, 200); }))) return false;
      return asksOk(q, c, ds);
    },
    facts: function (q, c, s) {
      var a = s.split("|"), out = [];
      if (a[0] === "use") return ["chef:use"];
      if (a[0] === "run") {
        var smp = (c.samples || []).filter(function (x) { return x.id === a[1]; })[0];
        if (smp) chain(recipeIds(a[2]), smp.text, true, function (err, o) { if (!err) (c.goals || []).forEach(function (g) { if (o.toLowerCase().indexOf(g.has.toLowerCase()) >= 0) out.push("chef:got:" + g.fx); }); });
      }
      return out;
    },
    parts: function (q, c, it) { return asksParts(c, it, "chef"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), steps = recipeIds(st.r), seq = 0;
      var inp = h("textarea", "st-ta", undefined, { id: "st-cin", maxlength: "20000", rows: "4", spellcheck: "false" }), pick = h("select", "", undefined, { "aria-label": "Sample input" });
      var load = h("button", "st-btn", "Load sample", { type: "button" }), rec = h("ol", "st-rec", undefined, { "aria-label": "Recipe steps" }), addS = h("select", "", undefined, { "aria-label": "Step to add" });
      var addB = h("button", "st-btn", "Add step", { type: "button" }), out = h("pre", "st-hex", "", { role: "region", tabindex: "0", "aria-label": "Recipe output", "aria-live": "polite" }), err = h("p", "st-err", "", { role: "status" }), note = h("p", "st-sub", "");
      c.samples.forEach(function (s) { pick.appendChild(h("option", "", s.label, { value: s.id })); });
      STEPS.forEach(function (s) { addS.appendChild(h("option", "", s[1], { value: s[0] })); });
      if (typeof DecompressionStream === "undefined") note.textContent = "Note: Gunzip needs a newer browser and is not available in this one.";
      if (st.src) { pick.value = st.src; var s0 = c.samples.filter(function (s) { return s.id === st.src; })[0]; if (s0) inp.value = s0.text; }
      [load, addB, inp, pick, addS].forEach(function (x) { x.setAttribute("data-lk", ""); if (ctx.up()) x.disabled = true; });
      function run() {
        var my = ++seq, ids = steps.slice(), text = inp.value, smp = c.samples.filter(function (s) { return s.id === st.src && s.text === text; })[0];
        chain(ids, text, false, function (e, o) {
          if (my !== seq) return;
          out.textContent = e ? "" : o.replace(/[\u0000-\u0008\u000b-\u001f]/g, "·"); err.textContent = e;
          if (!e && smp && ids.length && (c.goals || []).some(function (g) { return o.toLowerCase().indexOf(g.has.toLowerCase()) >= 0; })) ctx.act(id, "run|" + smp.id + "|" + ids.join(","));
        });
      }
      function drawRec() {
        clear(rec);
        if (!steps.length) rec.appendChild(h("li", "st-sub", "No steps yet. Add one below."));
        steps.forEach(function (k, n) {
          var li = h("li", "st-step"), nm = stepOf(k)[1];
          function btn(label, fn, off) { var b = h("button", "st-btn", label, { type: "button", "aria-label": label + ": " + nm + ", step " + (n + 1) }); b.setAttribute("data-lk", ""); b.disabled = !!off || ctx.up(); b.addEventListener("click", fn); return b; }
          add(li, h("span", "st-sn", nm),
            btn("Up", function () { var t = steps[n - 1]; steps[n - 1] = steps[n]; steps[n] = t; chg(); }, n === 0),
            btn("Down", function () { var t = steps[n + 1]; steps[n + 1] = steps[n]; steps[n] = t; chg(); }, n === steps.length - 1),
            btn("Remove", function () { steps.splice(n, 1); chg(); }));
          rec.appendChild(li);
        });
      }
      function chg() { st.r = steps.join(","); ctx.save(); drawRec(); run(); }
      load.addEventListener("click", function () { var s = c.samples.filter(function (x) { return x.id === pick.value; })[0]; if (s) { inp.value = s.text; st.src = s.id; ctx.save(); run(); } });
      inp.addEventListener("input", function () { if (st.src) { var s = c.samples.filter(function (x) { return x.id === st.src; })[0]; if (!s || s.text !== inp.value) { st.src = ""; ctx.save(); } } run(); });
      addB.addEventListener("click", function () { if (steps.length >= 8) { err.textContent = "A recipe can have up to 8 steps."; return; } steps.push(addS.value); ctx.act(id, "use|1"); chg(); });
      add(host, add(h("div", "st-box"), h("label", "st-sub", "Input (up to 20,000 characters)", { "for": "st-cin" }), inp, add(h("div", "st-bar"), pick, load)),
        add(h("div", "st-box"), h("h4", "st-h4", "Recipe"), rec, add(h("div", "st-bar"), addS, addB), note),
        add(h("div", "st-box"), h("h4", "st-h4", "Output"), err, out));
      asksUi(ctx, id, c, host);
      drawRec(); run();
    }
  };

  /* ---------- styles: no animation or transition anywhere ---------- */
  var CSS = ".st-box{border:1px solid var(--v-line);border-radius:10px;padding:10px;margin-top:10px;display:grid;gap:8px;min-width:0}.st-h4{margin:10px 0 6px;font:600 11px var(--f-ui);letter-spacing:.1em;text-transform:uppercase;color:var(--v-muted)}.st-box>.st-h4{margin-top:0}.st-h5{margin:6px 0 2px;font:600 12px var(--f-ui)}" +
    ".st-sub{margin:0;font:400 12px/1.5 var(--f-ui);color:var(--v-muted);overflow-wrap:anywhere}.st-mean{margin:6px 0 0;font:500 12.5px/1.5 var(--f-ui);min-height:1.2em}.st-err{margin:6px 0 0;font:600 12.5px var(--f-ui);color:#ff8a7a}" +
    ".st-btn{min-height:44px;min-width:44px;padding:0 12px;border:1px solid var(--v-line);border-radius:8px;background:none;color:inherit;font:600 12.5px var(--f-ui);cursor:pointer}.st-btn[aria-pressed=true],.st-btn[aria-expanded=true]{border-color:var(--v-accent);background:color-mix(in srgb,var(--v-accent) 16%,transparent)}.st-btn:disabled{opacity:.45;cursor:default}" +
    ".st-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.st-bar select{flex:1 1 140px}.st-scroll{overflow:auto;max-height:280px;border:1px solid var(--v-line);border-radius:8px}" +
    ".st-mail{display:grid;gap:10px;min-width:0}.st-list,.st-hdrs,.st-links{list-style:none;margin:0;padding:0;display:grid;gap:6px}.st-row,.st-hd{display:block;width:100%;min-height:44px;text-align:left;border:1px solid var(--v-line);border-radius:8px;background:none;color:inherit;padding:6px 10px;font:400 12.5px/1.45 var(--f-ui);cursor:pointer;overflow-wrap:anywhere}" +
    ".st-row[aria-pressed=true],.st-hd[aria-pressed=true]{border-color:var(--v-accent);background:color-mix(in srgb,var(--v-accent) 16%,transparent)}.st-row b{display:block}.st-hd{font:400 11.5px/1.5 var(--f-mono)}.st-mailcard{border:1px solid var(--v-line);border-radius:10px;padding:10px;display:grid;gap:6px;font:400 13px/1.55 var(--f-ui)}.st-mailcard p{margin:0;overflow-wrap:anywhere}" +
    ".st-tgt{font:400 12px var(--f-mono);overflow-wrap:anywhere;display:block;margin-top:4px}.st-tgt[hidden]{display:none}.st-links li{display:grid;gap:4px}.st-att{display:grid;gap:6px;border-top:1px dashed var(--v-line);padding-top:8px}" +
    ".st-tab{border-collapse:collapse;width:100%;font:400 11.5px/1.5 var(--f-mono)}.st-tab caption{text-align:left;padding:6px 8px}.st-tab th,.st-tab td{padding:4px 8px;border-bottom:1px solid var(--v-line);text-align:left;vertical-align:top;overflow-wrap:anywhere}.st-tab th{position:sticky;top:0;background:var(--v-bg,#0f1318);font-weight:600}.st-no{padding:0 6px}" +
    ".st-r-tcp{background:color-mix(in srgb,#5fb3ff 12%,transparent)}.st-r-udp{background:color-mix(in srgb,#e6b422 12%,transparent)}.st-r-dns{background:color-mix(in srgb,#2dd4bf 12%,transparent)}.st-r-http{background:color-mix(in srgb,#7be0a2 14%,transparent)}.st-r-tls{background:color-mix(in srgb,#b794f6 14%,transparent)}.st-r-icmp{background:color-mix(in srgb,#ff8a7a 14%,transparent)}" +
    ".st-filter{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px 8px;align-items:center}.st-filter label{grid-column:1/-1}.st-filter input,.st-ask input,.st-ask select,.st-bar select,.st-ta{min-height:44px;width:100%;box-sizing:border-box;border:1px solid var(--v-line);border-radius:8px;background:transparent;color:inherit;padding:0 10px;font:400 13px var(--f-mono)}.st-ta{padding:8px 10px;min-height:84px}" +
    ".st-layer{margin:4px 0;font:400 12px/1.5 var(--f-mono)}.st-layer summary{cursor:pointer;min-height:24px;font-weight:600}.st-layer ul{margin:2px 0 0;padding-left:18px}.st-hex{margin:0;padding:8px;border:1px solid var(--v-line);border-radius:8px;background:#0a0d11;color:#d6dbe2;font:400 11.5px/1.5 var(--f-mono);overflow:auto;max-height:220px;white-space:pre-wrap;overflow-wrap:anywhere}.st-follow{display:grid;gap:6px;margin-top:8px}" +
    ".st-tree,.st-tree ul{list-style:none;margin:0;padding:0}.st-tree ul{padding-left:18px}.st-ti{outline-offset:-2px}.st-tl{display:flex;align-items:center;min-height:44px;padding:0 8px;font:500 12.5px/1.5 var(--f-mono);overflow-wrap:anywhere;cursor:pointer}.st-ti[aria-selected=true]>.st-tl{background:color-mix(in srgb,var(--v-accent) 16%,transparent);border-radius:6px}" +
    ".st-dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 10px;margin:0;font:400 12.5px/1.5 var(--f-ui)}.st-dl dt{font-weight:600}.st-dl dd{margin:0;overflow-wrap:anywhere;font-family:var(--f-mono)}.st-det ul{margin:0;padding-left:18px;font:400 12px/1.5 var(--f-mono);overflow-wrap:anywhere}" +
    ".st-rec{margin:0;padding-left:22px;display:grid;gap:6px}.st-step{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.st-sn{font:600 12.5px var(--f-ui);min-width:120px}.st-asks{display:grid;gap:10px}.st-ask{display:grid;gap:4px;font:600 12px var(--f-ui)}" +
    "@media (max-width:420px){.st-filter{grid-template-columns:1fr}.st-dl{grid-template-columns:1fr}.st-sn{min-width:0;flex:1 0 100%}}@media (pointer:coarse),(max-width:640px){.st-filter input,.st-ask input,.st-ask select,.st-bar select,.st-ta{font-size:16px}}";
  var sty = document.createElement("style"); sty.id = "socsim-tools-css"; sty.textContent = CSS; document.head.appendChild(sty);

  S.addPane("mail", mail); S.addPane("pcap", pcap); S.addPane("edr", edr); S.addPane("chef", chef);
  S.tools = { parseFilter: fparse, matchFilter: fmatch, chain: chain };
})();
