"""v2.112: a phone never runs an old saved PBQ engine after an update.

The service worker saves the PBQ engines (vendor/pbq-engine.js, socsim.js, socsim-tools.js, pentestlab.js) and used to
serve the saved copy first, refreshing it in the background. After v2.111 that brought an old socsim-tools.js (from
before the v2.110 fix) back on a phone, and its styles broke the home screen again after a TryHackMe PBQ.
Now the page asks for each engine as vendor/<name>.js?h=<hash of the file>, like the guides: a changed engine is a new
address. The saved copy under an old hash is never used, and it is deleted once the new one is saved."""
import hashlib, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENGINES = ("pbq-engine", "socsim", "socsim-tools", "pentestlab", "codelab", "codelab-python", "codelab-bash", "codelab-git", "codelab-powershell", "codelab-sql")


def test_page_asks_for_each_engine_by_its_current_hash():
    page = (ROOT / "index.html").read_text(encoding="utf8")
    for e in ENGINES:
        h = hashlib.sha256((ROOT / "vendor" / (e + ".js")).read_bytes()).hexdigest()[:8]
        found = re.findall(r'"vendor/%s\.js(\?h=[0-9a-f]+)?"' % re.escape(e), page)
        assert found == ["?h=" + h], "%s: the page loads %r, the file's hash is %s (run build/build_site.py)" % (e, found, h)


def test_old_saved_engine_is_never_used_and_gets_deleted(site):
    w = site(wait=1500)
    p = w.page
    p.evaluate("navigator.serviceWorker.ready")
    p.reload()
    p.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller !== null", timeout=45000)
    cur = re.search(r'vendor/socsim-tools\.js\?h=[0-9a-f]+', (ROOT / "index.html").read_text(encoding="utf8")).group(0)
    real = (ROOT / "vendor" / "socsim-tools.js").read_text(encoding="utf8")
    got = p.evaluate("""async (cur) => {
      const name = (await caches.keys()).find(k => k.startsWith('certpath-'));
      const c = await caches.open(name);
      const old = 'window.__OLD_ENGINE = 1; /* an engine from an older release */';
      await c.put(new Request('vendor/socsim-tools.js?h=00000000'), new Response(old, {headers: {'content-type': 'text/javascript'}}));
      await c.put(new Request('vendor/socsim-tools.js'), new Response(old, {headers: {'content-type': 'text/javascript'}}));
      const body = await (await fetch(cur)).text();
      await new Promise(r => setTimeout(r, 800));   // the worker deletes the older copies after saving the new one
      const keys = (await c.keys()).map(r => new URL(r.url)).filter(u => u.pathname.endsWith('/vendor/socsim-tools.js')).map(u => u.search);
      return {body, keys};
    }""", cur)
    assert got["body"] == real, "the page got an old saved engine instead of the current one"
    assert got["keys"] == [cur.split("socsim-tools.js")[1]], "older saved copies must be deleted: %r" % got["keys"]
