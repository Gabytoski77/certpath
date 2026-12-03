/* MyNextCert SOC Simulator tool screens v1 (our own code, not a third-party library).
   Loaded by the practice-exam code only when a "socsim" scenario lists a pane that vendor/socsim.js does not have built in
   (q.panes). It adds twenty-one screens through SOCSIM.addPane(id, {title, tab, valid, render, facts, parts}):
     mail  "Phishing inbox"   inbox, a rendered email, its raw headers (click one for a one-line meaning), defanged links, an attachment hash
     pcap  "Packet viewer"    packet list, detail tree, hex bytes, follow-stream text, a display-filter subset and a Conversations view
     edr   "Process tree"     a keyboard-friendly tree of processes with their network and file events, and an "Isolate host" button
     chef  "Decoder recipe"   chain decoders (Base64, hex, UTF-16LE, URL, ROT13, gunzip, defang, refang) and read the output
   v2.105 adds:
     evtx    "Event log viewer"     Windows Security / Sysmon events: filter by ID, field and time, group by a field, friendly + XML view
     authlog "Linux log shell"      auth.log with a read-only cat | grep | awk | cut | sort | uniq | head | tail | wc pipeline, plus last / lastb
     weblog  "Web log + WAF console" access log filters, URL decoding, response-size comparison and the WAF's block / log events
     kql     "Discover-style SIEM"  a second SIEM look over q.events with a KQL-like search, top values per field and a histogram
     fw      "Firewall dashboard"   top talkers, connection table with filter chips, and a block-rule editor that can be graded
   v2.106 adds task screens, and "click the evidence" questions (an ask with a line: click the word that proves it):
     chat    "Chat with the user"   pick questions to ask the person who reported it; some must be asked, some never
     cont    "Containment console"  apply containment actions; each is final and shows its effect on the business
     att     "ATT&CK map"           mark the techniques you found evidence for on a tactic grid
     tl      "Timeline builder"     put the attack steps in the order they happened (v2.107: and leave out steps that aren't part of it)
   v2.107 adds:
     out     "Final output"         the case's deliverable: a block list (indicators to block, and ones not to) or a pick list (handover, manager summary)
     hunt    "Hunt notebook"        a threat hunt with no alert: a hypothesis, what to look for, and graded findings
   v2.108 adds Tier 2 screens:
     fleet   "Fleet EDR"            process events from every host: search the whole fleet, see on how many hosts a program ran
     signin  "Sign-in logs"         cloud sign-ins (user, IP, country, app, result, MFA, managed device) and every MFA prompt
     art     "Forensic artifacts"   a triage collection per host (tasks, services, Run keys, LSASS access, recent programs); mark what doesn't belong
   v2.109 adds:
     dlp     "DLP console"          every read, upload, export, mail, print and copy: filter by who and what, a bar chart over time and totals
     audit   "Audit log console"    an app or cloud audit trail with each role's allowed actions; filter to actions outside the user's role
     board   "Case board"           sort the shift's alerts into cases, and mark the one to work first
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
    if (!Array.isArray(c.asks) || c.asks.length > 3) return false;
    var seen = {};
    return c.asks.every(function (a) {
      if (!a || !/^[a-z0-9]{1,8}$/.test(a.id) || seen[a.id] || !str(a.t, 200) || !U.pw(q, a, ds)) return false;
      seen[a.id] = 1;
      var an = list(a.ans);
      if (!an.length || an.length > 4 || !an.every(function (x) { return str(x, 120); })) return false;
      if (a.line !== undefined) {   /* v2.106 "click the evidence": the answer is the index of a word in the line */
        if (!str(a.line, 300) || a.opts !== undefined) return false;
        var tk = a.line.split(" ");
        return tk.length <= 40 && an.every(function (x) { return /^\d{1,2}$/.test(x) && +x < tk.length && tk[+x] !== ""; });
      }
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
      if (a.line) {   /* the line as a row of words to click */
        var box = h("div", "st-ask"), row = h("div", "st-toks", undefined, { role: "group", "aria-label": a.t, id: "st-ask-" + id + "-" + a.id });
        add(box, h("span", "", a.t), row);
        a.line.split(" ").forEach(function (w, n) {
          if (w === "") return;
          var b = h("button", "st-tok", w, { type: "button", "aria-pressed": String(cur === String(n)), "data-n": String(n), "data-lk": "" });
          if (ctx.up()) b.disabled = true;
          b.addEventListener("click", function () { st[a.id] = String(n); ctx.save(); row.querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); }); });
          row.appendChild(b);
        });
        f.appendChild(box);
        return;
      }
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
      function lab(x) { if (a.line) return "\u201c" + (a.line.split(" ")[+x] || x) + "\u201d"; var o = a.opts && a.opts.filter(function (z) { return z[0] === x; })[0]; return o ? o[1] : x; }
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
          var ul = h("ul", "st-lks", undefined, { "aria-label": "Links in this email" });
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

  /* ======== v2.105: five more screens ======== */
  /* shared: a scrolling table; cols = header names, rows = [{cells:[...], btn: label or "", on: fn, cls}] */
  function grid(label, cols, rows) {
    var w = h("div", "st-scroll", undefined, { role: "region", "aria-label": label, tabindex: "0" }), tb = h("table", "st-tab"), th = h("thead"), tr = h("tr"), bd = h("tbody");
    cols.forEach(function (x) { tr.appendChild(h("th", "", x, { scope: "col" })); });
    rows.forEach(function (r) {
      var row = h("tr", r.cls || "");
      r.cells.forEach(function (x, i) {
        var td = h("td");
        if (i === 0 && r.on) { var b = h("button", "st-btn st-no", String(x), { type: "button", "aria-pressed": String(!!r.sel), "aria-label": r.btn || String(x) }); b.addEventListener("click", r.on); td.appendChild(b); } else td.textContent = String(x);
        row.appendChild(td);
      });
      bd.appendChild(row);
    });
    return add(w, add(tb, add(th, tr), bd));
  }
  function low(s) { return String(s).toLowerCase(); }
  function has1(hay, needle) { return low(hay).indexOf(low(needle)) >= 0; }
  function wild(pat, s) {   /* case-insensitive * wildcard, by hand (no RegExp from input) */
    var p = low(pat).split("*"), t = low(s), i = 0, k;
    if (p.length === 1) return t === p[0];
    if (t.slice(0, p[0].length) !== p[0]) return false;
    i = p[0].length;
    for (k = 1; k < p.length - 1; k++) { var at = t.indexOf(p[k], i); if (at < 0) return false; i = at + p[k].length; }
    var last = p[p.length - 1];
    return t.length - i >= last.length && t.slice(t.length - last.length) === last;
  }
  function fxOf(x) { return x && x.fx !== undefined ? list(x.fx) : []; }
  function fxOk(x) { return x.fx === undefined || (Array.isArray(x.fx) ? x.fx.length <= 4 && x.fx.every(function (f) { return /^[a-z0-9_:.]{1,40}$/.test(f); }) : /^[a-z0-9_:.]{1,40}$/.test(x.fx)); }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2); }
  function pickSel(opts, cur, label, idv) {
    var s = h("select", "", undefined, { "aria-label": label, id: idv });
    opts.forEach(function (o) { var op = h("option", "", o[1], { value: o[0] }); if (o[0] === cur) op.selected = true; s.appendChild(op); });
    return s;
  }
  function txt(idv, val, ph, max) { var i = h("input", "", undefined, { id: idv, type: "text", maxlength: String(max || 60), spellcheck: "false", autocapitalize: "off", placeholder: ph || "" }); i.value = val || ""; return i; }

  /* ---------- evtx: Event log viewer (Windows Security + Sysmon) ---------- */
  var EVL = ["Information", "Audit Success", "Audit Failure", "Warning", "Error"], EVSRC = ["Security", "System", "Sysmon"];
  var EVCHEAT = "Common IDs: 4624 logon worked · 4625 logon failed · 4648 logon with typed credentials · 4672 admin rights given · 4688 new process · 4720 account created · 4732 added to a group · 4740 account locked out · 7045 new service · 1102 log cleared · Sysmon 1 process, 3 network, 11 file created, 13 registry value.";
  function evIds(s) {   /* "4625, 4624" -> [4625, 4624], or { err } */
    var out = [], bad2 = "";
    String(s).split(/[\s,]+/).filter(Boolean).forEach(function (x) { if (/^\d{1,5}$/.test(x) && out.length < 8) { if (out.indexOf(+x) < 0) out.push(+x); } else bad2 = x; });
    return bad2 ? { err: "\"" + bad2.slice(0, 20) + "\" is not an event ID. Use numbers like 4625, 4624." } : { ids: out };
  }
  function evKeys(c) { var k = []; c.evs.forEach(function (e) { Object.keys(e.f).forEach(function (x) { if (k.indexOf(x) < 0) k.push(x); }); }); return k; }
  function evVal(e, k) { return k === "EventID" ? String(e.id) : k === "Computer" ? e.pc : e.f[k] === undefined ? "" : e.f[k]; }
  function evFilter(c, st) {
    var r = evIds(st.ids || ""), ids = r.ids || [], fk = st.fk || "", fv = (st.fv || "").trim(), a = st.a || "", b = st.b || "";
    return c.evs.filter(function (e) {
      if (ids.length && ids.indexOf(e.id) < 0) return false;
      if (fk && fv && !has1(evVal(e, fk), fv)) return false;
      var m = e.t.slice(0, 5);
      return (!a || m >= a) && (!b || m <= b);
    }).sort(function (x, y) { return x.t < y.t ? -1 : x.t > y.t ? 1 : x.n - y.n; });
  }
  var evtx = {
    title: "Event log viewer", tab: "Event logs",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.evs) || c.evs.length < 3 || c.evs.length > 200) return false;
      var seen = {};
      return c.evs.every(function (e) {
        if (!e || !int(e.n, 1, 99999) || seen[e.n] || !hms(e.t) || !int(e.id, 1, 65535) || EVL.indexOf(e.lvl) < 0 || EVSRC.indexOf(e.src) < 0 || !str(e.pc, 60) || !str(e.msg, 300) || !e.f || typeof e.f !== "object" || Array.isArray(e.f) || !fxOk(e)) return false;
        seen[e.n] = 1;
        var ks = Object.keys(e.f);
        return ks.length >= 1 && ks.length <= 10 && ks.every(function (k) { return /^[A-Za-z]{2,24}$/.test(k) && str(e.f[k], 160); });
      }) && asksOk(q, c, ds);
    },
    facts: function (q, c, s) {
      var a = s.split("|"), out = [];
      if (a[0] === "filter") { var r = evIds(a[1] || ""); if (r.err) return []; out.push("evtx:filter"); (r.ids || []).forEach(function (x) { out.push("evtx:id:" + x); }); if (a[2] && a[3]) out.push("evtx:field:" + low(a[2])); }
      else if (a[0] === "group") out.push("evtx:group:" + low(a[1] || ""));
      else if (a[0] === "ev") { out.push("evtx:ev:" + a[1]); var e = c.evs.filter(function (x) { return String(x.n) === a[1]; })[0]; if (e) out = out.concat(fxOf(e)); }
      else if (a[0] === "xml") out.push("evtx:xml");
      return out;
    },
    parts: function (q, c, it) { return asksParts(c, it, "evtx"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), keys = evKeys(c), main = h("div"), det = h("div", "st-det", undefined, { "aria-live": "polite" });
      var form = h("form", "st-evf", undefined, { autocomplete: "off", "aria-label": "Filter events" });
      var iIds = txt("st-ev-ids", st.ids, "4625, 4624", 40), sK = pickSel([["", "Any field"]].concat(keys.map(function (k) { return [k, k]; })), st.fk || "", "Field", "st-ev-fk"), iV = txt("st-ev-fv", st.fv, "contains...", 60);
      var iA = txt("st-ev-a", st.a, "HH:MM", 5), iB = txt("st-ev-b", st.b, "HH:MM", 5), go = h("button", "st-btn", "Apply", { type: "submit" }), no = h("button", "st-btn", "Clear", { type: "button" });
      var msg = h("p", "st-err", "", { role: "alert" }), cnt = h("p", "st-sub", "", { role: "status" });
      function lab(t, el2) { var l = h("label", "st-ask"); add(l, h("span", "", t)); l.appendChild(el2); return l; }
      add(form, lab("Event IDs", iIds), lab("Field", sK), lab("Value", iV), lab("From (UTC)", iA), lab("To (UTC)", iB), add(h("div", "st-bar"), go, no));
      var gSel = pickSel([["", "Choose a field..."], ["EventID", "EventID"], ["Computer", "Computer"]].concat(keys.map(function (k) { return [k, k]; })), st.g || "", "Group by field", "st-ev-g"), gBox = h("div");
      gSel.addEventListener("change", function () { st.g = gSel.value; if (st.g) ctx.act(id, "group|" + st.g); ctx.save(); drawGroup(); });
      add(host, h("p", "st-sub", "Windows event logs from " + c.evs[0].pc + " and other computers. Filter by event ID, a field or a time window, then open an event. All times are UTC."), h("p", "st-sub st-cheat", EVCHEAT), form, msg, cnt, main,
        add(h("div", "st-box"), h("h4", "st-h4", "Group by field (counts the filtered events)"), lab("Field to count", gSel), gBox), det);
      function shown() { return evFilter(c, st); }
      function drawGroup() {
        clear(gBox); if (!st.g) return;
        var m = {}, ord = [];
        shown().forEach(function (e) { var v = evVal(e, st.g) || "(empty)"; if (!has(m, v)) { m[v] = 0; ord.push(v); } m[v]++; });
        ord.sort(function (x, y) { return m[y] - m[x] || (x < y ? -1 : 1); });
        gBox.appendChild(ord.length ? grid("Counts by " + st.g, [st.g, "Events"], ord.slice(0, 40).map(function (v) { return { cells: [v, m[v]] }; })) : h("p", "st-sub", "No events match the filter."));
      }
      function open(e) {
        st.s = String(e.n); ctx.act(id, "ev|" + e.n); ctx.save(); draw();
        clear(det);
        add(det, h("h4", "st-h4", "Event " + e.id + " · " + e.lvl + " · record " + e.n), h("p", "st-mean", e.msg));
        var dl = h("dl", "st-dl");
        [["Time", ctx.q.day + " " + e.t + " UTC"], ["Log", e.src], ["Computer", e.pc]].concat(Object.keys(e.f).map(function (k) { return [k, e.f[k]]; })).forEach(function (r) { add(dl, h("dt", "", r[0]), h("dd", "", r[1])); });
        var xb = h("button", "st-btn", "Show XML view", { type: "button", "aria-expanded": "false" }), xp = h("pre", "st-hex", "", { role: "region", tabindex: "0", "aria-label": "Event XML" });
        xp.hidden = true;
        xb.addEventListener("click", function () {
          var o = xp.hidden; xp.hidden = !o; xb.setAttribute("aria-expanded", String(o)); xb.textContent = o ? "Hide XML view" : "Show XML view";
          if (o) { ctx.act(id, "xml|"); xp.textContent = "<Event>\n  <System>\n    <EventID>" + e.id + "</EventID>\n    <TimeCreated SystemTime=\"" + ctx.q.day + "T" + e.t + "Z\"/>\n    <EventRecordID>" + e.n + "</EventRecordID>\n    <Channel>" + (e.src === "Sysmon" ? "Microsoft-Windows-Sysmon/Operational" : e.src) + "</Channel>\n    <Computer>" + e.pc + "</Computer>\n  </System>\n  <EventData>\n" + Object.keys(e.f).map(function (k) { return "    <Data Name=\"" + k + "\">" + e.f[k] + "</Data>"; }).join("\n") + "\n  </EventData>\n</Event>"; }
        });
        add(det, dl, xb, xp);
      }
      function draw() {
        var list2 = shown();
        clear(main);
        main.appendChild(grid("Events", ["Record", "Time", "Event ID", "Level", "Log", "Computer", "Summary"], list2.slice(0, 200).map(function (e) {
          return { cells: [e.n, e.t, e.id, e.lvl, e.src, e.pc, e.msg.length > 90 ? e.msg.slice(0, 88) + "…" : e.msg], btn: "Open event record " + e.n, sel: st.s === String(e.n), on: function () { open(e); }, cls: e.lvl === "Audit Failure" ? "st-r-fail" : "" };
        })));
        cnt.textContent = "Showing " + list2.length + " of " + c.evs.length + " events.";
        drawGroup();
      }
      form.addEventListener("submit", function (e) {
        e.preventDefault(); msg.textContent = "";
        var r = evIds(iIds.value), a = iA.value.trim(), b = iB.value.trim();
        if (r.err) { msg.textContent = r.err; return; }
        if ((a && !/^([01]\d|2[0-3]):[0-5]\d$/.test(a)) || (b && !/^([01]\d|2[0-3]):[0-5]\d$/.test(b))) { msg.textContent = "Times look like 14:05 (24-hour, UTC)."; return; }
        st.ids = (r.ids || []).join(","); st.fk = sK.value; st.fv = iV.value.slice(0, 60); st.a = a; st.b = b;
        ctx.act(id, "filter|" + st.ids + "|" + st.fk + "|" + st.fv.trim().slice(0, 60)); ctx.save(); draw();
      });
      no.addEventListener("click", function () { st.ids = st.fk = st.fv = st.a = st.b = ""; iIds.value = iV.value = iA.value = iB.value = ""; sK.value = ""; msg.textContent = ""; ctx.save(); draw(); iIds.focus(); });
      draw();
      var se = st.s && c.evs.filter(function (x) { return String(x.n) === st.s; })[0]; if (se) open(se);
      asksUi(ctx, id, c, host);
    }
  };

  /* ---------- authlog: Linux log shell (a small grep/awk/sort/uniq pipeline over auth.log) ---------- */
  function shTok(s) {   /* words, '...' and "..." strings, and | ; by hand */
    var out = [], i = 0, cur = "", inw = false, ch, qch;
    while (i < s.length) {
      ch = s.charAt(i);
      if (ch === "'" || ch === "\"") { qch = ch; var j = s.indexOf(qch, i + 1); if (j < 0) return { err: "A quote is not closed." }; cur += s.slice(i + 1, j); inw = true; i = j + 1; continue; }
      if (ch === "|") { if (inw) { out.push(cur); cur = ""; inw = false; } out.push({ pipe: 1 }); i++; continue; }
      if (ch === " " || ch === "\t") { if (inw) { out.push(cur); cur = ""; inw = false; } i++; continue; }
      if (";&><`".indexOf(ch) >= 0) return { err: "Only pipes (|) are supported here, not " + ch + "." };
      cur += ch; inw = true; i++;
    }
    if (inw) out.push(cur);
    var st = [[]];
    out.forEach(function (t) { if (t && t.pipe) st.push([]); else st[st.length - 1].push(t); });
    if (st.some(function (x) { return !x.length; })) return { err: "Something is missing next to a pipe (|)." };
    return { stages: st };
  }
  function fields(line, sep) {
    if (sep) return line.split(sep);
    return line.split(" ").filter(function (x) { return x !== ""; });
  }
  function awkProg(prog) {   /* only {print ...}: $N, $NF, $(NF-k), $0, separated by commas */
    var m = /^\{\s*print\s+(.+?)\s*\}$/.exec(prog.trim());
    if (!m) return { err: "awk here only knows '{print $N}' (with $NF, $(NF-1) and commas)." };
    var items = m[1].split(","), out = [];
    for (var i = 0; i < items.length; i++) {
      var parts = items[i].trim().split(/\s+/), grp = [];
      for (var j = 0; j < parts.length; j++) {
        var x = parts[j], k;
        if ((k = /^\$(\d{1,2})$/.exec(x))) grp.push({ n: +k[1] });
        else if (x === "$NF") grp.push({ nf: 0 });
        else if ((k = /^\$\(NF-(\d{1,2})\)$/.exec(x))) grp.push({ nf: +k[1] });
        else return { err: "awk can't print " + x.slice(0, 20) + " here. Use $1, $NF or $(NF-2)." };
      }
      out.push(grp);
    }
    return { items: out };
  }
  function shRun(c, cmd) {
    var t = shTok(cmd);
    if (t.err) return { err: t.err };
    var lines = null, facts = ["authlog:run"], file = c.file || "/var/log/auth.log", base = file.split("/").pop();
    function isFile(a) { return a === file || a === base; }
    for (var si = 0; si < t.stages.length; si++) {
      var a = t.stages[si], name = a[0], args = a.slice(1), fileArg = args.length && isFile(args[args.length - 1]);
      if (fileArg) args = args.slice(0, -1);
      if (args.some(function (x) { return x.charAt(0) === "/" || x.indexOf("/var/") === 0; })) return { err: "Only " + file + " is in this view." };
      if (["cat", "grep", "awk", "cut", "sort", "uniq", "head", "tail", "wc", "last", "lastb"].indexOf(name) < 0) return { err: "\"" + name.slice(0, 20) + "\" isn't in this log shell. Use grep, awk, cut, sort, uniq, head, tail or wc (and cat, last or lastb first)." };
      if (si === 0) {
        if (name === "last" || name === "lastb") {
          if (!c[name]) return { err: name + " has no data in this scenario." };
          lines = c[name].split("\n"); facts.push("authlog:" + name);
          continue;
        }
        if (name !== "cat" && !fileArg) return { err: "Start with cat " + file + ", or give the file name at the end (for example grep Failed " + file + ")." };
        lines = c.lines.slice();
        if (name === "cat") { if (args.length) return { err: "cat here only takes the file name." }; continue; }
      } else if (fileArg) return { err: "Only the first command reads the file; later ones read the pipe." };
      if (name === "grep") {
        var fl = { i: 0, v: 0, c: 0 }, pat = null;
        for (var gi = 0; gi < args.length; gi++) {
          var g = args[gi];
          if (g.charAt(0) === "-" && g.length > 1 && pat === null) { for (var gj = 1; gj < g.length; gj++) { var o = g.charAt(gj); if (o === "F") continue; if (!has(fl, o)) return { err: "grep here knows -i, -v and -c (fixed text only, no patterns)." }; fl[o] = 1; } }
          else if (pat === null) pat = g; else return { err: "grep takes one search text. Put spaces inside quotes." };
        }
        if (pat === null || pat === "") return { err: "grep needs something to search for." };
        lines = lines.filter(function (l) { var hit = fl.i ? has1(l, pat) : l.indexOf(pat) >= 0; return fl.v ? !hit : hit; });
        if (!fl.v) (c.find || []).forEach(function (f) { if (has1(pat, f[1])) facts.push("authlog:" + f[0]); });
        if (fl.c) lines = [String(lines.length)];
      } else if (name === "awk") {
        var sep = null, prog = null;
        for (var ai = 0; ai < args.length; ai++) {
          var x = args[ai];
          if (x === "-F") { sep = args[++ai]; if (!sep) return { err: "-F needs a separator, like -F:" }; }
          else if (x.slice(0, 2) === "-F") sep = x.slice(2);
          else if (prog === null) prog = x; else return { err: "awk takes one program in quotes, like '{print $11}'." };
        }
        var pr = awkProg(prog || "");
        if (pr.err) return { err: pr.err };
        lines = lines.map(function (l) {
          var fs = fields(l, sep);
          return pr.items.map(function (grp) { return grp.map(function (it) { if (it.n === 0) return l; var ix = it.n !== undefined ? it.n - 1 : fs.length - 1 - it.nf; return ix >= 0 && ix < fs.length ? fs[ix] : ""; }).join(""); }).join(" ");
        });
      } else if (name === "cut") {
        var d = "\t", fsp = null;
        for (var ci = 0; ci < args.length; ci++) {
          var y = args[ci];
          if (y === "-d") d = args[++ci]; else if (y.slice(0, 2) === "-d") d = y.slice(2);
          else if (y === "-f") fsp = args[++ci]; else if (y.slice(0, 2) === "-f") fsp = y.slice(2);
          else return { err: "cut here knows -d (one character) and -f (like 2, 1,3 or 2-4)." };
        }
        if (!d || d.length !== 1 || !fsp || !/^\d{1,2}(-\d{1,2})?(,\d{1,2}(-\d{1,2})?)*$/.test(fsp)) return { err: "cut needs -d with one character and -f like 2, 1,3 or 2-4." };
        var want = [];
        fsp.split(",").forEach(function (r) { var b = r.split("-"), lo = +b[0], hi = b.length > 1 ? +b[1] : lo; for (var n = lo; n <= hi && n <= 40; n++) if (n > 0 && want.indexOf(n) < 0) want.push(n); });
        want.sort(function (p, q2) { return p - q2; });
        lines = lines.map(function (l) { var fs = l.split(d); return want.filter(function (n) { return n <= fs.length; }).map(function (n) { return fs[n - 1]; }).join(d); });
      } else if (name === "sort") {
        var so = { n: 0, r: 0, u: 0 };
        for (var oi = 0; oi < args.length; oi++) { var z = args[oi]; if (z.charAt(0) !== "-" || z.length < 2) return { err: "sort here knows -n, -r and -u." }; for (var zj = 1; zj < z.length; zj++) { if (!has(so, z.charAt(zj))) return { err: "sort here knows -n, -r and -u." }; so[z.charAt(zj)] = 1; } }
        var num = function (l) { var m2 = /^\s*(-?\d+)/.exec(l); return m2 ? +m2[1] : 0; };
        lines = lines.slice().sort(function (p, q2) { var v = so.n ? num(p) - num(q2) : 0; if (!v) v = p < q2 ? -1 : p > q2 ? 1 : 0; return so.r ? -v : v; });
        if (so.u) lines = lines.filter(function (l, n) { return n === 0 || l !== lines[n - 1]; });
      } else if (name === "uniq") {
        if (args.length > 1 || (args.length && args[0] !== "-c")) return { err: "uniq here knows -c (count)." };
        var outU = [], prev = null, k2 = 0;
        lines.forEach(function (l) { if (l === prev) k2++; else { if (prev !== null) outU.push([k2, prev]); prev = l; k2 = 1; } });
        if (prev !== null) outU.push([k2, prev]);
        lines = outU.map(function (r) { return args.length ? ("      " + r[0]).slice(-7) + " " + r[1] : r[1]; });
        if (args.length) facts.push("authlog:uniq");
      } else if (name === "head" || name === "tail") {
        var n2 = 10;
        if (args.length === 2 && args[0] === "-n" && /^\d{1,3}$/.test(args[1])) n2 = +args[1];
        else if (args.length === 1 && /^-\d{1,3}$/.test(args[0])) n2 = +args[0].slice(1);
        else if (args.length === 1 && /^-n\d{1,3}$/.test(args[0])) n2 = +args[0].slice(2);
        else if (args.length) return { err: name + " here knows -n 5 (or -5)." };
        lines = name === "head" ? lines.slice(0, n2) : lines.slice(Math.max(0, lines.length - n2));
      } else if (name === "wc") {
        if (args.length !== 1 || args[0] !== "-l") return { err: "wc here knows -l (count lines)." };
        lines = [String(lines.length)];
      } else return { err: "\"" + name.slice(0, 20) + "\" isn't in this log shell. Use grep, awk, cut, sort, uniq, head, tail or wc (and cat, last or lastb first)." };
    }
    return { out: lines, facts: facts };
  }
  function hiLine(l) {   /* a log line with the useful words marked */
    var p = h("div", "st-ll");
    l.split(" ").forEach(function (w, i) {
      if (i) p.appendChild(document.createTextNode(" "));
      var cls = w === "Failed" || w === "invalid" || w === "Invalid" ? "st-w-bad" : w === "Accepted" ? "st-w-ok" : ipOk(w) ? "st-w-ip" : i < 3 ? "st-w-ts" : "";
      p.appendChild(cls ? h("span", cls, w) : document.createTextNode(w));
    });
    return p;
  }
  var authlog = {
    title: "Linux log shell", tab: "auth.log",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.lines) || c.lines.length < 3 || c.lines.length > 400 || !c.lines.every(function (l) { return str(l, 240); })) return false;
      if (c.file !== undefined && !(str(c.file, 60) && c.file.charAt(0) === "/")) return false;
      if ((c.last !== undefined && !str(c.last, 2000)) || (c.lastb !== undefined && !str(c.lastb, 4000))) return false;
      if (c.find !== undefined && !(Array.isArray(c.find) && c.find.length <= 8 && c.find.every(function (f) { return Array.isArray(f) && f.length === 2 && /^[a-z0-9_]{1,16}$/.test(f[0]) && str(f[1], 40); }))) return false;
      return asksOk(q, c, ds);
    },
    facts: function (q, c, s) { if (s.slice(0, 4) !== "run|") return []; var r = shRun(c, s.slice(4)); return r.err ? [] : r.facts; },
    parts: function (q, c, it) { return asksParts(c, it, "authlog"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), file = c.file || "/var/log/auth.log";
      var form = h("form", "st-filter", undefined, { autocomplete: "off" }), lab = h("label", "st-sub", "analyst@soc:~$ (a log shell: cat, grep, awk, cut, sort, uniq, head, tail, wc, last, lastb, and pipes)", { "for": "st-sh" });
      var inp = h("input", "", undefined, { id: "st-sh", type: "text", maxlength: "120", spellcheck: "false", autocapitalize: "off", autocomplete: "off", placeholder: "grep Failed " + file + " | wc -l" });
      var go = h("button", "st-btn", "Run", { type: "submit" }), msg = h("p", "st-err", "", { role: "alert" }), out = h("pre", "st-hex st-sho", "", { role: "region", tabindex: "0", "aria-label": "Shell output", "aria-live": "polite" });
      var rawB = h("button", "st-btn", "Show the raw log (" + c.lines.length + " lines)", { type: "button", "aria-expanded": "false" }), raw = h("div", "st-scroll st-raw", undefined, { role: "region", "aria-label": "Raw " + file, tabindex: "0" });
      raw.hidden = true;
      rawB.addEventListener("click", function () { var o = raw.hidden; raw.hidden = !o; rawB.setAttribute("aria-expanded", String(o)); if (o && !raw.firstChild) c.lines.forEach(function (l) { raw.appendChild(hiLine(l)); }); });
      add(form, lab, inp, go);
      add(host, h("p", "st-sub", "This shell only reads " + file + " (and last / lastb). Nothing here can change the server."), form, msg, out, add(h("div", "st-box"), rawB, raw));
      function show(cmd) {
        var r = shRun(c, cmd);
        msg.textContent = r.err ? r.err : "";
        if (r.err) { out.textContent = "$ " + cmd; return; }
        var o = r.out, more = o.length > 300 ? "\n... " + (o.length - 300) + " more lines (add | head or | wc -l)" : "";
        out.textContent = "$ " + cmd + "\n" + (o.length ? o.slice(0, 300).join("\n") : "(no output)") + more;
      }
      form.addEventListener("submit", function (e) {
        e.preventDefault(); var cmd = inp.value.trim().slice(0, 120); if (!cmd) { msg.textContent = "Type a command first."; return; }
        st.c = cmd; ctx.act(id, "run|" + cmd); ctx.save(); show(cmd);
      });
      if (st.c) { inp.value = st.c; show(st.c); }
      asksUi(ctx, id, c, host);
    }
  };

  /* ---------- weblog: Web log + WAF console ---------- */
  function udec(s) { try { return decodeURIComponent(String(s).replace(/\+/g, " ")); } catch (e) { return s; } }
  function pbase(p) { var i = p.indexOf("?"); return i < 0 ? p : p.slice(0, i); }
  var STM = { "200": "OK: the server sent the page", "206": "partial content", "301": "moved permanently", "302": "redirect", "304": "not modified", "400": "bad request", "401": "login needed", "403": "forbidden: the server refused", "404": "not found", "500": "server error", "503": "server busy" };
  var weblog = {
    title: "Web log + WAF console", tab: "Web / WAF",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.reqs) || c.reqs.length < 3 || c.reqs.length > 200) return false;
      var seen = {};
      if (!c.reqs.every(function (r) { var g = r && int(r.n, 1, 99999) && !seen[r.n] && hms(r.t) && ipOk(r.ip) && str(r.m, 8) && str(r.path, 300) && int(r.st, 100, 599) && int(r.b, 0, 99999999) && str(r.ua, 160) && fxOk(r); if (g) seen[r.n] = 1; return g; })) return false;
      if (c.waf !== undefined && !(Array.isArray(c.waf) && c.waf.length <= 40 && c.waf.every(function (w) { return w && hms(w.t) && str(w.rule, 12) && (w.act === "block" || w.act === "log") && ipOk(w.ip) && str(w.msg, 80) && str(w.data, 300) && fxOk(w); }))) return false;
      return asksOk(q, c, ds);
    },
    facts: function (q, c, s) {
      var a = s.split("|");
      if (a[0] === "req") { var r = c.reqs.filter(function (x) { return String(x.n) === a[1]; })[0]; return r ? ["weblog:req:" + r.n].concat(fxOf(r)) : []; }
      if (a[0] === "waf") return ["weblog:waf"].concat([].concat.apply([], (c.waf || []).map(fxOf)));
      return ["weblog:" + a[0]];
    },
    parts: function (q, c, it) { return asksParts(c, it, "weblog"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), bar = h("div", "st-bar", undefined, { role: "group", "aria-label": "Web log views" }), vA = h("button", "st-btn", "Access log", { type: "button" }), vW = h("button", "st-btn", "WAF events (" + (c.waf || []).length + ")", { type: "button" }), main = h("div");
      add(bar, vA, vW); add(host, bar, main);
      function setV(v) { st.v = v; vA.setAttribute("aria-pressed", String(v !== "w")); vW.setAttribute("aria-pressed", String(v === "w")); (v === "w" ? drawW : drawA)(); }
      vA.addEventListener("click", function () { setV("a"); ctx.save(); });
      vW.addEventListener("click", function () { ctx.act(id, "waf|"); setV("w"); ctx.save(); });
      function drawW() {
        clear(main);
        main.appendChild(h("p", "st-sub", "The web application firewall (WAF) checks each request against attack rules. block = it stopped the request; log = it only wrote it down."));
        main.appendChild((c.waf || []).length ? grid("WAF events", ["Time", "Rule", "Action", "Client IP", "What it matched", "Request"], c.waf.map(function (w) { return { cells: [w.t, w.rule, w.act, w.ip, w.msg, w.data], cls: w.act === "block" ? "st-r-fail" : "" }; })) : h("p", "st-sub", "No WAF events."));
        asksUi(ctx, id, c, main);
      }
      function drawA() {
        clear(main);
        var form = h("form", "st-evf", undefined, { autocomplete: "off", "aria-label": "Filter the access log" });
        var sS = pickSel([["", "Any status"], ["2", "2xx (worked)"], ["3", "3xx (redirect)"], ["4", "4xx (refused / not found)"], ["5", "5xx (server error)"]], st.s2 || "", "Status", "st-wl-s"), iI = txt("st-wl-ip", st.ip, "client IP", 40), iP = txt("st-wl-p", st.p, "path contains...", 60);
        var dec = h("button", "st-btn", "Decode URLs", { type: "button", "aria-pressed": String(st.d === "1") }), go = h("button", "st-btn", "Apply", { type: "submit" });
        var cnt = h("p", "st-sub", "", { role: "status" }), list2 = h("div"), det = h("div", "st-det", undefined, { "aria-live": "polite" });
        function lab(t, el2) { var l = h("label", "st-ask"); add(l, h("span", "", t)); l.appendChild(el2); return l; }
        add(form, lab("Status", sS), lab("Client IP", iI), lab("Path", iP), add(h("div", "st-bar"), go, dec));
        add(main, h("p", "st-sub", "Access log of " + (c.host || "the web server") + ". The status code says what the server answered; the bytes say how much it sent back."), form, cnt, list2, det);
        function rows() {
          return c.reqs.filter(function (r) {
            if (st.s2 && String(r.st).charAt(0) !== st.s2) return false;
            if (st.ip && r.ip.indexOf(st.ip.trim()) !== 0) return false;
            return !st.p || has1(r.path, st.p) || has1(udec(r.path), st.p);
          });
        }
        function open(r) {
          st.r = String(r.n); ctx.act(id, "req|" + r.n); ctx.save(); draw();
          clear(det);
          var same = c.reqs.filter(function (x) { return x !== r && pbase(x.path) === pbase(r.path) && x.st === 200; }), med = median(same.map(function (x) { return x.b; }));
          add(det, h("h4", "st-h4", "Request " + r.n));
          var dl = h("dl", "st-dl");
          [["Time", r.t + " UTC"], ["Client", r.ip], ["Request", r.m + " " + r.path], ["Decoded", udec(r.path)], ["Status", r.st + (STM[r.st] ? " (" + STM[r.st] + ")" : "")], ["Bytes sent back", String(r.b)], ["User agent", r.ua]].forEach(function (x) { add(dl, h("dt", "", x[0]), h("dd", "", x[1])); });
          add(det, dl, h("p", "st-mean", same.length ? "Other 200 answers for " + pbase(r.path) + ": " + same.length + " requests, typical size " + med + " bytes. This one: " + r.b + " bytes" + (med && r.b > med * 4 ? ", far bigger than normal." : r.b < med / 4 ? ", far smaller than normal." : ".") : "No other successful requests for " + pbase(r.path) + " to compare with."));
        }
        function draw() {
          var rs = rows();
          clear(list2);
          list2.appendChild(grid("Access log", ["No.", "Time", "Client IP", "Method", "Path", "Status", "Bytes"], rs.slice(0, 200).map(function (r) {
            return { cells: [r.n, r.t, r.ip, r.m, st.d === "1" ? udec(r.path) : r.path, r.st, r.b], btn: "Open request " + r.n, sel: st.r === String(r.n), on: function () { open(r); }, cls: r.st >= 400 ? "st-r-fail" : "" };
          })));
          cnt.textContent = "Showing " + rs.length + " of " + c.reqs.length + " requests" + (st.d === "1" ? " (URLs decoded)." : ".");
        }
        form.addEventListener("submit", function (e) { e.preventDefault(); st.s2 = sS.value; st.ip = iI.value.trim().slice(0, 40); st.p = iP.value.slice(0, 60); ctx.act(id, "filter|"); ctx.save(); draw(); });
        dec.addEventListener("click", function () { st.d = st.d === "1" ? "" : "1"; dec.setAttribute("aria-pressed", String(st.d === "1")); if (st.d) ctx.act(id, "decode|"); ctx.save(); draw(); });
        draw();
        var sr = st.r && c.reqs.filter(function (x) { return String(x.n) === st.r; })[0]; if (sr) open(sr);
        asksUi(ctx, id, c, main);
      }
      setV(st.v === "w" ? "w" : "a");
    }
  };

  /* ---------- kql: Discover-style SIEM (a second SIEM look over the same events, with a KQL-like search) ---------- */
  function kTok(s) {
    var out = [], i = 0, ch;
    while (i < s.length) {
      ch = s.charAt(i);
      if (ch === " " || ch === "\t") { i++; continue; }
      if (ch === "(" || ch === ")" || ch === ":") { out.push({ t: ch }); i++; continue; }
      if (ch === ">" || ch === "<") { if (s.charAt(i + 1) === "=") { out.push({ t: ch + "=" }); i += 2; } else { out.push({ t: ch }); i++; } continue; }
      if (ch === "\"") { var j = s.indexOf("\"", i + 1); if (j < 0) return { err: "A quote is not closed." }; out.push({ t: "s", v: s.slice(i + 1, j) }); i = j + 1; continue; }
      var w = "";
      while (i < s.length && " \t():<>\"".indexOf(s.charAt(i)) < 0) { w += s.charAt(i); i++; }
      out.push({ t: "w", v: w });
    }
    return out.length > 60 ? { err: "That search is too long." } : { toks: out };
  }
  function kParse(s) {   /* tokens -> tree, or { err }; never throws */
    var r = kTok(s);
    if (r.err) return r;
    var tk = r.toks, pos = 0, err = "";
    function kw(x) { var t = tk[pos]; return t && t.t === "w" && low(t.v) === x; }
    function fail(m) { if (!err) err = m; return null; }
    function atom(d) {
      if (d > 8) return fail("Too many brackets.");
      var t = tk[pos];
      if (!t) return fail("The search ends too early.");
      if (t.t === "(") { pos++; var e = or(d + 1); if (!tk[pos] || tk[pos].t !== ")") return fail("A bracket is not closed."); pos++; return e; }
      if (t.t !== "w" && t.t !== "s") return fail("Unexpected \"" + t.t + "\".");
      if (t.t === "w" && (low(t.v) === "and" || low(t.v) === "or")) return fail("\"" + t.v + "\" needs a search term on both sides.");
      pos++;
      var nx = tk[pos];
      if (t.t === "w" && nx && nx.t === ":") {
        pos++; var v = tk[pos];
        if (!v || (v.t !== "w" && v.t !== "s")) return fail("Put a value after " + t.v + ":");
        pos++; return { f: low(t.v), v: v.v, q: v.t === "s" };
      }
      if (t.t === "w" && nx && (nx.t === ">" || nx.t === "<" || nx.t === ">=" || nx.t === "<=")) {
        pos++; var n = tk[pos];
        if (!n || n.t !== "w" || !/^-?\d+(\.\d+)?$/.test(n.v)) return fail("Compare " + t.v + " with a number, like " + t.v + " >= 500.");
        pos++; return { f: low(t.v), op: nx.t, n: +n.v };
      }
      return { free: t.v, q: t.t === "s" };
    }
    function not(d) { if (kw("not")) { pos++; var x = not(d); return x && { not: x }; } return atom(d); }
    function and(d) {
      var l = not(d);
      while (l && tk[pos] && tk[pos].t !== ")" && !kw("or")) { if (kw("and")) pos++; var r2 = not(d); if (!r2) return null; l = { and: [l, r2] }; }
      return l;
    }
    function or(d) { var l = and(d); while (l && kw("or")) { pos++; var r2 = and(d); if (!r2) return null; l = { or: [l, r2] }; } return l; }
    if (!tk.length) return { tree: null };
    var tree = or(0);
    if (!err && pos < tk.length) err = "Didn't understand \"" + (tk[pos].v || tk[pos].t) + "\".";
    return err ? { err: err } : { tree: tree };
  }
  function kFields(e) { var o = { index: e.i, sourcetype: e.st }; Object.keys(e.f).forEach(function (k) { o[k] = e.f[k]; }); return o; }
  function kMatch(n, e) {
    if (!n) return true;
    if (n.and) return kMatch(n.and[0], e) && kMatch(n.and[1], e);
    if (n.or) return kMatch(n.or[0], e) || kMatch(n.or[1], e);
    if (n.not) return !kMatch(n.not, e);
    var fs = kFields(e);
    if (n.free !== undefined) return n.free.indexOf("*") >= 0 && !n.q ? wild("*" + n.free + "*", e.raw) : has1(e.raw, n.free);
    if (!has(fs, n.f)) return false;
    if (n.op) { var x = parseFloat(fs[n.f]); if (isNaN(x)) return false; return n.op === ">" ? x > n.n : n.op === "<" ? x < n.n : n.op === ">=" ? x >= n.n : x <= n.n; }
    return n.q || n.v.indexOf("*") < 0 ? low(fs[n.f]) === low(n.v) : wild(n.v, fs[n.f]);
  }
  function kSecs(t) { var a = t.split(":"); return +a[0] * 3600 + +a[1] * 60 + +a[2]; }
  var kql = {
    title: "Discover-style SIEM", tab: "Discover",
    valid: function (q, c, ds) { return !!c && typeof c === "object" && asksOk(q, c, ds); },
    facts: function (q, c, s) {
      if (s.slice(0, 2) !== "q|") return [];
      var r = kParse(s.slice(2)); if (r.err) return [];
      var out = ["kql:q"];
      q.events.forEach(function (e) { if (kMatch(r.tree, e)) fxOf(e).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); });
      return out;
    },
    parts: function (q, c, it) { return asksParts(c, it, "kql"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), ev = ctx.q.events;
      var form = h("form", "st-filter", undefined, { autocomplete: "off" }), lab = h("label", "st-sub", "Search (KQL style)", { "for": "st-kq" }), inp = h("input", "", undefined, { id: "st-kq", type: "text", maxlength: "150", spellcheck: "false", autocapitalize: "off", placeholder: "index:fw and dport >= 1024" });
      var go = h("button", "st-btn", "Search", { type: "submit" }), no = h("button", "st-btn", "Clear", { type: "button" }), msg = h("p", "st-err", "", { role: "alert" }), cnt = h("p", "st-sub", "", { role: "status" });
      var hist = h("div", "st-hist", undefined, { role: "img" }), wrap = h("div", "st-dsc"), side = h("div", "st-side", undefined, { role: "region", "aria-label": "Fields" }), docs = h("div", "st-docs");
      add(form, lab, inp, go, no);
      add(host, h("p", "st-sub", "Search like: field:value, field:val*, \"a phrase\", status >= 500, and / or / not, ( ). Fields include index and sourcetype. Open a field on the left to see its top values."), form, msg, cnt, hist, add(wrap, side, docs));
      inp.value = st.k || "";
      function run(qs, record) {
        var r = kParse(qs);
        msg.textContent = r.err ? "Search problem: " + r.err + " Showing every event." : "";
        var hit = ev.filter(function (e) { return r.err || kMatch(r.tree, e); }).sort(function (a, b) { return a.t < b.t ? 1 : a.t > b.t ? -1 : 0; });
        if (record && !r.err) ctx.act(id, "q|" + qs);
        cnt.textContent = hit.length + " of " + ev.length + " events" + (qs && !r.err ? " match." : ".");
        /* histogram: 12 buckets across the scenario's time span */
        clear(hist);
        var all = ev.map(function (e) { return kSecs(e.t); }), lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), span = Math.max(1, hi - lo), bk = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        hit.forEach(function (e) { bk[Math.min(11, Math.floor((kSecs(e.t) - lo) / span * 12))]++; });
        var mx = Math.max.apply(null, bk) || 1;
        hist.setAttribute("aria-label", "Matches over time, in 12 slices from " + ev.map(function (e) { return e.t; }).sort()[0] + " to " + ev.map(function (e) { return e.t; }).sort().pop() + ": " + bk.join(", "));
        bk.forEach(function (n) { var b = h("span", "st-hb"); b.style.height = Math.round(n / mx * 100) + "%"; hist.appendChild(b); });
        /* field sidebar */
        clear(side); side.appendChild(h("h4", "st-h4", "Fields"));
        var keys = [];
        hit.forEach(function (e) { Object.keys(kFields(e)).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); }); });
        keys.sort().forEach(function (k) {
          var d = h("details", "st-fd"), m = {}, ord = [];
          hit.forEach(function (e) { var v = kFields(e)[k]; if (v === undefined) return; if (!has(m, v)) { m[v] = 0; ord.push(v); } m[v]++; });
          ord.sort(function (x, y) { return m[y] - m[x] || (x < y ? -1 : 1); });
          add(d, h("summary", "", k + " (" + ord.length + ")"));
          var u = h("ul");
          ord.slice(0, 5).forEach(function (v) {
            var li = h("li"), p2 = h("button", "st-btn st-pm", "+", { type: "button", "aria-label": "Filter for " + k + " " + v }), m2 = h("button", "st-btn st-pm", "−", { type: "button", "aria-label": "Filter out " + k + " " + v });
            function addQ(neg) { var cl = k + ":\"" + v.replace(/"/g, "") + "\"", cur = inp.value.trim(); inp.value = (cur ? "(" + cur + ") and " : "") + (neg ? "not " : "") + cl; inp.value = inp.value.slice(0, 150); st.k = inp.value; ctx.save(); run(inp.value, true); }
            p2.addEventListener("click", function () { addQ(false); }); m2.addEventListener("click", function () { addQ(true); });
            add(li, h("span", "st-fv", v + " · " + m[v]), p2, m2); u.appendChild(li);
          });
          side.appendChild(add(d, u));
        });
        /* documents */
        clear(docs);
        hit.slice(0, 60).forEach(function (e) {
          var d = h("details", "st-doc");
          add(d, h("summary", "", e.t + " · " + e.i + " · " + (e.raw.length > 110 ? e.raw.slice(0, 108) + "…" : e.raw)));
          var o = { "@timestamp": ctx.q.day + "T" + e.t + "Z" }, fs = kFields(e); Object.keys(fs).forEach(function (k) { o[k] = fs[k]; }); o.message = e.raw;
          d.appendChild(h("pre", "st-hex", JSON.stringify(o, null, 2)));
          docs.appendChild(d);
        });
        if (hit.length > 60) docs.appendChild(h("p", "st-sub", "Showing the newest 60. Narrow the search to see the rest."));
      }
      form.addEventListener("submit", function (e) { e.preventDefault(); st.k = inp.value.trim().slice(0, 150); ctx.save(); run(st.k, true); });
      no.addEventListener("click", function () { inp.value = ""; st.k = ""; ctx.save(); run("", false); inp.focus(); });
      run(st.k || "", false);
      asksUi(ctx, id, c, host);
    }
  };

  /* ---------- fw: Firewall / NetFlow dashboard with a block-rule editor ---------- */
  function ipNum(s) { var a = s.split("."); return ((+a[0] << 24) >>> 0) + (+a[1] << 16) + (+a[2] << 8) + +a[3]; }
  function cidrOk(s) { if (s === "any") return true; var a = s.split("/"); return ipOk(a[0]) && (a.length === 1 || (a.length === 2 && /^\d{1,2}$/.test(a[1]) && +a[1] >= 8 && +a[1] <= 32)); }
  function inCidr(ip, c2) {
    if (c2 === "any") return true;
    var a = c2.split("/"), bits = a.length > 1 ? +a[1] : 32, mask = bits === 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
    return ((ipNum(ip) & mask) >>> 0) === ((ipNum(a[0]) & mask) >>> 0);
  }
  function priv(ip) { return inCidr(ip, "10.0.0.0/8") || inCidr(ip, "172.16.0.0/12") || inCidr(ip, "192.168.0.0/16"); }
  function ruleOf(s) { var a = String(s).split("|"); return a.length === 5 ? { dir: a[0], src: a[1], dst: a[2], port: a[3], proto: a[4] } : null; }
  function ruleHits(r, f) { return (r.dir === "out" ? priv(f.src) && !priv(f.dst) : !priv(f.src) && priv(f.dst)) && inCidr(f.src, r.src) && inCidr(f.dst, r.dst) && (r.port === "any" || +r.port === f.dp) && (r.proto === "any" || r.proto === f.proto); }
  function rules(st) { var o = []; for (var i = 0; i < 5; i++) { var r = st["r" + i] && ruleOf(st["r" + i]); if (r) o.push(r); } return o; }
  function fmtB(b) { return b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : b >= 1024 ? (b / 1024).toFixed(1) + " KB" : b + " B"; }
  var fw = {
    title: "Firewall dashboard", tab: "Firewall",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.flows) || c.flows.length < 3 || c.flows.length > 200) return false;
      var seen = {};
      if (!c.flows.every(function (f) { var g = f && int(f.n, 1, 99999) && !seen[f.n] && hms(f.t) && ipOk(f.src) && ipOk(f.dst) && int(f.dp, 0, 65535) && (f.proto === "TCP" || f.proto === "UDP") && int(f.b, 0, 999999999) && (f.act === "allow" || f.act === "deny") && fxOk(f); if (g) seen[f.n] = 1; return g; })) return false;
      if (c.rule !== undefined) {
        var w = c.rule && c.rule.want;
        if (!w || (w.dir !== "out" && w.dir !== "in") || !ipOk(w.dst) || (w.src !== undefined && !ipOk(w.src)) || (w.port !== undefined && !int(w.port, 1, 65535)) || !str(c.rule.t, 200) || !U.pw(q, c.rule, ds)) return false;
      }
      return asksOk(q, c, ds);
    },
    facts: function (q, c, s) {
      var a = s.split("|");
      if (a[0] === "rule") return ["fw:rule"];
      if (a[0] !== "chip") return ["fw:" + a[0]];
      var out = ["fw:chip", "fw:chip:" + (a[1] || "") + ":" + (a[2] || "")];
      c.flows.forEach(function (f) { if (has(f, a[1]) && String(f[a[1]]) === a[2]) fxOf(f).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); });
      return out;
    },
    parts: function (q, c, it) {
      var out = asksParts(c, it, "fw");
      if (c.rule) {
        var st = (it.pick.px || {}).fw || {}, rs = rules(st), w = c.rule.want;
        /* v2.139: when the task names the infected host (want.src), the rule must name it too: "any" would cut every
           host's traffic to that address, which is more than "without blocking anything else" allows. */
        function srcOk(x) { return w.src === undefined ? true : x === w.src || x === w.src + "/32"; }
        var good = rs.some(function (r) { return r.dir === w.dir && r.dst === w.dst && srcOk(r.src) && (r.port === "any" || (w.port !== undefined && +r.port === w.port)); });
        var tooWide = rs.some(function (r) { return r.dst === "any" || (r.dst.indexOf("/") > 0 && +r.dst.split("/")[1] < 32) || !srcOk(r.src); });
        out.push({ ok: good && !tooWide, t: c.rule.t, ans: "Block " + (w.dir === "out" ? "outbound" : "inbound") + " to " + w.dst + (w.port ? " port " + w.port : ""), you: rs.length ? rs.map(function (r) { return r.dir + " " + r.src + " → " + r.dst + (r.port !== "any" ? ":" + r.port : ""); }).join("; ") : "no rule added", why: c.rule.why, d: c.rule.d, obj: c.rule.obj });
      }
      return out;
    },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), top = h("div", "st-top"), chips = h("div", "st-bar", undefined, { role: "group", "aria-label": "Active filters" }), tbl = h("div"), cnt = h("p", "st-sub", "", { role: "status" });
      var CH = [["src", "Source"], ["dst", "Destination"], ["dp", "Port"], ["act", "Action"]];
      function chipOn(k, v) { st["c" + k] = String(v); ctx.act(id, "chip|" + k + "|" + v); ctx.save(); draw(); }
      function flows() { return c.flows.filter(function (f) { return CH.every(function (x) { var v = st["c" + x[0]]; return !v || String(f[x[0]]) === v; }); }); }
      function topList(title, key, fsel) {
        var m = {}, ord = [];
        c.flows.forEach(function (f) { var k = fsel(f); if (!has(m, k)) { m[k] = 0; ord.push(k); } m[k] += f.b; });
        ord.sort(function (a, b) { return m[b] - m[a]; });
        var box = add(h("div", "st-box"), h("h4", "st-h4", title)), u = h("ul", "st-bars"), mx = m[ord[0]] || 1;
        ord.slice(0, 5).forEach(function (k) {
          var li = h("li"), b = h("button", "st-row st-barrow", undefined, { type: "button", "aria-label": "Filter " + title + ": " + k + ", " + fmtB(m[k]) }), bar = h("span", "st-barf");
          bar.style.width = Math.max(3, Math.round(m[k] / mx * 100)) + "%";
          add(b, add(h("span", "st-barl"), document.createTextNode(k + " · " + fmtB(m[k]))), add(h("span", "st-bart"), bar));
          b.addEventListener("click", function () { chipOn(key, k); });
          u.appendChild(add(li, b));
        });
        return add(box, u);
      }
      add(top, topList("Top sources (bytes)", "src", function (f) { return f.src; }), topList("Top destinations (bytes)", "dst", function (f) { return f.dst; }), topList("Top destination ports (bytes)", "dp", function (f) { return String(f.dp); }));
      /* rule editor */
      var rf = h("form", "st-evf", undefined, { autocomplete: "off", "aria-label": "Add a block rule" }), sD = pickSel([["out", "Outbound (inside → internet)"], ["in", "Inbound (internet → inside)"]], "out", "Direction", "st-fw-d");
      var iS = txt("st-fw-s", "any", "any or 10.1.2.3", 18), iD = txt("st-fw-t", "", "203.0.113.9 or 203.0.113.0/24", 18), iP = txt("st-fw-p", "any", "any or 443", 5), sP = pickSel([["any", "Any"], ["TCP", "TCP"], ["UDP", "UDP"]], "any", "Protocol", "st-fw-pr");
      /* v2.139: no-typing path (CG computers open the site read-only): copy the filters picked in the charts above */
      var useF = h("button", "st-btn", "Use my filters", { type: "button", id: "st-fw-use", "aria-label": "Fill the rule from the source, destination and port filters picked above" });
      useF.addEventListener("click", function () { if (!st.csrc && !st.cdst && !st.cdp) { rmsg.textContent = "Pick a source, destination or port in the charts above first."; return; } rmsg.textContent = ""; iS.value = st.csrc || "any"; if (st.cdst) iD.value = st.cdst; iP.value = st.cdp || "any"; ctx.say("Rule filled from your filters."); });
      var addB = h("button", "st-btn", "Add block rule", { type: "submit" }), rmsg = h("p", "st-err", "", { role: "alert" }), rl = h("ul", "st-rules", undefined, { "aria-label": "Your block rules" });
      function lab(t, el2) { var l = h("label", "st-ask"); add(l, h("span", "", t)); l.appendChild(el2); return l; }
      add(rf, lab("Direction", sD), lab("Source", iS), lab("Destination", iD), lab("Port", iP), lab("Protocol", sP), add(h("div", "st-bar"), useF, addB));
      [useF, addB, sD, iS, iD, iP, sP].forEach(function (x) { x.setAttribute("data-lk", ""); if (ctx.up()) x.disabled = true; });
      function drawRules() {
        clear(rl);
        rules(st).forEach(function (r, i) {
          var n = c.flows.filter(function (f) { return ruleHits(r, f); }).length, li = h("li", "st-rule"), x = h("button", "st-btn", "Remove", { type: "button", "aria-label": "Remove rule " + (i + 1) });
          x.setAttribute("data-lk", ""); if (ctx.up()) x.disabled = true;
          x.addEventListener("click", function () { var rs = rules(st); rs.splice(i, 1); for (var k = 0; k < 5; k++) st["r" + k] = rs[k] ? [rs[k].dir, rs[k].src, rs[k].dst, rs[k].port, rs[k].proto].join("|") : ""; ctx.save(); drawRules(); });
          add(li, h("span", "", "Block " + (r.dir === "out" ? "outbound" : "inbound") + " " + r.src + " → " + r.dst + (r.port !== "any" ? " port " + r.port : "") + (r.proto !== "any" ? " " + r.proto : "") + ". It would have matched " + n + " of the " + c.flows.length + " connections here."), x);
          rl.appendChild(li);
        });
        if (!rl.firstChild) rl.appendChild(h("li", "st-sub", "No rules yet. A good block rule is as narrow as it can be and still stops the threat."));
      }
      rf.addEventListener("submit", function (e) {
        e.preventDefault(); rmsg.textContent = "";
        var s = iS.value.trim() || "any", d = iD.value.trim(), p = iP.value.trim() || "any";
        if (!cidrOk(s) || !d || !cidrOk(d)) { rmsg.textContent = "Source and destination must be an IP (like 203.0.113.9), a range (like 203.0.113.0/24) or any."; return; }
        if (p !== "any" && !(/^\d{1,5}$/.test(p) && +p >= 1 && +p <= 65535)) { rmsg.textContent = "Port is a number from 1 to 65535, or any."; return; }
        var rs = rules(st); if (rs.length >= 5) { rmsg.textContent = "You can add up to 5 rules. Remove one first."; return; }
        st["r" + rs.length] = [sD.value, s, d, p, sP.value].join("|"); ctx.act(id, "rule|" + rs.length); ctx.save(); drawRules(); ctx.say("Rule added.");
      });
      function draw() {
        clear(chips);
        CH.forEach(function (x) {
          var v = st["c" + x[0]]; if (!v) return;
          var b = h("button", "st-btn", x[1] + ": " + v + " ×", { type: "button", "aria-label": "Remove filter " + x[1] + " " + v });
          b.addEventListener("click", function () { st["c" + x[0]] = ""; ctx.save(); draw(); });
          chips.appendChild(b);
        });
        var fl = flows();
        clear(tbl);
        tbl.appendChild(grid("Connections", ["Time", "Source", "Destination", "Port", "Proto", "Bytes", "Action"], fl.slice().sort(function (a, b) { return a.t < b.t ? -1 : a.t > b.t ? 1 : a.n - b.n; }).map(function (f) { return { cells: [f.t, f.src, f.dst, f.dp, f.proto, f.b, f.act], cls: f.act === "deny" ? "st-r-fail" : "" }; })));
        cnt.textContent = "Showing " + fl.length + " of " + c.flows.length + " connections. Click a top-talker bar to filter.";
      }
      add(host, h("p", "st-sub", "Firewall and flow records. Each row is one connection the firewall saw. Bars show who moved the most data."), top, chips, cnt, tbl, add(h("div", "st-box"), h("h4", "st-h4", "Block rule editor (simulated: nothing is really blocked)"), rf, rmsg, rl));
      draw(); drawRules();
      asksUi(ctx, id, c, host);
    }
  };

  /* ======== v2.106: task screens (chat, containment, ATT&CK map, timeline) ======== */
  function idList(s) { return s ? String(s).split(",").filter(Boolean) : []; }
  function idOk(x) { return typeof x === "string" && /^[a-z0-9]{1,8}$/.test(x); }
  function partOf(spec, ok, ans, you) { return { ok: ok, t: spec.t, ans: ans, you: you, why: spec.why, d: spec.d, obj: spec.obj }; }
  function specOk(q, x, ds) { return x && str(x.t, 200) && U.pw(q, x, ds); }

  /* ---------- chat: talk to the user who reported it (pick questions; some must be asked, some never) ---------- */
  var chat = {
    title: "Chat with the user", tab: "Chat",
    valid: function (q, c, ds) {
      if (!c || !str(c.who, 80) || !str(c.intro, 400) || !Array.isArray(c.qs) || c.qs.length < 2 || c.qs.length > 8) return false;
      var seen = {};
      if (!c.qs.every(function (x) { var g = x && idOk(x.id) && !seen[x.id] && str(x.q, 140) && str(x.a, 500) && fxOk(x); if (g) seen[x.id] = 1; return g; })) return false;
      function grp(g) { return g === undefined || (specOk(q, g, ds) && Array.isArray(g.ids) && g.ids.length >= 1 && g.ids.every(function (i) { return seen[i]; })); }
      return grp(c.need) && grp(c.never) && !!(c.need || c.never) && asksOk(q, c, ds);
    },
    facts: function (q, c, s) { var a = s.split("|"); if (a[0] !== "q") return []; var x = c.qs.filter(function (z) { return z.id === a[1]; })[0]; return x ? ["chat:q:" + x.id].concat(fxOf(x)) : []; },
    parts: function (q, c, it) {
      var st = (it.pick.px || {}).chat || {}, asked = idList(st.l), out = [];
      function qt(i) { var x = c.qs.filter(function (z) { return z.id === i; })[0]; return x ? x.q : i; }
      if (c.need) { var miss = c.need.ids.filter(function (i) { return asked.indexOf(i) < 0; }); out.push(partOf(c.need, !miss.length, c.need.ids.map(qt).join(" / "), miss.length ? "didn't ask: " + miss.map(qt).join(" / ") : "asked")); }
      if (c.never) { var bad2 = c.never.ids.filter(function (i) { return asked.indexOf(i) >= 0; }); out.push(partOf(c.never, asked.length > 0 && !bad2.length, "don't ask: " + c.never.ids.map(qt).join(" / "), !asked.length ? "no questions asked" : bad2.length ? "asked: " + bad2.map(qt).join(" / ") : "didn't ask it")); }
      return out.concat(asksParts(c, it, "chat"));
    },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), log = h("ol", "st-chat", undefined, { "aria-label": "Conversation with " + c.who, "aria-live": "polite" }), pick = h("div", "st-qs", undefined, { role: "group", "aria-label": "Questions you can ask" });
      function draw(focusLast) {
        var asked = idList(st.l);
        clear(log); clear(pick);
        add(log, add(h("li", "st-msg-u"), h("b", "", c.who + ": "), document.createTextNode(c.intro)));
        asked.forEach(function (i) {
          var x = c.qs.filter(function (z) { return z.id === i; })[0]; if (!x) return;
          add(log, add(h("li", "st-msg-me"), h("b", "", "You: "), document.createTextNode(x.q)), add(h("li", "st-msg-u"), h("b", "", c.who + ": "), document.createTextNode(x.a)));
        });
        var left = c.qs.filter(function (x) { return asked.indexOf(x.id) < 0; });
        left.forEach(function (x) {
          var b = h("button", "st-row", x.q, { type: "button", "data-lk": "" });
          if (ctx.up()) b.disabled = true;
          b.addEventListener("click", function () { var l = idList(st.l); if (l.indexOf(x.id) < 0) l.push(x.id); st.l = l.join(","); ctx.act(id, "q|" + x.id); ctx.save(); draw(true); ctx.say(c.who + " answered."); });
          pick.appendChild(b);
        });
        if (!left.length) pick.appendChild(h("p", "st-sub", "You've asked everything you can here."));
        var f = pick.querySelector("button"); if (focusLast && f) f.focus();
      }
      add(host, h("p", "st-sub", "Chat with " + c.who + ". Pick what to ask; you can't take a question back. Ask what you need, and nothing a real SOC would never ask."), log, add(h("div", "st-box"), h("h4", "st-h4", "Ask"), pick));
      draw(false);
      asksUi(ctx, id, c, host);
    }
  };

  /* ---------- cont: containment console (each action is applied for real in the story and shows what it did) ---------- */
  var cont = {
    title: "Containment console", tab: "Contain",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.acts) || c.acts.length < 3 || c.acts.length > 10) return false;
      var seen = {};
      if (!c.acts.every(function (x) { var g = x && idOk(x.id) && !seen[x.id] && str(x.label, 120) && str(x.res, 300) && ["good", "bad", "ok"].indexOf(x.kind) >= 0; if (g) seen[x.id] = 1; return g; })) return false;
      return c.acts.some(function (x) { return x.kind === "good"; }) && c.acts.some(function (x) { return x.kind === "bad"; }) && specOk(q, c.good, ds) && specOk(q, c.bad, ds) && asksOk(q, c, ds);
    },
    facts: function (q, c, s) { var a = s.split("|"); return a[0] === "do" && c.acts.some(function (x) { return x.id === a[1]; }) ? ["cont:" + a[1]] : []; },
    parts: function (q, c, it) {
      var st = (it.pick.px || {}).cont || {}, done = c.acts.filter(function (x) { return st["a" + x.id] === "1"; });
      var good = c.acts.filter(function (x) { return x.kind === "good"; }), bad2 = done.filter(function (x) { return x.kind === "bad"; }), miss = good.filter(function (x) { return done.indexOf(x) < 0; });
      function labs(l) { return l.map(function (x) { return x.label; }).join("; "); }
      return [partOf(c.good, !miss.length, labs(good), miss.length ? "not done: " + labs(miss) : "all done"),
        partOf(c.bad, done.length > 0 && !bad2.length, "none of: " + labs(c.acts.filter(function (x) { return x.kind === "bad"; })), !done.length ? "no actions taken" : bad2.length ? "did: " + labs(bad2) : "avoided them")].concat(asksParts(c, it, "cont"));
    },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), ul = h("ul", "st-acts", undefined, { "aria-label": "Containment actions" });
      c.acts.forEach(function (x) {
        var li = h("li", "st-ai"), b = h("button", "st-btn", "Apply", { type: "button", "aria-label": "Apply: " + x.label, "data-lk": "" }), res = h("p", "st-mean", "", { role: "status" });
        function show() { var on = st["a" + x.id] === "1"; b.disabled = on || ctx.up(); b.textContent = on ? "Applied" : "Apply"; res.textContent = on ? x.res : ""; li.classList.toggle("on", on); }
        b.addEventListener("click", function () { if (st["a" + x.id] === "1") return; st["a" + x.id] = "1"; ctx.act(id, "do|" + x.id); ctx.save(); show(); ctx.say(x.res); });
        add(li, add(h("div", "st-actl"), h("span", "", x.label), b), res);
        ul.appendChild(li); show();
      });
      add(host, h("p", "st-sub", "Simulated: these change the story, not real systems. Each action is final and shows what happened. Contain the threat without hurting the business."), ul);
      asksUi(ctx, id, c, host);
    }
  };

  /* ---------- att: ATT&CK map (toggle the techniques you saw evidence of) ---------- */
  var att = {
    title: "ATT&CK map", tab: "ATT&CK",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.cols) || c.cols.length < 2 || c.cols.length > 7 || !specOk(q, c, ds)) return false;
      var seen = {}, n = 0;
      if (!c.cols.every(function (col) { return Array.isArray(col) && col.length === 2 && str(col[0], 40) && Array.isArray(col[1]) && col[1].length >= 1 && col[1].length <= 5 && col[1].every(function (t) { var g = Array.isArray(t) && t.length === 2 && /^T\d{4}(\.\d{3})?$/.test(t[0]) && !seen[t[0]] && str(t[1], 60); if (g) { seen[t[0]] = 1; n++; } return g; }); })) return false;
      return n >= 6 && Array.isArray(c.ans) && c.ans.length >= 1 && c.ans.length < n && c.ans.every(function (t) { return seen[t]; }) && asksOk(q, c, ds);
    },
    facts: function () { return ["att:pick"]; },
    parts: function (q, c, it) {
      var st = (it.pick.px || {}).att || {}, got = idList(st.s), want = c.ans.slice().sort(), g2 = got.slice().sort();
      return [partOf(c, g2.join(",") === want.join(","), want.join(", "), got.length ? g2.join(", ") : "nothing marked")].concat(asksParts(c, it, "att"));
    },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), grid2 = h("div", "st-att", undefined, { role: "group", "aria-label": "ATT&CK techniques by tactic" }), cnt = h("p", "st-sub", "", { role: "status" });
      function draw() {
        var got = idList(st.s);
        clear(grid2);
        c.cols.forEach(function (col) {
          var box = add(h("div", "st-attc"), h("h4", "st-h4", col[0]));
          col[1].forEach(function (t) {
            var on = got.indexOf(t[0]) >= 0, b = h("button", "st-attt", undefined, { type: "button", "aria-pressed": String(on), "data-lk": "" });
            add(b, h("b", "", t[0]), h("span", "", t[1]));
            if (ctx.up()) b.disabled = true;
            b.addEventListener("click", function () { var l = idList(st.s), k = l.indexOf(t[0]); if (k >= 0) l.splice(k, 1); else if (l.length < 10) l.push(t[0]); st.s = l.join(","); ctx.act(id, "pick|"); ctx.save(); draw(); var f = grid2.querySelector("[data-t=\"" + t[0] + "\"]"); if (f) f.focus(); });
            b.setAttribute("data-t", t[0]);
            box.appendChild(b);
          });
          grid2.appendChild(box);
        });
        cnt.textContent = got.length + " technique" + (got.length === 1 ? "" : "s") + " marked.";
      }
      add(host, h("p", "st-sub", c.t + " Mark every technique you found evidence for, and only those."), grid2, cnt);
      draw();
      asksUi(ctx, id, c, host);
    }
  };

  /* ---------- tl: timeline builder (put the attack steps in the order they happened) ---------- */
  var tl = {
    title: "Timeline builder", tab: "Timeline",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.items) || c.items.length < 3 || c.items.length > 8 || !specOk(q, c, ds)) return false;
      var seen = {};
      if (!c.items.every(function (x) { var g = x && idOk(x.id) && !seen[x.id] && str(x.t, 140) && (x.decoy === undefined || x.decoy === 1); if (g) seen[x.id] = 1; return g; })) return false;
      var nd = c.items.filter(function (x) { return x.decoy; }).length;
      if (nd > 2 || c.items.length - nd < 3) return false;
      return Array.isArray(c.start) && c.start.length === c.items.length && c.start.every(function (i) { return seen[i]; }) && c.start.join(",") !== c.items.map(function (x) { return x.id; }).join(",") && asksOk(q, c, ds);
    },
    facts: function () { return ["tl:order"]; },
    parts: function (q, c, it) {
      var st = (it.pick.px || {}).tl || {}, o = idList(st.o).length === c.items.length ? idList(st.o) : c.start.slice(), out2 = idList(st.x);
      function lab(i) { var x = c.items.filter(function (z) { return z.id === i; })[0]; return x ? x.t : i; }
      var real = c.items.filter(function (x) { return !x.decoy; }).map(function (x) { return x.id; }), dec = c.items.filter(function (x) { return x.decoy; }).map(function (x) { return x.id; });
      var mine = o.filter(function (i) { return out2.indexOf(i) < 0; }), moved = !!(st.o || st.x);
      var ok2 = moved && mine.join(",") === real.join(",") && out2.slice().sort().join(",") === dec.slice().sort().join(",");
      return [partOf(c, ok2, real.map(lab).join(" → ") + (dec.length ? " (not part of it: " + dec.map(lab).join("; ") + ")" : ""), moved ? mine.map(lab).join(" → ") + (out2.length ? " (left out: " + out2.map(lab).join("; ") + ")" : "") : "not ordered")].concat(asksParts(c, it, "tl"));
    },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), ol = h("ol", "st-tl", undefined, { "aria-label": "Attack timeline, first step at the top" });
      function order() { var o = idList(st.o); return o.length === c.items.length ? o : c.start.slice(); }
      function draw(focusId, dir) {
        var o = order(), toF = null;
        clear(ol);
        o.forEach(function (i, k) {
          var x = c.items.filter(function (z) { return z.id === i; })[0], off = idList(st.x).indexOf(i) >= 0, li = h("li", "st-tli" + (off ? " off" : "")), up = h("button", "st-btn", "↑", { type: "button", "aria-label": "Move up: " + x.t, "data-lk": "" }), dn = h("button", "st-btn", "↓", { type: "button", "aria-label": "Move down: " + x.t, "data-lk": "" });
          if (k === 0 || ctx.up()) up.disabled = true;
          if (k === o.length - 1 || ctx.up()) dn.disabled = true;
          function mv(d) { var oo = order(), j = k + d; oo[k] = oo[j]; oo[j] = i; st.o = oo.join(","); ctx.act(id, "move|"); ctx.save(); draw(i, d); ctx.say("Moved to step " + (j + 1) + "."); }
          up.addEventListener("click", function () { mv(-1); }); dn.addEventListener("click", function () { mv(1); });
          var ex = null;
          if (c.items.some(function (z) { return z.decoy; })) {
            ex = h("button", "st-btn st-tlx", off ? "Left out" : "Not part of it", { type: "button", "aria-pressed": String(off), "aria-label": "Not part of this attack: " + x.t, "data-lk": "" });
            if (ctx.up()) ex.disabled = true;
            ex.addEventListener("click", function () { var l = idList(st.x), j = l.indexOf(i); if (j >= 0) l.splice(j, 1); else l.push(i); st.x = l.join(","); ctx.act(id, "out|"); ctx.save(); draw(); var f = ol.querySelector("[aria-label=\"Not part of this attack: " + x.t.replace(/"/g, "") + "\"]"); if (f) f.focus(); });
          }
          add(li, add(h("span", "st-tln"), document.createTextNode(off ? "–" : String(k + 1))), h("span", "st-tlt", x.t), add(h("span", "st-tlb"), up, dn, ex));
          ol.appendChild(li);
          if (focusId === i) toF = dir < 0 ? (k === 0 ? dn : up) : (k === o.length - 1 ? up : dn);
        });
        if (toF) toF.focus();
      }
      add(host, h("p", "st-sub", c.t + " Use the evidence in the other screens; the steps here have no times on purpose." + (c.items.some(function (z) { return z.decoy; }) ? " Some steps may not belong to this attack: mark those \u201cNot part of it\u201d." : "")), ol);
      draw();
      asksUi(ctx, id, c, host);
    }
  };

  /* ======== v2.107: final outputs and threat hunts ======== */
  /* ---------- out: the deliverable at the end of a case (a block list, a handover note or a manager summary) ---------- */
  var out = {
    title: "Final output", tab: "Output",
    valid: function (q, c, ds) {
      if (!c || ["block", "pick"].indexOf(c.kind) < 0 || !str(c.title, 60) || !specOk(q, c, ds)) return false;
      if (c.kind === "block") return Array.isArray(c.want) && c.want.length >= 1 && c.want.length <= 6 && c.want.every(function (x) { return str(x, 100); }) && Array.isArray(c.avoid) && c.avoid.length <= 6 && c.avoid.every(function (x) { return str(x, 100); }) && asksOk(q, c, ds);
      var seen = {};
      return Array.isArray(c.opts) && c.opts.length >= 4 && c.opts.length <= 8 && c.opts.every(function (o) { var g = Array.isArray(o) && o.length === 3 && idOk(o[0]) && !seen[o[0]] && str(o[1], 200) && (o[2] === 0 || o[2] === 1); if (g) seen[o[0]] = 1; return g; }) &&
        c.opts.some(function (o) { return o[2]; }) && c.opts.some(function (o) { return !o[2]; }) && asksOk(q, c, ds);
    },
    facts: function () { return ["out:done"]; },
    parts: function (q, c, it) {
      var st = (it.pick.px || {}).out || {};
      if (c.kind === "block") {
        var got = [];
        for (var i = 0; i < 8; i++) if (st["b" + i]) got.push(nrm(st["b" + i]));
        var miss = c.want.filter(function (x) { return got.indexOf(nrm(x)) < 0; }), wrong = c.avoid.filter(function (x) { return got.indexOf(nrm(x)) >= 0; });
        return [partOf(c, got.length > 0 && !miss.length && !wrong.length, c.want.map(U.defang).join(", ") + (c.avoid.length ? " (not " + c.avoid.map(U.defang).join(", ") + ")" : ""), !got.length ? "empty list" : miss.length ? "missing " + miss.map(U.defang).join(", ") : wrong.length ? "also blocked " + wrong.map(U.defang).join(", ") : "right list")].concat(asksParts(c, it, "out"));
      }
      var pk = idList(st.p), good = c.opts.filter(function (o) { return o[2]; }).map(function (o) { return o[0]; });
      function lab(i) { var o = c.opts.filter(function (z) { return z[0] === i; })[0]; return o ? o[1] : i; }
      return [partOf(c, pk.length > 0 && pk.slice().sort().join(",") === good.slice().sort().join(","), good.map(lab).join(" / "), pk.length ? pk.map(lab).join(" / ") : "nothing picked")].concat(asksParts(c, it, "out"));
    },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id);
      add(host, h("h4", "st-h4", c.title), h("p", "st-sub", c.t));
      if (c.kind === "block") {
        var form = h("form", "st-filter", undefined, { autocomplete: "off" }), lab = h("label", "st-sub", "Indicator to block (an IP address, domain or hash)", { "for": "st-out-in" }), inp = h("input", "", undefined, { id: "st-out-in", type: "text", maxlength: "100", spellcheck: "false", autocapitalize: "off", placeholder: "203.0.113.9 or bad-site.test" });
        var go = h("button", "st-btn", "Add to list", { type: "submit", "data-lk": "" }), msg = h("p", "st-err", "", { role: "alert" }), ul = h("ul", "st-rules", undefined, { "aria-label": "Your block list" });
        if (ctx.up()) { inp.disabled = true; go.disabled = true; }
        add(form, lab, inp, go);
        function draw() {
          clear(ul);
          var any = false;
          for (var i = 0; i < 8; i++) (function (k) {
            if (!st["b" + k]) return;
            any = true;
            var li = h("li", "st-rule"), x = h("button", "st-btn", "Remove", { type: "button", "aria-label": "Remove " + st["b" + k], "data-lk": "" });
            if (ctx.up()) x.disabled = true;
            x.addEventListener("click", function () { var v = []; for (var j = 0; j < 8; j++) if (j !== k && st["b" + j]) v.push(st["b" + j]); for (j = 0; j < 8; j++) st["b" + j] = v[j] || ""; ctx.save(); draw(); inp.focus(); });
            add(li, h("span", "st-fv", U.defang(st["b" + k])), x); ul.appendChild(li);
          })(i);
          if (!any) ul.appendChild(h("li", "st-sub", "The list is empty. Add only what your evidence says is bad: blocking a good address breaks things for real users."));
        }
        form.addEventListener("submit", function (e) {
          e.preventDefault(); msg.textContent = "";
          var v = U.refang(inp.value.trim()).slice(0, 100), n = 0;
          if (!v || /\s/.test(v)) { msg.textContent = "Add one indicator at a time, with no spaces."; return; }
          for (var i = 0; i < 8; i++) { if (st["b" + i]) { n++; if (nrm(st["b" + i]) === nrm(v)) { msg.textContent = "That one is already on the list."; return; } } }
          if (n >= 8) { msg.textContent = "The list holds up to 8 indicators."; return; }
          for (i = 0; i < 8; i++) if (!st["b" + i]) { st["b" + i] = v; break; }
          ctx.act(id, "add|"); ctx.save(); inp.value = ""; draw(); ctx.say("Added to the block list.");
        });
        add(host, form, msg, ul); draw();
      } else {
        var box = h("fieldset", "ss-ev st-pick");
        add(box, h("legend", "", "Tick every line that belongs, and only those"));
        c.opts.forEach(function (o) {
          var l = h("label"), cb = h("input", "", undefined, { type: "checkbox", "data-lk": "" });
          cb.checked = idList(st.p).indexOf(o[0]) >= 0; if (ctx.up()) cb.disabled = true;
          cb.addEventListener("change", function () { var pk = idList(st.p), j = pk.indexOf(o[0]); if (cb.checked && j < 0) pk.push(o[0]); if (!cb.checked && j >= 0) pk.splice(j, 1); st.p = pk.join(","); ctx.act(id, "pick|"); ctx.save(); });
          add(l, cb, document.createTextNode(o[1])); box.appendChild(l);
        });
        host.appendChild(box);
      }
      asksUi(ctx, id, c, host);
    }
  };

  /* ---------- hunt: a threat hunt (no alert: test the hypothesis in the other screens, then record what you found) ---------- */
  var hunt = {
    title: "Hunt notebook", tab: "Hunt",
    valid: function (q, c, ds) {
      return !!c && str(c.hyp, 500) && Array.isArray(c.leads) && c.leads.length >= 1 && c.leads.length <= 5 && c.leads.every(function (x) { return str(x, 160); }) && Array.isArray(c.asks) && c.asks.length >= 2 && asksOk(q, c, ds);
    },
    facts: function () { return ["hunt:open"]; },
    parts: function (q, c, it) { return asksParts(c, it, "hunt"); },
    render: function (ctx, c, host, id) {
      var ul = h("ul", "st-lks", undefined, { "aria-label": "What the lead says to look for" });
      c.leads.forEach(function (x) { ul.appendChild(h("li", "st-sub", "• " + x)); });
      add(host, h("p", "st-sub", "No alert has fired. Test the hypothesis in the other screens, then record your findings below."), add(h("div", "st-box"), h("h4", "st-h4", "Hypothesis"), h("p", "st-mean", c.hyp), h("h4", "st-h4", "What to look for"), ul));
      asksUi(ctx, id, c, host);
    }
  };

  /* ======== v2.108: Tier 2 screens (fleet EDR, sign-in logs, forensic artifacts) ======== */
  function cnt2(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function hostOk(x) { return typeof x === "string" && /^[A-Za-z0-9][A-Za-z0-9-]{0,30}$/.test(x); }

  /* ---------- fleet: EDR across every host (search the whole fleet, see where a program runs) ---------- */
  var fleet = {
    title: "Fleet EDR", tab: "Fleet",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.hosts) || c.hosts.length < 2 || c.hosts.length > 20 || !Array.isArray(c.procs) || c.procs.length < 3 || c.procs.length > 200) return false;
      var hs = {}, seen = {};
      if (!c.hosts.every(function (x) { var g = x && hostOk(x.h) && !hs[x.h] && ipOk(x.ip) && str(x.role, 60); if (g) hs[x.h] = 1; return g; })) return false;
      return c.procs.every(function (p) { var g = p && int(p.n, 1, 99999) && !seen[p.n] && hms(p.t) && hs[p.h] && str(p.user, 40) && str(p.img, 120) && str(p.cmd, 300) && str(p.par, 120) && (p.sha === undefined || /^[0-9a-f]{32,64}$/.test(p.sha)) && fxOk(p); if (g) seen[p.n] = 1; return g; }) && asksOk(q, c, ds);
    },
    facts: function (q, c, s) {
      var a = s.split("|"), out = [];
      function hit(p) { fxOf(p).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); }
      if (a[0] === "q") { var w = (a[1] || "").trim(); if (w.length < 3) return []; out.push("fleet:q"); c.procs.forEach(function (p) { if (has1(p.img, w) || has1(p.cmd, w) || has1(p.user, w) || (p.sha && has1(p.sha, w))) hit(p); }); }
      else if (a[0] === "host") { out.push("fleet:host:" + low(a[1] || "")); c.procs.forEach(function (p) { if (p.h === a[1]) hit(p); }); }
      else if (a[0] === "proc") { var p = c.procs.filter(function (x) { return String(x.n) === a[1]; })[0]; if (p) { out.push("fleet:proc:" + p.n); hit(p); } }
      return out;
    },
    parts: function (q, c, it) { return asksParts(c, it, "fleet"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), form = h("form", "st-filter", undefined, { autocomplete: "off" }), lab = h("label", "st-sub", "Search every host: a program name, part of a command line, a user or a hash (3+ characters)", { "for": "st-fl-q" });
      var inp = h("input", "", undefined, { id: "st-fl-q", type: "text", maxlength: "80", spellcheck: "false", autocapitalize: "off", placeholder: "upd8.exe" }), go = h("button", "st-btn", "Search", { type: "submit" });
      var msg = h("p", "st-err", "", { role: "alert" }), cnt = h("p", "st-sub", "", { role: "status" }), hostsBox = h("div"), res = h("div"), det = h("div", "st-det", undefined, { "aria-live": "polite" });
      add(form, lab, inp, go);
      add(host, h("p", "st-sub", "Process events from the EDR agent on " + cnt2(c.hosts.length, "host", "hosts") + ". Pick a host, or search the whole fleet."), hostsBox, form, msg, cnt, res, det);
      function rows() {
        if (st.f) return c.procs.filter(function (p) { return p.h === st.f; });
        var w = (st.q || "").trim();
        return w.length >= 3 ? c.procs.filter(function (p) { return has1(p.img, w) || has1(p.cmd, w) || has1(p.user, w) || (p.sha && has1(p.sha, w)); }) : [];
      }
      function drawHosts() {
        clear(hostsBox);
        hostsBox.appendChild(grid("Hosts", ["Host", "IP", "Role", "Process events"], c.hosts.map(function (x) {
          return { cells: [x.h, x.ip, x.role, c.procs.filter(function (p) { return p.h === x.h; }).length], btn: "Show processes on " + x.h, sel: st.f === x.h, on: function () { st.f = x.h; st.q = ""; inp.value = ""; ctx.act(id, "host|" + x.h); ctx.save(); draw(); } };
        })));
      }
      function open(p) {
        st.s = String(p.n); ctx.act(id, "proc|" + p.n); ctx.save(); draw();
        clear(det);
        var same = c.procs.filter(function (x) { return p.sha ? x.sha === p.sha : low(x.img) === low(p.img); }), on = [];
        same.forEach(function (x) { if (on.indexOf(x.h) < 0) on.push(x.h); });
        var dl = h("dl", "st-dl");
        [["Host", p.h], ["Time", p.t + " UTC"], ["User", p.user], ["Process", p.img], ["Parent", p.par], ["Command line", p.cmd]].concat(p.sha ? [["SHA-256", p.sha]] : []).forEach(function (r) { add(dl, h("dt", "", r[0]), h("dd", "", r[1])); });
        add(det, h("h4", "st-h4", "Process event " + p.n), dl, h("p", "st-mean", (p.sha ? "This hash" : "A program with this name") + " ran " + cnt2(same.length, "time", "times") + " on " + cnt2(on.length, "host", "hosts") + ": " + on.join(", ") + "."));
      }
      function draw() {
        drawHosts();
        var rs = rows().slice().sort(function (a, b) { return a.t < b.t ? -1 : a.t > b.t ? 1 : a.n - b.n; });
        clear(res);
        if (st.f || (st.q || "").trim().length >= 3) res.appendChild(grid("Process events", ["No.", "Time", "Host", "User", "Process", "Parent", "Command line"], rs.slice(0, 150).map(function (p) {
          return { cells: [p.n, p.t, p.h, p.user, p.img, p.par, p.cmd.length > 80 ? p.cmd.slice(0, 78) + "…" : p.cmd], btn: "Open process event " + p.n, sel: st.s === String(p.n), on: function () { open(p); } };
        })));
        cnt.textContent = st.f ? "Showing " + cnt2(rs.length, "process event", "process events") + " on " + st.f + "." : (st.q || "").trim().length >= 3 ? cnt2(rs.length, "match", "matches") + " across the fleet for “" + st.q.trim() + "”." : "";
      }
      form.addEventListener("submit", function (e) {
        e.preventDefault(); msg.textContent = "";
        var w = inp.value.trim().slice(0, 80);
        if (w.length < 3) { msg.textContent = "Type at least 3 characters."; return; }
        st.q = w; st.f = ""; ctx.act(id, "q|" + w); ctx.save(); draw();
      });
      if (st.q) inp.value = st.q;
      draw();
      var sp = st.s && c.procs.filter(function (x) { return String(x.n) === st.s; })[0]; if (sp) open(sp);
      asksUi(ctx, id, c, host);
    }
  };

  /* ---------- signin: cloud sign-in logs and MFA prompts ---------- */
  var SRES = ["success", "failure", "mfa_required", "interrupted"];
  var signin = {
    title: "Sign-in logs", tab: "Sign-ins",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.rows) || c.rows.length < 3 || c.rows.length > 200) return false;
      var seen = {};
      if (!c.rows.every(function (r) { var g = r && int(r.n, 1, 99999) && !seen[r.n] && hms(r.t) && str(r.user, 40) && ipOk(r.ip) && str(r.cc, 40) && str(r.app, 40) && SRES.indexOf(r.res) >= 0 && str(r.mfa, 40) && str(r.dev, 40) && ["yes", "no", "unknown"].indexOf(r.ok) >= 0 && fxOk(r); if (g) seen[r.n] = 1; return g; })) return false;
      if (c.mfa !== undefined && !(Array.isArray(c.mfa) && c.mfa.length <= 120 && c.mfa.every(function (m) { return m && hms(m.t) && str(m.user, 40) && str(m.method, 40) && ["approved", "denied", "no_response"].indexOf(m.res) >= 0 && int(m.prompt, 1, 99) && ipOk(m.ip) && fxOk(m); }))) return false;
      return asksOk(q, c, ds);
    },
    facts: function (q, c, s) {
      var a = s.split("|"), out = [];
      function hit(r) { fxOf(r).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); }
      if (a[0] === "f") { out.push("signin:filter"); if (a[1]) out.push("signin:user:" + low(a[1])); c.rows.forEach(function (r) { if ((!a[1] || r.user === a[1]) && (!a[2] || r.res === a[2]) && (!a[3] || r.cc === a[3])) hit(r); }); }
      else if (a[0] === "row") { var r = c.rows.filter(function (x) { return String(x.n) === a[1]; })[0]; if (r) { out.push("signin:row:" + r.n); hit(r); } }
      else if (a[0] === "mfa") { out.push("signin:mfa"); (c.mfa || []).forEach(function (m) { if (!a[1] || m.user === a[1]) hit(m); }); }
      return out;
    },
    parts: function (q, c, it) { return asksParts(c, it, "signin"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), bar = h("div", "st-bar", undefined, { role: "group", "aria-label": "Sign-in views" }), vS = h("button", "st-btn", "Sign-ins", { type: "button" }), vM = h("button", "st-btn", "MFA prompts (" + (c.mfa || []).length + ")", { type: "button" }), main = h("div");
      add(bar, vS); if (c.mfa && c.mfa.length) bar.appendChild(vM);
      add(host, h("p", "st-sub", "Cloud identity sign-ins: who signed in, from where, to which app, and how MFA went. Times are UTC."), bar, main);
      function users(l) { var u = []; l.forEach(function (r) { if (u.indexOf(r.user) < 0) u.push(r.user); }); return u.sort(); }
      function setV(v) { st.v = v; vS.setAttribute("aria-pressed", String(v !== "m")); vM.setAttribute("aria-pressed", String(v === "m")); (v === "m" ? drawM : drawS)(); }
      vS.addEventListener("click", function () { setV("s"); ctx.save(); });
      vM.addEventListener("click", function () { setV("m"); ctx.save(); });
      function drawS() {
        clear(main);
        var ccs = []; c.rows.forEach(function (r) { if (ccs.indexOf(r.cc) < 0) ccs.push(r.cc); }); ccs.sort();
        var form = h("form", "st-evf", undefined, { autocomplete: "off", "aria-label": "Filter sign-ins" });
        var sU = pickSel([["", "Every user"]].concat(users(c.rows).map(function (u) { return [u, u]; })), st.u || "", "User", "st-si-u"), sR = pickSel([["", "Any result"]].concat(SRES.map(function (r) { return [r, r.replace("_", " ")]; })), st.r || "", "Result", "st-si-r"), sC = pickSel([["", "Any country"]].concat(ccs.map(function (x) { return [x, x]; })), st.c || "", "Country", "st-si-c");
        var go = h("button", "st-btn", "Apply", { type: "submit" }), cnt = h("p", "st-sub", "", { role: "status" }), sum = h("div"), list2 = h("div"), det = h("div", "st-det", undefined, { "aria-live": "polite" });
        function lab(t, el2) { var l = h("label", "st-ask"); add(l, h("span", "", t)); l.appendChild(el2); return l; }
        add(form, lab("User", sU), lab("Result", sR), lab("Country", sC), add(h("div", "st-bar"), go));
        add(main, form, cnt, sum, list2, det);
        function rows() { return c.rows.filter(function (r) { return (!st.u || r.user === st.u) && (!st.r || r.res === st.r) && (!st.c || r.cc === st.c); }).sort(function (a, b) { return a.t < b.t ? -1 : a.t > b.t ? 1 : a.n - b.n; }); }
        function open(r) {
          st.o = String(r.n); ctx.act(id, "row|" + r.n); ctx.save(); draw();
          clear(det);
          var dl = h("dl", "st-dl");
          [["Time", r.t + " UTC"], ["User", r.user], ["IP address", r.ip], ["Country", r.cc], ["App", r.app], ["Result", r.res.replace("_", " ")], ["MFA", r.mfa], ["Device", r.dev], ["Managed device", r.ok]].forEach(function (x) { add(dl, h("dt", "", x[0]), h("dd", "", x[1])); });
          add(det, h("h4", "st-h4", "Sign-in " + r.n), dl);
        }
        function draw() {
          var rs = rows();
          clear(sum); clear(list2);
          if (st.u) {
            var by = {}, ord = [];
            c.rows.filter(function (r) { return r.user === st.u; }).forEach(function (r) { var k = r.cc + " · " + r.ip; if (!has(by, k)) { by[k] = [r.t, r.t, 0]; ord.push(k); } by[k][1] = r.t; by[k][2]++; });
            sum.appendChild(add(h("div", "st-box"), h("h4", "st-h4", "Where " + st.u + " signs in from"), grid("Locations for " + st.u, ["Country · IP", "First", "Last", "Sign-ins"], ord.map(function (k) { return { cells: [k, by[k][0], by[k][1], by[k][2]] }; }))));
          }
          list2.appendChild(grid("Sign-ins", ["No.", "Time", "User", "IP", "Country", "App", "Result", "MFA", "Managed"], rs.slice(0, 200).map(function (r) {
            return { cells: [r.n, r.t, r.user, r.ip, r.cc, r.app, r.res.replace("_", " "), r.mfa, r.ok], btn: "Open sign-in " + r.n, sel: st.o === String(r.n), on: function () { open(r); }, cls: r.res === "failure" || r.res === "interrupted" ? "st-r-fail" : "" };
          })));
          cnt.textContent = "Showing " + rs.length + " of " + c.rows.length + " sign-ins.";
        }
        form.addEventListener("submit", function (e) { e.preventDefault(); st.u = sU.value; st.r = sR.value; st.c = sC.value; ctx.act(id, "f|" + st.u + "|" + st.r + "|" + st.c); ctx.save(); draw(); });
        draw();
        var so = st.o && c.rows.filter(function (x) { return String(x.n) === st.o; })[0]; if (so) open(so);
        asksUi(ctx, id, c, main);
      }
      function drawM() {
        clear(main);
        var sU = pickSel([["", "Every user"]].concat(users(c.mfa).map(function (u) { return [u, u]; })), st.mu || "", "User", "st-si-mu"), sumB = h("div"), list2 = h("div");
        function lab(t, el2) { var l = h("label", "st-ask"); add(l, h("span", "", t)); l.appendChild(el2); return l; }
        sU.addEventListener("change", function () { st.mu = sU.value; ctx.act(id, "mfa|" + st.mu); ctx.save(); draw(); });
        add(main, h("p", "st-sub", "Every MFA prompt sent: the method, the user's answer and the address the sign-in came from."), lab("User", sU), sumB, list2);
        function draw() {
          var ms = c.mfa.filter(function (m) { return !st.mu || m.user === st.mu; }).sort(function (a, b) { return a.t < b.t ? -1 : a.t > b.t ? 1 : 0; });
          clear(sumB); clear(list2);
          var by = {}, ord = [];
          ms.forEach(function (m) { if (!has(by, m.user)) { by[m.user] = [0, 0, m.t, m.t]; ord.push(m.user); } var b2 = by[m.user]; b2[0]++; if (m.res === "approved") b2[1]++; b2[3] = m.t; });
          sumB.appendChild(add(h("div", "st-box"), h("h4", "st-h4", "Prompts per user"), grid("Prompts per user", ["User", "Prompts", "Approved", "First", "Last"], ord.map(function (u) { return { cells: [u, by[u][0], by[u][1], by[u][2], by[u][3]] }; }))));
          list2.appendChild(grid("MFA prompts", ["Time", "User", "Method", "Prompt", "Answer", "IP"], ms.map(function (m) { return { cells: [m.t, m.user, m.method, m.prompt, m.res.replace("_", " "), m.ip], cls: m.res === "approved" ? "" : "st-r-fail" }; })));
        }
        draw();
        asksUi(ctx, id, c, main);
      }
      setV(st.v === "m" && c.mfa && c.mfa.length ? "m" : "s");
    }
  };

  /* ---------- art: forensic artifact collection per host (tasks, services, Run keys, LSASS access, recent programs) ---------- */
  var ARTC = [["task", "Scheduled tasks"], ["svc", "Services"], ["run", "Run keys"], ["lsass", "LSASS access"], ["recent", "Recent programs"]];
  function artItems(c) { var o = []; c.hosts.forEach(function (x) { ARTC.forEach(function (k) { (x.cats[k[0]] || []).forEach(function (it) { o.push({ h: x.h, k: k[0], it: it }); }); }); }); return o; }
  var art = {
    title: "Forensic artifacts", tab: "Artifacts",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.hosts) || c.hosts.length < 1 || c.hosts.length > 8) return false;
      var hs = {}, ids = {}, n = 0;
      if (!c.hosts.every(function (x) {
        if (!x || !hostOk(x.h) || hs[x.h] || !x.cats || typeof x.cats !== "object" || Array.isArray(x.cats)) return false;
        hs[x.h] = 1;
        return Object.keys(x.cats).every(function (k) {
          return ARTC.some(function (a) { return a[0] === k; }) && Array.isArray(x.cats[k]) && x.cats[k].length <= 12 && x.cats[k].every(function (it) {
            var g = it && idOk(it.id) && !ids[it.id] && str(it.name, 100) && str(it.path, 260) && str(it.by, 60) && hms(it.at) && (it.sig === "yes" || it.sig === "no") && fxOk(it);
            if (g) { ids[it.id] = 1; n++; } return g;
          });
        });
      })) return false;
      if (n < 3) return false;
      if (c.ans !== undefined && !(Array.isArray(c.ans) && c.ans.length >= 1 && c.ans.length < n && c.ans.every(function (i) { return ids[i]; }) && specOk(q, c, ds))) return false;
      return asksOk(q, c, ds);
    },
    facts: function (q, c, s) {
      var a = s.split("|"), out = [];
      if (a[0] === "view") {
        out.push("art:" + low(a[1] || "") + ":" + (a[2] || ""));
        var x = c.hosts.filter(function (z) { return z.h === a[1]; })[0];
        if (x) (x.cats[a[2]] || []).forEach(function (it) { fxOf(it).forEach(function (f) { if (out.indexOf(f) < 0) out.push(f); }); });
      } else if (a[0] === "mark") out.push("art:mark");
      return out;
    },
    parts: function (q, c, it) {
      var out = asksParts(c, it, "art");
      if (!c.ans) return out;
      var st = (it.pick.px || {}).art || {}, got = idList(st.m), all = artItems(c);
      function lab(i) { var z = all.filter(function (y) { return y.it.id === i; })[0]; return z ? z.h + ": " + z.it.name : i; }
      return [partOf(c, got.length > 0 && got.slice().sort().join(",") === c.ans.slice().sort().join(","), c.ans.map(lab).join("; "), got.length ? got.map(lab).join("; ") : "nothing marked")].concat(out);
    },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), hb = h("div", "st-bar", undefined, { role: "group", "aria-label": "Hosts" }), cb = h("div", "st-bar", undefined, { role: "group", "aria-label": "Artifact types" }), tbl = h("div"), cnt = h("p", "st-sub", "", { role: "status" });
      if (!st.h || !c.hosts.some(function (x) { return x.h === st.h; })) st.h = c.hosts[0].h;
      add(host, h("p", "st-sub", "A triage collection from each host: what starts automatically, what touched LSASS (where Windows keeps credentials) and what ran recently." + (c.ans ? " " + c.t + " Mark each entry that doesn't belong." : "")), hb, cb, cnt, tbl);
      function curHost() { return c.hosts.filter(function (x) { return x.h === st.h; })[0]; }
      function cats() { var x = curHost(); return ARTC.filter(function (k) { return (x.cats[k[0]] || []).length; }); }
      function draw() {
        clear(hb); clear(cb); clear(tbl);
        c.hosts.forEach(function (x) { var b = h("button", "st-btn", x.h, { type: "button", "aria-pressed": String(x.h === st.h) }); b.addEventListener("click", function () { st.h = x.h; st.k = ""; draw(); if (st.k) ctx.act(id, "view|" + st.h + "|" + st.k); ctx.save(); }); hb.appendChild(b); });
        var ks = cats();
        if (!st.k || !ks.some(function (k) { return k[0] === st.k; })) st.k = ks.length ? ks[0][0] : "";
        ks.forEach(function (k) { var b = h("button", "st-btn", k[1] + " (" + curHost().cats[k[0]].length + ")", { type: "button", "aria-pressed": String(k[0] === st.k) }); b.addEventListener("click", function () { st.k = k[0]; ctx.act(id, "view|" + st.h + "|" + st.k); ctx.save(); draw(); }); cb.appendChild(b); });
        if (!st.k) { cnt.textContent = "Nothing collected on " + st.h + "."; return; }
        var items = curHost().cats[st.k], got = idList(st.m);
        var w = h("div", "st-scroll", undefined, { role: "region", "aria-label": st.h + " " + st.k, tabindex: "0" }), t2 = h("table", "st-tab"), th = h("thead"), tr = h("tr"), bd = h("tbody");
        ["Name", st.k === "lsass" ? "Program that opened LSASS" : "Runs / path", "Created by", "Time", "Signed"].concat(c.ans ? ["Doesn't belong?"] : []).forEach(function (x) { tr.appendChild(h("th", "", x, { scope: "col" })); });
        items.forEach(function (it) {
          var row = h("tr", it.sig === "no" ? "st-r-fail" : "");
          [it.name, it.path, it.by, it.at, it.sig].forEach(function (x) { row.appendChild(h("td", "", x)); });
          if (c.ans) {
            var on = got.indexOf(it.id) >= 0, b = h("button", "st-btn", on ? "Marked" : "Mark", { type: "button", "aria-pressed": String(on), "aria-label": "Doesn't belong: " + st.h + " " + it.name, "data-lk": "" });
            if (ctx.up()) b.disabled = true;
            b.addEventListener("click", function () { var l = idList(st.m), j = l.indexOf(it.id); if (j >= 0) l.splice(j, 1); else if (l.length < 12) l.push(it.id); st.m = l.join(","); ctx.act(id, "mark|"); ctx.save(); draw(); var f = tbl.querySelector("[aria-label=\"Doesn't belong: " + st.h + " " + it.name.replace(/"/g, "") + "\"]"); if (f) f.focus(); });
            row.appendChild(add(h("td"), b));
          }
          bd.appendChild(row);
        });
        tbl.appendChild(add(w, add(t2, add(th, tr), bd)));
        cnt.textContent = st.h + ": " + cnt2(items.length, "entry", "entries") + (c.ans ? ". " + cnt2(got.length, "entry", "entries") + " marked across all hosts." : ".");
      }
      draw();
      asksUi(ctx, id, c, host);
    }
  };

  /* ======== v2.109: DLP console, audit log console, case board ======== */
  function binOf(t, w) { var p = t.split(":"), m = +p[0] * 60 + +p[1], b = m - (m % w); return (b < 600 ? "0" : "") + Math.floor(b / 60) + ":" + (b % 60 < 10 ? "0" : "") + (b % 60); }
  function sumBy(rows, key) { var o = {}, ord = []; rows.forEach(function (r) { var k = key(r); if (!has(o, k)) { o[k] = 0; ord.push(k); } o[k] += r.qty !== undefined ? r.qty : r.cnt; }); return { o: o, ord: ord }; }
  function fmtN(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  /* ---------- dlp: data-loss console (who moved how much data where, charted over time) ---------- */
  var DACT = ["read", "upload", "export", "mail", "print", "copy"], DUNIT = ["files", "MB", "KB", "rows", "pages"];
  var dlp = {
    title: "DLP console", tab: "DLP",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.rows) || c.rows.length < 3 || c.rows.length > 200 || (c.bin !== undefined && [1, 5, 10, 15].indexOf(c.bin) < 0)) return false;
      var seen = {};
      return c.rows.every(function (r) { var g = r && int(r.n, 1, 99999) && !seen[r.n] && hms(r.t) && str(r.who, 40) && str(r.src, 40) && str(r.dest, 80) && DACT.indexOf(r.act) >= 0 && int(r.qty, 0, 99999999) && DUNIT.indexOf(r.unit) >= 0 && (r.pol === undefined || str(r.pol, 80)) && fxOk(r); if (g) seen[r.n] = 1; return g; }) && asksOk(q, c, ds);
    },
    facts: function (q, c, s) {
      var a = s.split("|"), out = [];
      function hit(r) { fxOf(r).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); }
      if (a[0] === "f") { out.push("dlp:filter"); if (a[1]) out.push("dlp:who:" + low(a[1])); c.rows.forEach(function (r) { if ((!a[1] || r.who === a[1]) && (!a[2] || r.act === a[2])) hit(r); }); }
      else if (a[0] === "row") { var r = c.rows.filter(function (x) { return String(x.n) === a[1]; })[0]; if (r) { out.push("dlp:row:" + r.n); hit(r); } }
      return out;
    },
    parts: function (q, c, it) { return asksParts(c, it, "dlp"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), w = c.bin || 5, form = h("form", "st-evf", undefined, { autocomplete: "off", "aria-label": "Filter data movement" });
      var whos = []; c.rows.forEach(function (r) { if (whos.indexOf(r.who) < 0) whos.push(r.who); }); whos.sort();
      var acts = DACT.filter(function (x) { return c.rows.some(function (r) { return r.act === x; }); });
      var sW = pickSel([["", "Everyone"]].concat(whos.map(function (x) { return [x, x]; })), st.w || "", "User or account", "st-dl-w"), sA = pickSel([["", "Any action"]].concat(acts.map(function (x) { return [x, x]; })), st.a || "", "Action", "st-dl-a");
      var go = h("button", "st-btn", "Apply", { type: "submit" }), cnt = h("p", "st-sub", "", { role: "status" }), chart = h("div"), tot = h("div"), list2 = h("div"), det = h("div", "st-det", undefined, { "aria-live": "polite" });
      function lab(t, e2) { var l = h("label", "st-ask"); add(l, h("span", "", t)); l.appendChild(e2); return l; }
      add(form, lab("User or account", sW), lab("Action", sA), add(h("div", "st-bar"), go));
      add(host, h("p", "st-sub", "Every file read, upload, export, mail, print and copy the DLP agents saw. Filter by who and what, then read the chart and the totals. Times are UTC, " + w + "-minute bars."), form, cnt, chart, tot, list2, det);
      function rows() { return c.rows.filter(function (r) { return (!st.w || r.who === st.w) && (!st.a || r.act === st.a); }).sort(function (a, b) { return a.t < b.t ? -1 : a.t > b.t ? 1 : a.n - b.n; }); }
      function open(r) {
        st.o = String(r.n); ctx.act(id, "row|" + r.n); ctx.save(); draw();
        clear(det);
        var dl = h("dl", "st-dl");
        [["Time", r.t + " UTC"], ["Who", r.who], ["From", r.src], ["To / object", r.dest], ["Action", r.act], ["Amount", fmtN(r.qty) + " " + r.unit]].concat(r.pol ? [["Policy", r.pol]] : []).forEach(function (x) { add(dl, h("dt", "", x[0]), h("dd", "", x[1])); });
        add(det, h("h4", "st-h4", "Event " + r.n), dl);
      }
      function draw() {
        var rs = rows(), units = [];
        rs.forEach(function (r) { if (units.indexOf(r.unit) < 0) units.push(r.unit); });
        clear(chart); clear(tot); clear(list2);
        if (units.length === 1 && rs.length) {   /* one unit: chart it (bars plus the same numbers as a table, for screen readers and small screens) */
          var by = sumBy(rs, function (r) { return binOf(r.t, w); }), mx = Math.max.apply(null, by.ord.map(function (k) { return by.o[k]; })) || 1, hist = h("div", "st-hist", undefined, { "aria-hidden": "true" });
          by.ord.forEach(function (k) { hist.appendChild(h("span", "st-hb", undefined, { style: "height:" + Math.max(2, Math.round(by.o[k] * 100 / mx)) + "%", title: k + " " + fmtN(by.o[k]) + " " + units[0] })); });
          chart.appendChild(add(h("div", "st-box"), h("h4", "st-h4", units[0] + " per " + w + " minutes"), hist, grid("Amount per " + w + " minutes", ["From", units[0]], by.ord.map(function (k) { return { cells: [k, fmtN(by.o[k])] }; }))));
        } else if (rs.length) chart.appendChild(h("p", "st-sub", "These events mix " + units.join(", ") + ". Pick one action (or one person) to chart them."));
        var tt = sumBy(rs, function (r) { return r.who + " | " + r.act + " | " + r.dest + " | " + r.unit; });
        tot.appendChild(add(h("div", "st-box"), h("h4", "st-h4", "Totals"), grid("Totals", ["Who", "Action", "To / object", "Total"], tt.ord.map(function (k) { var p = k.split(" | "); return { cells: [p[0], p[1], p[2], fmtN(tt.o[k]) + " " + p[3]] }; }))));
        list2.appendChild(grid("Events", ["No.", "Time", "Who", "Action", "To / object", "Amount"], rs.slice(0, 200).map(function (r) {
          return { cells: [r.n, r.t, r.who, r.act, r.dest, fmtN(r.qty) + " " + r.unit], btn: "Open event " + r.n, sel: st.o === String(r.n), on: function () { open(r); }, cls: r.pol ? "st-r-fail" : "" };
        })));
        cnt.textContent = "Showing " + rs.length + " of " + c.rows.length + " events.";
      }
      form.addEventListener("submit", function (e) { e.preventDefault(); st.w = sW.value; st.a = sA.value; ctx.act(id, "f|" + st.w + "|" + st.a); ctx.save(); draw(); });
      draw();
      var so = st.o && c.rows.filter(function (x) { return String(x.n) === st.o; })[0]; if (so) open(so);
      asksUi(ctx, id, c, host);
    }
  };

  /* ---------- audit: an application or cloud audit trail, with each role's allowed actions ---------- */
  var audit = {
    title: "Audit log console", tab: "Audit",
    valid: function (q, c, ds) {
      if (!c || !str(c.src, 60) || !Array.isArray(c.recs) || c.recs.length < 3 || c.recs.length > 200 || !c.allow || typeof c.allow !== "object" || Array.isArray(c.allow)) return false;
      var roles = Object.keys(c.allow), seen = {};
      if (!roles.length || roles.length > 12 || !roles.every(function (r) { return str(r, 40) && Array.isArray(c.allow[r]) && c.allow[r].length <= 10 && c.allow[r].every(function (x) { return str(x, 60); }); })) return false;
      return c.recs.every(function (r) { var g = r && int(r.n, 1, 99999) && !seen[r.n] && hms(r.t) && str(r.user, 40) && has(c.allow, r.role) && str(r.act, 30) && str(r.obj, 60) && int(r.cnt, 0, 9999999) && ipOk(r.ip) && (r.tk === undefined || str(r.tk, 40)) && fxOk(r); if (g) seen[r.n] = 1; return g; }) && asksOk(q, c, ds);
    },
    facts: function (q, c, s) {
      var a = s.split("|"), out = [];
      function hit(r) { fxOf(r).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); }
      if (a[0] === "f") { out.push("audit:filter"); if (a[1]) out.push("audit:user:" + low(a[1])); if (a[3] === "1") out.push("audit:outside"); c.recs.forEach(function (r) { if ((!a[1] || r.user === a[1]) && (!a[2] || r.act === a[2]) && (a[3] !== "1" || outside(c, r))) hit(r); }); }
      else if (a[0] === "row") { var r = c.recs.filter(function (x) { return String(x.n) === a[1]; })[0]; if (r) { out.push("audit:row:" + r.n); hit(r); } }
      else if (a[0] === "roles") out.push("audit:roles");
      return out;
    },
    parts: function (q, c, it) { return asksParts(c, it, "audit"); },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), form = h("form", "st-evf", undefined, { autocomplete: "off", "aria-label": "Filter audit records" });
      var us = [], acts = []; c.recs.forEach(function (r) { if (us.indexOf(r.user) < 0) us.push(r.user); if (acts.indexOf(r.act) < 0) acts.push(r.act); }); us.sort(); acts.sort();
      var sU = pickSel([["", "Every user"]].concat(us.map(function (x) { return [x, x]; })), st.u || "", "User", "st-au-u"), sA = pickSel([["", "Any action"]].concat(acts.map(function (x) { return [x, x]; })), st.a || "", "Action", "st-au-a");
      var cb = h("input", "", undefined, { type: "checkbox", id: "st-au-x" }), cbl = h("label", "st-chk", undefined, { "for": "st-au-x" }); cb.checked = st.x === "1"; add(cbl, cb, h("span", "", "Only actions outside the user's role"));
      var go = h("button", "st-btn", "Apply", { type: "submit" }), rb = h("button", "st-btn", "Show what each role may do", { type: "button", "aria-expanded": String(st.r === "1"), "aria-controls": "st-au-roles" }), rbox = h("div", "st-box", undefined, { id: "st-au-roles" });
      var cnt = h("p", "st-sub", "", { role: "status" }), sum = h("div"), list2 = h("div"), det = h("div", "st-det", undefined, { "aria-live": "polite" });
      function lab(t, e2) { var l = h("label", "st-ask"); add(l, h("span", "", t)); l.appendChild(e2); return l; }
      add(form, lab("User", sU), lab("Action", sA), cbl, add(h("div", "st-bar"), go));
      add(host, h("p", "st-sub", "Audit trail from " + c.src + ": who did what to which object, how many records, from where, under which ticket. Times are UTC."), add(h("div", "st-bar"), rb), rbox, form, cnt, sum, list2, det);
      function drawRoles() {
        rbox.hidden = st.r !== "1"; rb.setAttribute("aria-expanded", String(st.r === "1")); clear(rbox);
        if (st.r === "1") add(rbox, h("h4", "st-h4", "What each role may do"), grid("Roles", ["Role", "Allowed"], Object.keys(c.allow).map(function (r) { return { cells: [r, c.allow[r].length ? c.allow[r].join(", ") : "nothing in this system"] }; })));
      }
      rb.addEventListener("click", function () { st.r = st.r === "1" ? "" : "1"; if (st.r) ctx.act(id, "roles|"); ctx.save(); drawRoles(); });
      function rows() { return c.recs.filter(function (r) { return (!st.u || r.user === st.u) && (!st.a || r.act === st.a) && (st.x !== "1" || outside(c, r)); }).sort(function (a, b) { return a.t < b.t ? -1 : a.t > b.t ? 1 : a.n - b.n; }); }
      function open(r) {
        st.o = String(r.n); ctx.act(id, "row|" + r.n); ctx.save(); draw();
        clear(det);
        var dl = h("dl", "st-dl");
        [["Time", r.t + " UTC"], ["User", r.user], ["Role", r.role], ["Action", r.act], ["Object", r.obj], ["Records", fmtN(r.cnt)], ["From", r.ip], ["Ticket", r.tk || "none"], ["Inside the role?", outside(c, r) ? "No: the role doesn't allow " + r.act + " on " + r.obj : "Yes"]].forEach(function (x) { add(dl, h("dt", "", x[0]), h("dd", "", x[1])); });
        add(det, h("h4", "st-h4", "Record " + r.n), dl);
      }
      function draw() {
        var rs = rows(); clear(sum); clear(list2);
        var by = sumBy(rs, function (r) { return r.user + " | " + r.act + " | " + r.obj; });
        sum.appendChild(add(h("div", "st-box"), h("h4", "st-h4", "Summary"), grid("Summary by user, action and object", ["User", "Action", "Object", "Records"], by.ord.map(function (k) { var p = k.split(" | "); return { cells: [p[0], p[1], p[2], fmtN(by.o[k])] }; }))));
        list2.appendChild(grid("Audit records", ["No.", "Time", "User", "Role", "Action", "Object", "Records", "Ticket"], rs.slice(0, 200).map(function (r) {
          return { cells: [r.n, r.t, r.user, r.role, r.act, r.obj, fmtN(r.cnt), r.tk || "none"], btn: "Open record " + r.n, sel: st.o === String(r.n), on: function () { open(r); }, cls: outside(c, r) ? "st-r-fail" : "" };
        })));
        cnt.textContent = "Showing " + rs.length + " of " + c.recs.length + " records" + (st.x === "1" ? " outside their role." : ".");
      }
      form.addEventListener("submit", function (e) { e.preventDefault(); st.u = sU.value; st.a = sA.value; st.x = cb.checked ? "1" : ""; ctx.act(id, "f|" + st.u + "|" + st.a + "|" + st.x); ctx.save(); draw(); });
      drawRoles(); draw();
      var so = st.o && c.recs.filter(function (x) { return String(x.n) === st.o; })[0]; if (so) open(so);
      asksUi(ctx, id, c, host);
    }
  };
  function outside(c, r) { var al = c.allow[r.role] || []; return al.indexOf(r.act + " " + r.obj) < 0 && al.indexOf(r.act + " *") < 0; }

  /* ---------- board: a case board (sort alerts into cases, pick what to work first) ---------- */
  var board = {
    title: "Case board", tab: "Board",
    valid: function (q, c, ds) {
      if (!c || !Array.isArray(c.cards) || c.cards.length < 3 || c.cards.length > 10 || !Array.isArray(c.cols) || c.cols.length < 2 || c.cols.length > 4 || !c.ans || typeof c.ans !== "object") return false;
      var cs = {}, ks = {};
      if (!c.cols.every(function (x) { var g = x && idOk(x.id) && !ks[x.id] && str(x.t, 60); if (g) ks[x.id] = 1; return g; })) return false;
      if (!c.cards.every(function (x) { var g = x && idOk(x.id) && !cs[x.id] && str(x.t, 120) && (x.sub === undefined || str(x.sub, 120)); if (g) cs[x.id] = 1; return g; })) return false;
      if (!c.cards.every(function (x) { return has(ks, c.ans[x.id]); }) || Object.keys(c.ans).length !== c.cards.length) return false;
      if (c.first !== undefined && !(c.first && has(cs, c.first.ans) && specOk(q, c.first, ds))) return false;
      return specOk(q, c, ds) && asksOk(q, c, ds);
    },
    facts: function (q, c, s) { var a = s.split("|"); return a[0] === "move" ? ["board:move"] : a[0] === "first" ? ["board:first"] : []; },
    parts: function (q, c, it) {
      var st = (it.pick.px || {}).board || {}, got = placed(st), out = [];
      function col(i) { var z = c.cols.filter(function (x) { return x.id === i; })[0]; return z ? z.t : "not placed"; }
      var wrong = c.cards.filter(function (x) { return got[x.id] !== c.ans[x.id]; });
      out.push(partOf(c, !wrong.length, c.cards.map(function (x) { return x.t + " → " + col(c.ans[x.id]); }).join("; "), Object.keys(got).length ? (wrong.length ? cnt2(wrong.length, "card", "cards") + " in the wrong column: " + wrong.map(function (x) { return x.t + " → " + col(got[x.id]); }).join("; ") : "all placed right") : "nothing placed"));
      if (c.first) { var f = c.cards.filter(function (x) { return x.id === st.f; })[0], fa = c.cards.filter(function (x) { return x.id === c.first.ans; })[0]; out.push(partOf(c.first, st.f === c.first.ans, fa.t, f ? f.t : "nothing picked")); }
      return out.concat(asksParts(c, it, "board"));
    },
    render: function (ctx, c, host, id) {
      var st = ctx.st(id), ul = h("ul", "st-acts", undefined, { "aria-label": "Cards" }), cnt = h("p", "st-sub", "", { role: "status" });
      add(host, h("p", "st-sub", c.t + " Put each card in a column" + (c.first ? ", then mark the one card to work first." : ".")), cnt, ul);
      function draw() {
        var got = placed(st); clear(ul);
        c.cards.forEach(function (x) {
          var li = h("li", "st-ai" + (st.f === x.id ? " on" : "")), row = h("div", "st-actl");
          var sel = pickSel([["", "Not placed yet"]].concat(c.cols.map(function (k) { return [k.id, k.t]; })), got[x.id] || "", "Column for: " + x.t, "st-bd-" + x.id);
          if (ctx.up()) sel.disabled = true;
          sel.addEventListener("change", function () { var g = placed(st); if (sel.value) g[x.id] = sel.value; else delete g[x.id]; st.a = Object.keys(g).map(function (k) { return k + ":" + g[k]; }).join(","); ctx.act(id, "move|"); ctx.save(); draw(); var f = host.querySelector("#st-bd-" + x.id); if (f) f.focus(); });
          add(row, add(h("span"), h("b", "", x.t), x.sub ? h("span", "st-sub", " " + x.sub) : null));
          if (c.first) {
            var on = st.f === x.id, b = h("button", "st-btn", on ? "Working first" : "Work first", { type: "button", "aria-pressed": String(on), "aria-label": "Work first: " + x.t, id: "st-bf-" + x.id });
            if (ctx.up()) b.disabled = true;
            b.addEventListener("click", function () { st.f = st.f === x.id ? "" : x.id; ctx.act(id, "first|"); ctx.save(); draw(); var f = host.querySelector("#st-bf-" + x.id); if (f) f.focus(); });
            row.appendChild(b);
          }
          ul.appendChild(add(li, row, add(h("label", "st-ask"), h("span", "", "Column"), sel)));
        });
        var n = Object.keys(placed(st)).length;
        cnt.textContent = n + " of " + c.cards.length + " cards placed." + (c.first ? (st.f ? " One card marked to work first." : " No card marked to work first yet.") : "");
      }
      draw();
      asksUi(ctx, id, c, host);
    }
  };
  function placed(st) { var o = {}; idList(st.a).forEach(function (p) { var k = p.split(":"); if (k.length === 2 && idOk(k[0]) && idOk(k[1])) o[k[0]] = k[1]; }); return o; }

  /* ---------- styles: no animation or transition anywhere ---------- */
  var CSS = ".st-box{border:1px solid var(--v-line);border-radius:10px;padding:10px;margin-top:10px;display:grid;gap:8px;min-width:0}.st-h4{margin:10px 0 6px;font:600 11px var(--f-ui);letter-spacing:.1em;text-transform:uppercase;color:var(--v-muted)}.st-box>.st-h4{margin-top:0}.st-h5{margin:6px 0 2px;font:600 12px var(--f-ui)}" +
    ".st-sub{margin:0;font:400 12px/1.5 var(--f-ui);color:var(--v-muted);overflow-wrap:anywhere}.st-mean{margin:6px 0 0;font:500 12.5px/1.5 var(--f-ui);min-height:1.2em}.st-err{margin:6px 0 0;font:600 12.5px var(--f-ui);color:#ff8a7a}" +
    ".st-btn{min-height:44px;min-width:44px;padding:0 12px;border:1px solid var(--v-line);border-radius:8px;background:none;color:inherit;font:600 12.5px var(--f-ui);cursor:pointer}.st-btn[aria-pressed=true],.st-btn[aria-expanded=true]{border-color:var(--v-accent);background:color-mix(in srgb,var(--v-accent) 16%,transparent)}.st-btn:disabled{opacity:.45;cursor:default}" +
    ".st-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.st-bar select{flex:1 1 140px}.st-scroll{overflow:auto;max-height:280px;border:1px solid var(--v-line);border-radius:8px}" +
    ".st-mail{display:grid;gap:10px;min-width:0}.st-list,.st-hdrs,.st-lks{list-style:none;margin:0;padding:0;display:grid;gap:6px}.st-row,.st-hd{display:block;width:100%;min-height:44px;text-align:left;border:1px solid var(--v-line);border-radius:8px;background:none;color:inherit;padding:6px 10px;font:400 12.5px/1.45 var(--f-ui);cursor:pointer;overflow-wrap:anywhere}" +
    ".st-row[aria-pressed=true],.st-hd[aria-pressed=true]{border-color:var(--v-accent);background:color-mix(in srgb,var(--v-accent) 16%,transparent)}.st-row b{display:block}.st-hd{font:400 11.5px/1.5 var(--f-mono)}.st-mailcard{border:1px solid var(--v-line);border-radius:10px;padding:10px;display:grid;gap:6px;font:400 13px/1.55 var(--f-ui)}.st-mailcard p{margin:0;overflow-wrap:anywhere}" +
    ".st-tgt{font:400 12px var(--f-mono);overflow-wrap:anywhere;display:block;margin-top:4px}.st-tgt[hidden]{display:none}.st-lks li{display:grid;gap:4px}.st-att{display:grid;gap:6px;border-top:1px dashed var(--v-line);padding-top:8px}" +
    ".st-tab{border-collapse:collapse;width:100%;font:400 11.5px/1.5 var(--f-mono)}.st-tab caption{text-align:left;padding:6px 8px}.st-tab th,.st-tab td{padding:4px 8px;border-bottom:1px solid var(--v-line);text-align:left;vertical-align:top;overflow-wrap:anywhere}.st-tab th{position:sticky;top:0;background:var(--v-bg,#0f1318);font-weight:600}.st-no{padding:0 6px}" +
    ".st-r-tcp{background:color-mix(in srgb,#5fb3ff 12%,transparent)}.st-r-udp{background:color-mix(in srgb,#e6b422 12%,transparent)}.st-r-dns{background:color-mix(in srgb,#2dd4bf 12%,transparent)}.st-r-http{background:color-mix(in srgb,#7be0a2 14%,transparent)}.st-r-tls{background:color-mix(in srgb,#b794f6 14%,transparent)}.st-r-icmp{background:color-mix(in srgb,#ff8a7a 14%,transparent)}" +
    ".st-filter{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px 8px;align-items:center}.st-filter label{grid-column:1/-1}.st-filter input,.st-ask input,.st-ask select,.st-bar select,.st-ta{min-height:44px;width:100%;box-sizing:border-box;border:1px solid var(--v-line);border-radius:8px;background:transparent;color:inherit;padding:0 10px;font:400 13px var(--f-mono)}.st-ta{padding:8px 10px;min-height:84px}.st-ask select option,.st-bar select option{background:#161b22;color:#eef0f3}" +
    ".st-layer{margin:4px 0;font:400 12px/1.5 var(--f-mono)}.st-layer summary{cursor:pointer;min-height:24px;font-weight:600}.st-layer ul{margin:2px 0 0;padding-left:18px}.st-hex{margin:0;padding:8px;border:1px solid var(--v-line);border-radius:8px;background:#0a0d11;color:#d6dbe2;font:400 11.5px/1.5 var(--f-mono);overflow:auto;max-height:220px;white-space:pre-wrap;overflow-wrap:anywhere}.st-follow{display:grid;gap:6px;margin-top:8px}" +
    ".st-tree,.st-tree ul{list-style:none;margin:0;padding:0}.st-tree ul{padding-left:18px}.st-ti{outline-offset:-2px}.st-tl{display:flex;align-items:center;min-height:44px;padding:0 8px;font:500 12.5px/1.5 var(--f-mono);overflow-wrap:anywhere;cursor:pointer}.st-ti[aria-selected=true]>.st-tl{background:color-mix(in srgb,var(--v-accent) 16%,transparent);border-radius:6px}" +
    ".st-dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 10px;margin:0;font:400 12.5px/1.5 var(--f-ui)}.st-dl dt{font-weight:600}.st-dl dd{margin:0;overflow-wrap:anywhere;font-family:var(--f-mono)}.st-det ul{margin:0;padding-left:18px;font:400 12px/1.5 var(--f-mono);overflow-wrap:anywhere}" +
    ".st-rec{margin:0;padding-left:22px;display:grid;gap:6px}.st-step{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.st-sn{font:600 12.5px var(--f-ui);min-width:120px}.st-asks{display:grid;gap:10px}.st-ask{display:grid;gap:4px;font:600 12px var(--f-ui)}" +
    ".st-evf{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;align-items:end}.st-cheat{font-size:11.5px}.st-r-fail{background:color-mix(in srgb,#ff8a7a 12%,transparent)}" +
    ".st-raw{max-height:240px;padding:6px 8px;font:400 11.5px/1.55 var(--f-mono)}.st-ll{white-space:pre-wrap;overflow-wrap:anywhere}.st-w-bad{color:#ff8a7a;font-weight:600}.st-w-ok{color:#7be0a2;font-weight:600}.st-w-ip{color:#5fb3ff}.st-w-ts{color:var(--v-muted)}.st-sho{min-height:60px;max-height:300px}" +
    ".st-hist{display:flex;align-items:flex-end;gap:3px;height:56px;padding:4px;border:1px solid var(--v-line);border-radius:8px;margin:6px 0}.st-hb{flex:1 1 0;min-height:1px;background:color-mix(in srgb,var(--v-accent) 70%,transparent);border-radius:2px 2px 0 0}" +
    ".st-dsc{display:grid;grid-template-columns:minmax(150px,220px) minmax(0,1fr);gap:10px;min-width:0}.st-side{min-width:0;font:400 12px var(--f-ui)}.st-side ul{list-style:none;margin:4px 0 8px;padding:0;display:grid;gap:4px}.st-side li{display:flex;align-items:center;gap:4px;min-width:0}.st-fv{flex:1 1 auto;min-width:0;overflow-wrap:anywhere;font-family:var(--f-mono);font-size:11.5px}.st-pm{padding:0;min-width:44px}.st-fd summary{cursor:pointer;min-height:32px;display:flex;align-items:center;font-weight:600;overflow-wrap:anywhere}" +
    ".st-docs{display:grid;gap:6px;min-width:0}.st-doc{border:1px solid var(--v-line);border-radius:8px;padding:4px 8px;min-width:0}.st-doc summary{cursor:pointer;min-height:32px;font:400 11.5px/1.5 var(--f-mono);overflow-wrap:anywhere}" +
    ".st-top{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.st-top .st-box{margin-top:0}.st-bars{list-style:none;margin:0;padding:0;display:grid;gap:6px}.st-barrow{display:grid;gap:4px}.st-barl{font:400 12px var(--f-mono);overflow-wrap:anywhere}.st-bart{display:block;height:6px;border-radius:3px;background:color-mix(in srgb,var(--v-line) 60%,transparent)}.st-barf{display:block;height:6px;border-radius:3px;background:var(--v-accent)}" +
    ".st-rules{list-style:none;margin:0;padding:0;display:grid;gap:6px}.st-rule{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font:400 12.5px/1.5 var(--f-ui)}.st-rule span{flex:1 1 200px}" +
    ".st-toks{display:flex;flex-wrap:wrap;gap:4px;font:400 12px var(--f-mono)}.st-tok{min-height:44px;min-width:44px;padding:0 8px;border:1px solid var(--v-line);border-radius:6px;background:none;color:inherit;font:inherit;cursor:pointer;overflow-wrap:anywhere}.st-tok[aria-pressed=true]{border-color:#e6b422;background:color-mix(in srgb,#e6b422 22%,transparent)}" +
    ".st-chat{list-style:none;margin:0;padding:0;display:grid;gap:8px;font:400 13px/1.55 var(--f-ui)}.st-chat li{padding:8px 10px;border-radius:10px;max-width:90%;overflow-wrap:anywhere}.st-msg-u{background:color-mix(in srgb,var(--v-line) 45%,transparent)}.st-msg-me{justify-self:end;background:color-mix(in srgb,var(--v-accent) 18%,transparent)}.st-qs{display:grid;gap:6px}" +
    ".st-acts{list-style:none;margin:0;padding:0;display:grid;gap:8px}.st-ai{border:1px solid var(--v-line);border-radius:10px;padding:8px 10px}.st-ai.on{border-color:var(--v-accent)}.st-actl{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;font:500 13px/1.5 var(--f-ui)}.st-actl span{flex:1 1 200px}" +
    ".st-att{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}.st-attc{display:grid;gap:6px;align-content:start}.st-attc .st-h4{margin:0}.st-attt{display:grid;gap:2px;text-align:left;min-height:44px;padding:6px 8px;border:1px solid var(--v-line);border-radius:8px;background:none;color:inherit;font:400 12px/1.4 var(--f-ui);cursor:pointer}.st-attt b{font:600 11.5px var(--f-mono)}.st-attt[aria-pressed=true]{border-color:#ff8a7a;background:color-mix(in srgb,#ff8a7a 22%,transparent)}" +
    ".st-tli.off{opacity:.6;border-style:dashed}.st-tlx{font-size:11.5px}.st-pick{margin-top:6px}" +
    ".st-tl{list-style:none;margin:0;padding:0;display:grid;gap:6px}.st-tli{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px;align-items:center;border:1px solid var(--v-line);border-radius:8px;padding:4px 6px;font:400 13px/1.45 var(--f-ui)}.st-tln{font:600 12px var(--f-mono);min-width:20px;text-align:center}.st-tlt{overflow-wrap:anywhere}.st-tlb{display:flex;gap:4px}" +
    ".st-box[hidden]{display:none}.st-chk{display:flex;gap:8px;align-items:center;min-height:44px;font:600 12px var(--f-ui);cursor:pointer}.st-chk input{width:20px;height:20px;margin:0}" +
    "@media (max-width:640px){.st-dsc{grid-template-columns:1fr}}@media (max-width:420px){.st-filter{grid-template-columns:1fr}.st-dl{grid-template-columns:1fr}.st-sn{min-width:0;flex:1 0 100%}}@media (pointer:coarse),(max-width:640px){.st-filter input,.st-ask input,.st-ask select,.st-bar select,.st-ta{font-size:16px}}";
  /* every rule only applies inside the simulator (.ss): the app has its own st-* classes, and these styles stay loaded after the exam closes */
  function scope(css) { return css.replace(/(^|[{}])([^{}@]+)\{/g, function (m, pre, sel) { return pre + sel.split(",").map(function (x) { return ".ss " + x.trim(); }).join(",") + "{"; }); }
  var sty = document.createElement("style"); sty.id = "socsim-tools-css"; sty.textContent = scope(CSS); document.head.appendChild(sty);

  S.addPane("mail", mail); S.addPane("pcap", pcap); S.addPane("edr", edr); S.addPane("chef", chef);
  S.addPane("evtx", evtx); S.addPane("authlog", authlog); S.addPane("weblog", weblog); S.addPane("kql", kql); S.addPane("fw", fw);
  S.addPane("chat", chat); S.addPane("cont", cont); S.addPane("att", att); S.addPane("tl", tl);
  S.addPane("out", out); S.addPane("hunt", hunt);
  S.addPane("fleet", fleet); S.addPane("signin", signin); S.addPane("art", art);
  S.addPane("dlp", dlp); S.addPane("audit", audit); S.addPane("board", board);
  S.tools = { parseFilter: fparse, matchFilter: fmatch, chain: chain, shell: shRun, kqlParse: kParse, kqlMatch: kMatch, evFilter: evFilter, ruleHits: ruleHits };
})();
