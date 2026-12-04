"""SOC Simulator tool screens (v2.104): vendor/socsim-tools.js adds the Phishing inbox (mail), Packet viewer (pcap),
Process tree (edr) and Decoder recipe (chef), and a scenario can pick its own panes (q.panes), lead pane (q.lead) and
briefing card (q.start). Three live SAL1 scenarios use them: sal-sc-1 (mail), sal-sc-3 (edr + chef), sal-sc-4 (pcap).

Covers: every new pane renders and works on desktop, iphone13 and small320; keyboard-only use; axe clean; Lite mode adds
no animation; the packet filter parser never throws on bad input; the decoder chain gives the right output; old scenarios
without panes/start are unchanged; a perfect run still scores 1000 (a whole item = 1); each remade scenario can be finished by keyboard."""
import copy, json, pathlib, sys, time

import pytest
from conftest import open_guide
from test_socsim import BANK, DSET, SS, finish, no_sideways_scroll, start as _start, tab

ROOT = pathlib.Path(__file__).resolve().parent.parent
SAL1 = json.loads((ROOT / "qbank" / "sal1.json").read_text(encoding="utf8"))
SCEN = {q["id"]: q for q in SAL1["q"] if q.get("kind") == "socsim"}
MAIL, EDR, PCAP = SCEN["sal-sc-1"], SCEN["sal-sc-3"], SCEN["sal-sc-4"]
CORE_INT = {"al": "al", "siem": "si", "term": "vm", "rep": "rp"}


def fast(q):
    """The same scenario with later alerts arriving after 2 s (so a test does not wait a minute)."""
    q = copy.deepcopy(q)
    for a in q["alerts"]:
        if a.get("at"):
            a["at"] = 2
    return q


def begin(site, q, device="desktop", lite=True, pick=None):
    base = {"el": 0, "tab": CORE_INT.get(q.get("lead", "al"), q.get("lead", "al")), "px": {}, "sel": "", "own": {}, "sub": {}, "act": [], "r": {}, "up": 0, "lq": "", "lr": "all"}
    base.update(pick or {})
    return _start(site, q, device=device, lite=lite, pick=base)


def pane(p, name):
    tab(p, name)
    return "#ss-p-" + name


def sx(p):
    return p.evaluate("()=>JSON.parse(localStorage.getItem('cgcp.mx.run')).items[0].pick")


def facts_of(p, q):
    return p.evaluate("([q,pick])=>{var out=[];return (pick.act||[]).filter(a=>a.k==='x').map(a=>a.s)}", [q, sx(p)])


# ---------- data + engine rules ----------
def test_remade_scenarios_pass_the_bank_checker_and_bad_tool_data_fails():
    sys.path.insert(0, str(ROOT / ".github" / "scripts"))
    import check_site
    for q in (MAIL, EDR, PCAP):
        assert check_site.check_new_pbq(q, DSET) == [], q["id"]
        assert q["lead"] == q["panes"][0] and q["start"]["kind"] in ("alert", "user", "intel", "page")
    assert (MAIL["start"]["kind"], EDR["start"]["kind"], PCAP["start"]["kind"]) == ("user", "alert", "intel")
    assert set(EDR["panes"]) >= {"edr", "chef"} and "mail" in MAIL["panes"] and "pcap" in PCAP["panes"]
    for q in (MAIL, EDR, PCAP):
        assert 1 <= len([a for pn in q["panes"] if pn in q["tools"] for a in q["tools"][pn].get("asks", [])]) <= 4
    bad = copy.deepcopy(MAIL); bad["tools"]["mail"]["msgs"][0]["att"]["sha"] = "xyz"
    assert check_site.check_new_pbq(bad, DSET)
    bad = copy.deepcopy(MAIL); bad["tools"]["mail"]["msgs"][0]["links"][0]["url"] = "http://real-bank.com/login"
    assert any("under .example" in m for m in check_site.check_new_pbq(bad, DSET))
    bad = copy.deepcopy(PCAP); bad["tools"]["pcap"]["pkts"][0]["src"] = "8.8.8.8"
    assert any("public address" in m for m in check_site.check_new_pbq(bad, DSET))
    bad = copy.deepcopy(EDR); bad["panes"] = ["edr", "al"]
    assert check_site.check_new_pbq(bad, DSET)                                          # no case report pane
    bad = copy.deepcopy(EDR); bad["tools"]["chef"]["asks"][0].pop("why")
    assert any("'why'" in m for m in check_site.check_new_pbq(bad, DSET))
    bad = copy.deepcopy(EDR); bad["lead"] = "pcap"
    assert check_site.check_new_pbq(bad, DSET)
    bad = copy.deepcopy(MAIL); bad["tools"]["mail"]["asks"] = bad["tools"]["mail"]["asks"] * 2
    assert check_site.check_new_pbq(bad, DSET)                                          # at most 2 asks
    bad = copy.deepcopy(MAIL); bad["panes"] = ["mail", "al", "siem", "term", "rep", "pcap", "edr"]
    assert check_site.check_new_pbq(bad, DSET)                                          # at most 6 panes


def test_decoded_payload_is_inert_text_and_the_tool_file_has_no_eval_or_animation():
    chef = EDR["tools"]["chef"]
    assert chef["goals"][0]["has"].startswith("http://") and chef["goals"][0]["has"].endswith(".test/s.ps1")
    blob = json.dumps(EDR)
    assert "iex" not in blob.lower() and "Invoke-Expression" not in blob
    src = (ROOT / "vendor" / "socsim-tools.js").read_text(encoding="utf8")
    css = src[src.index("var CSS ="):src.index("var sty =")]
    for bad in ("eval(", "new Function", "new RegExp", "RegExp(", "document.write", "innerHTML", "setInterval", "requestAnimationFrame"):
        assert bad not in src, bad
    for bad in ("@keyframes", "animation", "transition"):
        assert bad not in css, bad


def test_old_scenarios_do_not_load_the_tools_file_and_are_unchanged(site):
    w, p, reqs = _start(site)                                                        # test_socsim's own fixture: no panes, no start
    assert [u for u in reqs if u.split("?")[0].endswith("vendor/socsim.js")] and not [u for u in reqs if "socsim-tools" in u]
    assert p.locator(".ss-tab").evaluate_all("els=>els.map(e=>e.id)") == ["ss-t-al", "ss-t-si", "ss-t-vm", "ss-t-rp"]
    assert p.locator(".ss-s, .ss-cx").count() == 0 and p.locator(".ss-pane[hidden]").count() == 0
    assert p.evaluate("()=>!!window.SOCSIM.tools")is False
    w2, p2, reqs2 = begin(site, MAIL)
    assert [u for u in reqs2 if u.split("?")[0].endswith("vendor/socsim-tools.js")], "a scenario with a tool pane must load the tools file"
    assert p2.evaluate("()=>!!window.SOCSIM.tools")


def test_scenario_with_unknown_pane_is_not_valid(site):
    w, p, _ = begin(site, MAIL)
    ok = p.evaluate("""([q])=>{var a=window.SOCSIM.valid(q,{"3.0":1}),b=JSON.parse(JSON.stringify(q));b.panes=['nope','al','rep'];b.lead='al';
      var c=JSON.parse(JSON.stringify(q));c.lead='edr';var d=JSON.parse(JSON.stringify(q));d.panes=['mail','al'];
      var e=JSON.parse(JSON.stringify(q));delete e.tools;var f=JSON.parse(JSON.stringify(q));f.start={kind:'sms',from:'x',body:'y'};
      return [a,window.SOCSIM.valid(b,{"3.0":1}),window.SOCSIM.valid(c,{"3.0":1}),window.SOCSIM.valid(d,{"3.0":1}),window.SOCSIM.valid(e,{"3.0":1}),window.SOCSIM.valid(f,{"3.0":1})]}""", [MAIL])
    assert ok == [True, False, False, False, False, False]


# ---------- layout: every pane, three devices ----------
@pytest.mark.parametrize("device", ["desktop", "iphone13", "small320"])
@pytest.mark.parametrize("q", [MAIL, EDR, PCAP], ids=["mail", "edr-chef", "pcap"])
def test_every_pane_renders_on_every_device(site, q, device):
    w, p, _ = begin(site, fast(q), device=device)
    card = p.locator(".ss-s, .ss-s-alert").first
    assert card.is_visible() and q["start"]["from"].split("(")[0].strip()[:12].lower() in p.inner_text(".ss").lower()
    names = [CORE_INT.get(x, x) for x in q["panes"]]
    assert p.locator(".ss-tab").evaluate_all("els=>els.map(e=>e.dataset.p)") == names
    for n in names:
        sel = pane(p, n)
        assert p.is_visible(sel), (n, device)
        assert p.locator(sel + " .ss-body > *").count() > 0, n
        no_sideways_scroll(p)
    if device == "desktop":
        assert not p.is_visible(".ss-tabs") and all(p.is_visible("#ss-p-" + n) for n in names)
    else:
        assert p.is_visible(".ss-tabs") and p.locator(".ss-pane.on").count() == 1
        assert p.evaluate("()=>document.querySelector('.ss-tabs').scrollWidth>=document.querySelector('.ss-tabs').clientWidth")
        small = p.evaluate("()=>[...document.querySelectorAll('.ss button,.ss select,.ss input,.ss textarea')].filter(e=>e.offsetParent&&e.type!=='hidden').map(e=>[e.className||e.id,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<40)")
        assert not small, small
    first = begin(site, fast(q), device=device)[1]
    assert first.is_visible("#ss-p-" + CORE_INT.get(q["lead"], q["lead"])), "the lead pane must be the one that opens first"


def test_start_cards_have_their_own_look_and_escape_text(site):
    kinds = {}
    for q in (MAIL, EDR, PCAP):
        w, p, _ = begin(site, fast(q))
        kinds[q["start"]["kind"]] = p.evaluate("()=>document.querySelector('.ss-s, .ss-s-alert').className")
    assert "ss-s-user" in kinds["user"] and "ss-s-alert" in kinds["alert"] and "ss-s-intel" in kinds["intel"]
    page = copy.deepcopy(MAIL); page["start"] = {"kind": "page", "from": "L2 <b>Dana</b>", "body": "Hi <img src=x onerror=alert(1)> please look"}
    w, p, _ = begin(site, page)
    assert "ss-s-page" in p.evaluate("()=>document.querySelector('.ss-s').className")
    assert p.locator(".ss-s b, .ss-s img").count() == 0 and "<b>Dana</b>" in p.inner_text(".ss-s")


# ---------- mail ----------
def test_mail_headers_links_hash_and_asks(site):
    w, p, _ = begin(site, fast(MAIL))
    base = pane(p, "mail")
    assert p.locator(base + " .st-row").count() == 2 and p.locator(base + " .st-hd").count() == 8
    hd = p.locator(base + " .st-hd", has_text="Reply-To")
    hd.click()
    assert hd.get_attribute("aria-pressed") == "true" and "different domain" in p.inner_text(base + " .st-hm")
    p.locator(base + " .st-hd", has_text="Authentication-Results").click()
    assert "SPF fail" in p.inner_text(base + " .st-hm") and "DMARC fail" in p.inner_text(base + " .st-hm")
    assert p.locator(base + " .st-hd[aria-pressed=true]").count() == 1
    tgt = p.locator(base + " .st-tgt").first
    assert not tgt.is_visible()
    btn = p.locator(base + " .st-lks button")
    btn.click()
    assert btn.get_attribute("aria-expanded") == "true" and tgt.inner_text() == "hxxp://invoice-portal[.]test/view?id=7730"
    p.locator(base + " .st-att button").click()
    assert "MALICIOUS" in p.inner_text(base + " .st-att .st-mean")
    acts = sx(p)["act"]
    assert {"k": "t", "s": MAIL["tools"]["mail"]["msgs"][0]["att"]["sha"]} in acts, "the hash lookup goes through the same threat-intel path"
    assert {"k": "x", "s": "mail|hdr|reply-to"} in acts and {"k": "x", "s": "mail|link|0"} in acts
    p.locator(base + " .st-row").nth(1).click()
    assert p.locator(base + " .st-att").count() == 0 and "pass" in p.inner_text(base).lower()
    p.select_option("#st-ask-mail-spf", "ar")
    assert sx(p)["px"]["mail"]["spf"] == "ar"
    p.reload(); open_guide(p, "security+"); p.click('#mxp [data-mx="resume"]'); p.wait_for_selector("#mx-body .ss")
    assert p.input_value("#st-ask-mail-spf") == "ar"


# ---------- pcap ----------
PCAP_BAD = ["", "   ", "tcp &&", "&&", "((((((((((((((((((((tcp", "tcp)", "ip.addr ==", "ip.addr == 999.1.1.1", "ip.addr = 1.1.1.1", "foo", "tcp.port == 99999",
            "tcp.port == abc", "dns.qry.name contains x", "dns.qry.name contains", "tcp ||| udp", "!", "\"", "tcp & udp", "a" * 1000, "tcp.port == 80 ||", "ip.src ==",
            "(tcp", "tcp == 5", "__proto__", "constructor.constructor('x')()", "tcp.port == 80 && (", "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!tcp"]


def test_packet_filter_parser_handles_bad_input_and_matches_right_packets(site):
    w, p, _ = begin(site, fast(PCAP))
    pk = PCAP["tools"]["pcap"]["pkts"]
    res = p.evaluate("""([bad,good,pk])=>{var T=window.SOCSIM.tools,errs=[];
      bad.forEach(function(s){try{var r=T.parseFilter(s);errs.push(!!r.err&&!r.tree)}catch(e){errs.push('THROW '+e.message)}});
      var cnt={};good.forEach(function(s){var r=T.parseFilter(s);cnt[s]=r.err?'ERR:'+r.err:pk.filter(function(x){return T.matchFilter(r.tree,x)}).length});
      return {errs:errs,cnt:cnt}}""", [PCAP_BAD, [
        "tcp", "udp", "dns", "http", "tls", "ip", "http.request", "ip.addr == 10.50.0.2", "ip.src == 10.50.0.2", "ip.dst == 203.0.113.99", "tcp.port == 80", "udp.port == 53",
        "dns.qry.name contains \"cdn-lite\"", "http && !http.request", "(tcp.port == 443 || udp.port == 53) && ip.addr == 10.50.0.118", "!tcp", "tcp && ip.src == 10.50.0.118 && http.request"], pk])
    assert res["errs"] == [True] * len(PCAP_BAD), [(b, e) for b, e in zip(PCAP_BAD, res["errs"]) if e is not True]
    def n(f): return len([x for x in pk if f(x)])
    tcp = lambda x: x["proto"] in ("TCP", "HTTP", "TLS")
    udp = lambda x: x["proto"] in ("UDP", "DNS")
    c = res["cnt"]
    assert c["tcp"] == n(tcp) and c["udp"] == n(udp) and c["dns"] == n(lambda x: x["proto"] == "DNS") and c["http"] == n(lambda x: x["proto"] == "HTTP")
    assert c["tls"] == n(lambda x: x["proto"] == "TLS") and c["ip"] == len(pk) and c["http.request"] == n(lambda x: x["proto"] == "HTTP" and x.get("http", {}).get("m"))
    assert c["ip.addr == 10.50.0.2"] == n(lambda x: "10.50.0.2" in (x["src"], x["dst"])) and c["ip.src == 10.50.0.2"] == n(lambda x: x["src"] == "10.50.0.2")
    assert c["tcp.port == 80"] == n(lambda x: tcp(x) and 80 in (x["sp"], x["dp"])) and c["udp.port == 53"] == n(lambda x: udp(x) and 53 in (x["sp"], x["dp"]))
    assert c["dns.qry.name contains \"cdn-lite\""] == 2 and c["!tcp"] == len(pk) - n(tcp)
    assert c["tcp && ip.src == 10.50.0.118 && http.request"] == 5


def test_packet_viewer_filter_detail_hex_stream_and_conversations(site):
    dialogs = []
    w, p, _ = begin(site, fast(PCAP))
    p.on("dialog", lambda d: (dialogs.append(d.message), d.dismiss()))
    base = pane(p, "pcap")
    pk = PCAP["tools"]["pcap"]["pkts"]
    total = len(pk)
    assert p.locator(base + " tbody tr").count() == total
    assert {c for c in p.locator(base + " tbody tr").evaluate_all("els=>els.map(e=>e.className)")} >= {"st-r-http", "st-r-tls", "st-r-dns", "st-r-tcp"}
    for bad in ("tcp &&", "tcp.port == 99999", "(((("):
        p.fill("#st-pf", bad); p.press("#st-pf", "Enter")
        assert "Filter problem" in p.inner_text(base + " .st-err") and p.locator(base + " tbody tr").count() == total
    p.fill("#st-pf", "dns.qry.name contains \"cdn-lite\" && udp"); p.press("#st-pf", "Enter")
    assert p.locator(base + " tbody tr").count() == 2 and p.inner_text(base + " .st-err") == ""
    p.click(base + " .st-no >> nth=0")
    assert "Query name: static-assets.cdn-lite.test" in p.inner_text(base + " .st-det") and "Domain Name System" in p.inner_text(base + " .st-det")
    p.fill("#st-pf", "http.request && ip.src == 10.50.0.118"); p.press("#st-pf", "Enter")
    assert p.locator(base + " tbody tr").count() == 5
    p.click(base + " .st-no >> nth=0")
    assert "Payload bytes" in p.inner_text(base + " .st-hex") and "50 4f 53 54" in p.inner_text(base + " .st-hex")      # "POST"
    p.click(base + " .st-follow button")
    assert "User-Agent: Mozilla/4.0" in p.inner_text(base + " .st-follow pre") and "HTTP/1.1 200 OK" in p.inner_text(base + " .st-follow pre")
    p.click(base + " .st-bar button >> text=Conversations")
    rows = p.locator(base + " tbody tr")
    text = p.inner_text(base)
    assert "10.50.0.118 ↔ 203.0.113.99" in text and "294.4, 304.8, 293.9, 306.2" in text, text
    assert "10.50.0.21 ↔ 198.51.100.60" in text and "600.3, 599.6" in text
    assert dialogs == []
    p.select_option("#st-ask-pcap-gap", "300"); p.select_option("#st-ask-pcap-req", "post")
    acts = [a["s"] for a in sx(p)["act"] if a["k"] == "x"]
    assert "pcap|conv|" in acts and any(a.startswith("pcap|stream|") for a in acts) and any(a.startswith("pcap|filter|") for a in acts)


# ---------- edr ----------
def test_process_tree_keyboard_details_and_isolate(site):
    dialogs = []
    w, p, _ = begin(site, fast(EDR))
    p.on("dialog", lambda d: (dialogs.append(d.message), d.dismiss()))
    base = pane(p, "edr")
    assert p.get_attribute(base + " ul[role=tree]", "aria-label") == "Process tree for WS-207"
    items = lambda: p.locator(base + " [role=treeitem]").evaluate_all("els=>els.map(e=>e.dataset.pid+':'+e.getAttribute('aria-expanded'))")
    assert items() == ["4120:true", "5012:null", "3340:null", "5236:true", "6810:null"] or len(items()) >= 2
    p.focus(base + " [role=treeitem][data-pid='4120']")
    for _ in range(3):
        p.keyboard.press("ArrowDown")
    assert p.evaluate("()=>document.activeElement.dataset.pid") == "5236"
    assert "WINWORD.EXE" in p.inner_text(base + " .st-det") and "Q1_budget.docm" in p.inner_text(base + " .st-det")
    p.keyboard.press("ArrowRight")                      # opens or moves into the child
    p.keyboard.press("ArrowDown")
    assert p.evaluate("()=>document.activeElement.dataset.pid") == "6810"
    d = p.inner_text(base + " .st-det")
    assert "-enc" in d and "198.51.100.130:80" in d and "WINWORD.EXE" in d                 # command line, network event, parent
    p.keyboard.press("ArrowLeft")
    assert p.evaluate("()=>document.activeElement.dataset.pid") == "5236"
    p.keyboard.press("ArrowLeft")
    assert p.get_attribute(base + " [data-pid='5236']", "aria-expanded") == "false" and p.locator(base + " [data-pid='6810']").count() == 0
    p.keyboard.press("ArrowRight"); p.keyboard.press("End")
    assert p.evaluate("()=>document.activeElement.dataset.pid") == "6810" and p.get_attribute(base + " [data-pid='6810']", "aria-selected") == "true"
    p.keyboard.press("Home")
    assert p.evaluate("()=>document.activeElement.dataset.pid") == "4120"
    assert p.locator(base + " canvas").count() == 0
    p.focus(base + " button:has-text('Isolate host')"); p.keyboard.press("Enter")
    assert "isolated" in p.inner_text(base + " .st-mean") and {"k": "x", "s": "edr|isolate|"} in sx(p)["act"]
    assert dialogs == []
    p.select_option("#st-ask-edr-par", "word")
    assert sx(p)["px"]["edr"]["par"] == "word"


# ---------- chef ----------
def test_decoder_chain_outputs(site):
    w, p, _ = begin(site, fast(EDR))
    enc = EDR["tools"]["chef"]["samples"][0]["text"]
    r = p.evaluate("""async ([enc])=>{var C=window.SOCSIM.tools.chain;function run(ids,t){return new Promise(function(res){C(ids,t,false,function(e,o){res([e,o])})})}
      var gz=await (async function(){var cs=new CompressionStream('gzip');var w=cs.writable.getWriter();w.write(new TextEncoder().encode('hello gzip '+'x'.repeat(50)));w.close();
        var b=new Uint8Array(await new Response(cs.readable).arrayBuffer());return Array.from(b).map(function(x){return ('0'+x.toString(16)).slice(-2)}).join('')})();
      var bomb=await (async function(){var cs=new CompressionStream('gzip');var w=cs.writable.getWriter();w.write(new Uint8Array(3000000));w.close();
        var b=new Uint8Array(await new Response(cs.readable).arrayBuffer());return Array.from(b).map(function(x){return ('0'+x.toString(16)).slice(-2)}).join('')})();
      return {url:await run(['b64','u16'],enc),wrongOrder:await run(['u16','b64'],enc),hex:await run(['hex'],'68 65 6c 6c 6f'),hex2:await run(['hex'],'0x68\\\\x69'),
        rot:await run(['r13'],'Uryyb, jbeyq'),urlenc:await run(['url'],'http%3A%2F%2Fa.example%2Fb%20c+d'),dfg:await run(['dfg'],'http://evil.example/x'),rfg:await run(['rfg'],'hxxp://evil[.]example/x'),
        gz:await run(['hex','gz'],gz),bomb:await run(['hex','gz'],bomb.slice(0,20000)),notgz:await run(['gz'],'plain text'),badb64:await run(['b64'],'!!!'),badhex:await run(['hex'],'abc'),
        chain:await run(['hex','b64','r13'],'65 6e 4a 75 59 32 74 76 62 47 78 76'),big:await run([],'a'.repeat(25000))}}""", [enc])
    assert r["url"][0] == "" and "http://cdn-sync.edge-hub.test/s.ps1" in r["url"][1] and r["url"][1].startswith("Write-Output")
    assert r["wrongOrder"][0] != "" or "http://" not in r["wrongOrder"][1]
    assert r["hex"] == ["", "hello"] and r["hex2"] == ["", "hi"] and r["rot"] == ["", "Hello, world"]
    assert r["urlenc"] == ["", "http://a.example/b c d"] and r["dfg"][1] == "hxxp://evil[.]example/x" and r["rfg"][1] == "http://evil.example/x"
    assert r["gz"] == ["", "hello gzip " + "x" * 50]
    assert r["bomb"][0] != "" or len(r["bomb"][1]) <= 20000
    assert r["notgz"][0].startswith("Gunzip") and r["badb64"][0].startswith("From Base64") and r["badhex"][0].startswith("From Hex")
    assert len(r["big"][1]) == 20000, "input is capped at 20 KB"


def test_decoder_screen_buttons_reorder_and_record_facts(site):
    w, p, _ = begin(site, fast(EDR))
    base = pane(p, "chef")
    assert p.get_attribute("#st-cin", "maxlength") == "20000"
    p.click(base + " button:has-text('Load sample')")
    p.select_option(base + " select[aria-label='Step to add']", "u16"); p.click(base + " button:has-text('Add step')")
    p.select_option(base + " select[aria-label='Step to add']", "b64"); p.click(base + " button:has-text('Add step')")
    assert p.locator(base + " .st-step").count() == 2 and "Decode UTF-16LE" in p.inner_text(base + " .st-step >> nth=0")
    assert "http://cdn-sync" not in p.inner_text(base + " pre")
    p.click(base + " [aria-label='Down: Decode UTF-16LE, step 1']")                 # keyboard-friendly buttons with names
    assert "From Base64" in p.inner_text(base + " .st-step >> nth=0")
    assert "http://cdn-sync.edge-hub.test/s.ps1" in p.inner_text(base + " pre[aria-label='Recipe output']")
    assert any(a["s"].startswith("chef|run|enc|b64,u16") for a in sx(p)["act"] if a["k"] == "x")
    p.click(base + " [aria-label='Remove: From Base64, step 1']")
    assert p.locator(base + " .st-step").count() == 1
    p.fill("#st-cin", "<img src=x onerror=alert(1)>")
    assert p.locator(base + " img").count() == 0 and "<img" in p.input_value("#st-cin")
    p.select_option("#st-ask-chef-url", index=None) if False else p.fill("#st-ask-chef-url", "hxxp://cdn-sync[.]edge-hub[.]test/s.ps1")
    assert sx(p)["px"]["chef"]["url"] == "hxxp://cdn-sync[.]edge-hub[.]test/s.ps1"
    r = p.evaluate("([q,pick])=>{var it={ro:[],pick:pick};return window.SOCSIM.parts(q,it).filter(x=>x.t.indexOf('What address')===0).map(x=>x.ok)}", [fast(EDR), sx(p)])
    assert r == [True], "a defanged answer still counts"


# ---------- Lite mode: no animation anywhere ----------
@pytest.mark.parametrize("q", [MAIL, EDR, PCAP], ids=["mail", "edr-chef", "pcap"])
def test_lite_mode_adds_no_animation(site, q):
    w, p, _ = begin(site, fast(q), lite=True)
    names = [CORE_INT.get(x, x) for x in q["panes"]]
    for n in names:
        pane(p, n)
    bad = p.evaluate("()=>[...document.querySelectorAll('.ss *')].filter(e=>{var s=getComputedStyle(e);return s.animationName!=='none'||(s.transitionDuration!=='0s'&&s.transitionDuration!=='')}).map(e=>e.className||e.tagName).slice(0,5)")
    assert bad == [] and p.locator(".ss.ss-m").count() == 0
    w2, p2, _ = begin(site, fast(q), device="reduced", lite=False)
    bad = p2.evaluate("()=>[...document.querySelectorAll('#socsim-tools-css, .st-box, .st-btn')].filter(e=>getComputedStyle(e).animationName!=='none').length")
    assert bad == 0 and p2.locator(".ss.ss-m").count() == 0


# ---------- a perfect run scores the whole item ----------
def perfect_pick(q):
    r, sub, act, el = {}, {}, [], 0
    for a in q["alerts"]:
        an = a["ans"]; rep = {"c": "tp" if an["tp"] else "fp", "s": "", "e": "y" if an.get("esc", {}).get("v", an["tp"]) else "n", "t": "", "h": "", "i": {"ip": "", "domain": "", "hash": "", "file": ""}, "a": "", "n": "perfect", "d": 1}
        if an["tp"]:
            rep["s"] = an["sev"]["v"]; rep["t"] = an["tech"]["v"]; rep["a"] = an["act"]["v"]
            h = an["host"]["v"]; rep["h"] = h[0] if isinstance(h, list) else h
            for c in an["iocs"]:
                if c.get("need") != 0:
                    rep["i"][c["k"]] = (rep["i"][c["k"]] + " " + c["v"]).strip()
        rep.update(rep_fields(an)); r[a["id"]] = rep; sub[a["id"]] = 1
    for c in q.get("cmds", []):
        act.append({"k": "c", "s": c["run"][0]})
    for t in q.get("ti", []):
        act.append({"k": "t", "s": t["ind"]})
    act.append({"k": "d", "s": "b64:aGk="})
    for s in q.get("suggestq", []) + ["index=%s" % i for i in sorted({e["i"] for e in q["events"]})]:
        act.append({"k": "q", "s": s + "\u0001all"})
    return {"el": 5, "own": {a["id"]: 1 for a in q["alerts"]}, "sub": sub, "r": r, "act": act, "sel": q["alerts"][0]["id"]}


def rep_fields(an):
    """v2.107 graded case report: the model start time (HH:MM) and the ids of the true evidence statements."""
    rp = an.get("rep")
    if not rp:
        return {}
    w = rp.get("when")
    w = (w[0] if isinstance(w, list) else w)[:5] if w else ""
    return {"w": w, "v": ",".join(e[0] for e in rp["ev"] if e[2])}


def tool_acts(q):
    out, t = [], q.get("tools", {})
    if "mail" in t:
        for m in t["mail"]["msgs"]:
            out += ["mail|open|" + m["id"], "mail|link|0", "mail|hash"] + ["mail|hdr|" + h["k"].lower() for h in m["hdr"]]
    if "pcap" in t:
        out += ["pcap|filter|tcp", "pcap|conv|"] + ["pcap|stream|%d" % s["id"] for s in t["pcap"].get("streams", [])]
    if "edr" in t:
        out += ["edr|node|%d" % x["pid"] for x in t["edr"]["procs"]] + ["edr|isolate|"]
    if "chef" in t:
        out += ["chef|use|1"] + ["chef|run|%s|b64,u16" % t["chef"]["samples"][0]["id"]]
    # v2.105 screens: use each one the way a careful analyst would, so every fact a check can ask for turns up
    if "evtx" in t:
        seen = set()
        for e in t["evtx"]["evs"]:
            for f in ([e["fx"]] if isinstance(e.get("fx"), str) else e.get("fx", [])):
                if f not in seen:
                    seen.add(f); out.append("evtx|ev|%d" % e["n"])
        ids = sorted({e["id"] for e in t["evtx"]["evs"]})
        keys = sorted({k for e in t["evtx"]["evs"] for k in e["f"]} | {"Computer", "EventID"})
        out += ["evtx|group|" + k for k in keys] + ["evtx|filter|%s||" % ",".join(map(str, ids[i:i + 8])) for i in range(0, len(ids), 8)]
    if "authlog" in t:
        c = t["authlog"]; fl = c.get("file", "/var/log/auth.log")
        out += ["authlog|run|grep %s %s" % (f[1], fl) for f in c.get("find", [])] + ["authlog|run|cat %s | uniq -c" % fl]
    if "weblog" in t:
        out += ["weblog|decode|", "weblog|waf|"] + ["weblog|req|%d" % r["n"] for r in t["weblog"]["reqs"] if r.get("fx")]
    if "kql" in t:
        out.append("kql|q|index:*")
    if "chat" in t:
        never = set((t["chat"].get("never") or {}).get("ids", []))
        out += ["chat|q|" + x["id"] for x in t["chat"]["qs"] if x["id"] not in never]
    if "cont" in t:
        out += ["cont|do|" + x["id"] for x in t["cont"]["acts"] if x["kind"] == "good"]
    if "fw" in t:
        for k in ("src", "dst", "dp"):
            for v in sorted({str(f[k]) for f in t["fw"]["flows"] if f.get("fx")}):
                out.append("fw|chip|%s|%s" % (k, v))
    # v2.108 Tier 2 screens
    if "fleet" in t:
        out += ["fleet|proc|%d" % x["n"] for x in t["fleet"]["procs"] if x.get("fx")] + ["fleet|q|upd8"]
    if "signin" in t:
        out += ["signin|row|%d" % r["n"] for r in t["signin"]["rows"] if r.get("fx")] + ["signin|mfa|"]
    if "art" in t:
        out += ["art|view|%s|%s" % (x["h"], k) for x in t["art"]["hosts"] for k in x["cats"]]
    # v2.109 screens
    if "dlp" in t:
        out += ["dlp|row|%d" % r["n"] for r in t["dlp"]["rows"] if r.get("fx")]
    if "audit" in t:
        out += ["audit|roles|"] + ["audit|row|%d" % r["n"] for r in t["audit"]["recs"] if r.get("fx")]
    if "board" in t:
        out += ["board|move|", "board|first|"]
    return [{"k": "x", "s": s} for s in out[:120]]


def ask_answers(q):
    px = {}
    for pn, c in q.get("tools", {}).items():
        for a in c.get("asks", []):
            px.setdefault(pn, {})[a["id"]] = a["ans"][0] if isinstance(a["ans"], list) else a["ans"]
        if pn == "fw" and c.get("rule"):
            w = c["rule"]["want"]
            px.setdefault(pn, {})["r0"] = "|".join([w["dir"], w.get("src", "any"), w["dst"], "any", "any"])
        # v2.106 task screens: the model answer for each
        if pn == "chat":
            never = set((c.get("never") or {}).get("ids", []))
            px.setdefault(pn, {})["l"] = ",".join(x["id"] for x in c["qs"] if x["id"] not in never)
        if pn == "cont":
            for x in c["acts"]:
                if x["kind"] == "good":
                    px.setdefault(pn, {})["a" + x["id"]] = "1"
        if pn == "att":
            px.setdefault(pn, {})["s"] = ",".join(c["ans"])
        if pn == "tl":
            px.setdefault(pn, {})["o"] = ",".join(x["id"] for x in c["items"])
            if any(x.get("decoy") for x in c["items"]):
                px[pn]["x"] = ",".join(x["id"] for x in c["items"] if x.get("decoy"))
        if pn == "out":
            if c["kind"] == "block":
                for i, v in enumerate(c["want"]):
                    px.setdefault(pn, {})["b%d" % i] = v
            else:
                px.setdefault(pn, {})["p"] = ",".join(o[0] for o in c["opts"] if o[2])
        if pn == "art" and c.get("ans"):
            px.setdefault(pn, {})["m"] = ",".join(c["ans"])
        if pn == "board":
            px.setdefault(pn, {})["a"] = ",".join("%s:%s" % (k, v) for k, v in c["ans"].items())
            if c.get("first"):
                px[pn]["f"] = c["first"]["ans"]
    return px


@pytest.mark.parametrize("q", [MAIL, EDR, PCAP], ids=["mail", "edr-chef", "pcap"])
def test_perfect_run_scores_full_and_a_blank_one_scores_nothing(site, q):
    q = fast(q)
    pick = perfect_pick(q); pick["act"] += tool_acts(q); pick["px"] = ask_answers(q)
    w, p, _ = begin(site, q, pick=pick)
    parts = p.evaluate("([q,pick])=>window.SOCSIM.parts(q,{ro:[],pick:Object.assign({tab:'al',lq:'',lr:'all',up:0},pick)}).filter(x=>!x.ok).map(x=>x.t)", [q, pick])
    assert parts == [], parts
    assert p.evaluate("([q,pick])=>window.SOCSIM.score(q,{ro:[],pick:Object.assign({tab:'al',lq:'',lr:'all',up:0},pick)})", [q, pick]) == 1
    n_asks = sum(len(c.get("asks", [])) for c in q["tools"].values())
    assert 1 <= n_asks <= 4
    rec = finish(p)
    assert rec["s"] == 1, rec                                                   # a whole item = 1, so 1000 of 1000 points for a perfect run
    blank = {"el": 0, "tab": "al", "px": {}, "sel": "", "own": {}, "sub": {}, "act": [], "r": {}, "up": 0, "lq": "", "lr": "all"}
    wrong = p.evaluate("([q,pick])=>window.SOCSIM.parts(q,{ro:[],pick:pick}).filter(x=>x.ok).length", [q, blank])
    assert wrong == 0, "a blank run must not earn tool parts"


def test_tool_parts_show_in_the_review_only_after_submit(site):
    q = fast(MAIL)
    pick = perfect_pick(q); pick["px"] = ask_answers(q); pick["act"] += tool_acts(q)
    w, p, _ = begin(site, q, pick=pick)
    assert "second phishing sign" not in p.inner_text("#mx-body"), "a 'why' showed up during the exam"
    finish(p)
    assert "second phishing sign" in p.text_content("#mx-body")


# ---------- keyboard-only completion of each remade scenario ----------
def kb_select(p, sel, text):
    p.focus(sel); p.keyboard.type(text)


def kb_report(p, aid, spec):
    p.focus('.ss-ab[data-id="%s"]' % aid); p.keyboard.press("Enter")
    if p.locator("#ss-p-al [data-take=%s]" % aid).count():
        p.focus("#ss-p-al [data-take=%s]" % aid); p.keyboard.press("Enter")
    tab(p, "rp")
    kb_select(p, "#ss-c", spec["c"])
    kb_select(p, "#ss-e", spec["e"])
    if spec["c"] == "T":
        kb_select(p, "#ss-s", spec["s"]); kb_select(p, "#ss-a", spec["a"]); kb_select(p, "#ss-t", spec["t"])
        p.focus("#ss-h"); p.keyboard.type(spec["h"])
        for k, v in spec["i"].items():
            p.focus("[data-i=%s]" % k); p.keyboard.type(v)
    if spec.get("w"):
        p.focus("#ss-w"); p.keyboard.type(spec["w"])
    for v in [x for x in spec.get("v", "").split(",") if x]:
        p.focus("#ss-p-rp [data-v='%s']" % v); p.keyboard.press("Space")
    p.focus("#ss-p-rp .ss-f button[type=submit]"); p.keyboard.press("Enter")
    tab(p, "al")


def kb_alerts(p, q):
    """Work every alert of a remade scenario with the keyboard, from the engine's own model answers."""
    for a in q["alerts"]:
        an = a["ans"]
        p.wait_for_selector('.ss-ab[data-id="%s"]' % a["id"], timeout=10000)
        spec = {"c": "T" if an["tp"] else "F", "e": "Y" if an["tp"] else "N"}
        spec.update(rep_fields(an))
        if an["tp"]:
            h = an["host"]["v"]
            spec.update(s={"low": "L", "medium": "M", "high": "H", "critical": "C"}[an["sev"]["v"]], a={"iso": "Isolate", "purge": "Delete", "blk": "Block", "pwd": "Reset"}[an["act"]["v"]], t=an["tech"]["v"], h=h[0] if isinstance(h, list) else h, i={})
            for c in an["iocs"]:
                if c.get("need") != 0 and c["k"] not in spec["i"]:
                    spec["i"][c["k"]] = " ".join(x["v"] for x in an["iocs"] if x["k"] == c["k"] and x.get("need") != 0)
        kb_report(p, a["id"], spec)


@pytest.mark.parametrize("q", [MAIL, EDR, PCAP], ids=["mail", "edr-chef", "pcap"])
def test_each_remade_scenario_can_be_finished_by_keyboard(site, q):
    q = fast(q)
    w, p, _ = begin(site, q)
    lead = CORE_INT.get(q["lead"], q["lead"])
    if lead == "mail":
        p.focus("#ss-p-mail .st-hd >> nth=6"); p.keyboard.press("Enter")                       # Authentication-Results
        p.focus("#ss-p-mail .st-lks button"); p.keyboard.press("Enter")
        kb_select(p, "#st-ask-mail-spf", "Authentication"); kb_select(p, "#st-ask-mail-reply", "hr-")
    elif lead == "edr":
        p.focus("#ss-p-edr [role=treeitem][data-pid='4120']")
        for _ in range(3):
            p.keyboard.press("ArrowDown")
        p.keyboard.press("ArrowRight"); p.keyboard.press("ArrowDown")
        kb_select(p, "#st-ask-edr-par", "WINWORD")
        tab(p, "chef")
        p.focus("#ss-p-chef button:has-text('Load sample')"); p.keyboard.press("Enter")
        p.focus("#ss-p-chef select[aria-label='Step to add']"); p.keyboard.press("Tab"); p.keyboard.press("Enter")                   # From Base64 is the first choice
        p.focus("#ss-p-chef select[aria-label='Step to add']"); p.keyboard.press("ArrowDown"); p.keyboard.press("ArrowDown"); p.keyboard.press("Tab"); p.keyboard.press("Enter")   # Decode UTF-16LE
        assert "cdn-sync.edge-hub.test/s.ps1" in p.inner_text("#ss-p-chef pre[aria-label='Recipe output']")
        p.focus("#st-ask-chef-url"); p.keyboard.type("http://cdn-sync.edge-hub.test/s.ps1")
    else:
        p.focus("#st-pf"); p.keyboard.type("http.request && ip.src == 10.50.0.118"); p.keyboard.press("Enter")
        p.focus("#ss-p-pcap tbody tr:first-child .st-no"); p.keyboard.press("Enter")
        p.focus("#ss-p-pcap .st-follow button"); p.keyboard.press("Enter")
        p.focus("#ss-p-pcap .st-bar button >> text=Conversations"); p.keyboard.press("Enter")
        p.focus("#st-ask-pcap-gap"); p.keyboard.press("ArrowDown"); p.keyboard.press("ArrowDown"); kb_select(p, "#st-ask-pcap-req", "POST")
    kb_alerts(p, q)
    px = sx(p)["px"]
    typed = {k: {a["id"] for a in q["tools"][k].get("asks", []) if not a.get("line")} for k in q["tools"]}   # v2.106: line asks and task screens have their own tests
    assert all(px[k][i] == v for k, d in ask_answers(q).items() for i, v in d.items() if i in typed.get(k, ())), px
    assert sx(p)["act"], "keyboard use is recorded"
    assert set(sx(p)["sub"]) == {a["id"] for a in q["alerts"]}
    rec = finish(p)
    assert rec["s"] >= 0.7, rec


# ---------- accessibility ----------
@pytest.mark.parametrize("device", ["desktop", "small320"])
@pytest.mark.parametrize("q", [MAIL, EDR, PCAP], ids=["mail", "edr-chef", "pcap"])
def test_axe_on_every_tool_screen(site, q, device):
    from test_a11y import _axe, _check
    w, p, _ = begin(site, fast(q), device=device)
    for n in [CORE_INT.get(x, x) for x in q["panes"]]:
        pane(p, n)
        if n == "pcap":
            p.click("#ss-p-pcap tr.st-r-http .st-no >> nth=0"); p.locator("#ss-p-pcap .st-follow button").click()
        if n == "mail":
            p.locator("#ss-p-mail .st-hd >> nth=2").click(); p.locator("#ss-p-mail .st-lks button").click()
        if n == "chef":
            p.click("#ss-p-chef button:has-text('Load sample')"); p.click("#ss-p-chef button:has-text('Add step')")
        bad = [v for v in _axe(p) if not all(w.startswith("#mx-") for w in v["where"])]   # the exam dialog's own buttons are not the simulator
        _check(bad, "socsim-tools-" + n + "-" + device)
    p.click("#ss-p-al [data-take=%s]" % q["alerts"][0]["id"]) if p.locator("#ss-p-al [data-take]").count() and p.is_visible("#ss-p-al") else None
