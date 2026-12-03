"""Worst-case saved data for the break-the-UI check (dev only; never deployed: tests/ is not in build/stage_site.py).

The app reads everything a user saves from localStorage and checks it against its own lists (cert names, path names,
lab ids), so made-up values are thrown away. The worst case is therefore the longest VALID values and the most a heavy
user can build up: every cert in My certs, the longest cert counting down, every path answer, every lab done. Each
state is {localStorage key: JSON text}, the same shape the app's own backup file uses.

States:
  demo   a first visit: nothing saved
  worst  a heavy user, every value at its longest or biggest
  one    every count at exactly 1 (1 cert, exam tomorrow, 1 lab done) to catch "1 days" / "1 certs"
  today  the exam is today, in 10 minutes (the countdown at zero)
"""
import datetime as dt
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]

# the cert names My certs accepts (VENDORS in src/app.html, Colleges left out), longest last
CERTS = [
    "A+", "CC", "CCNA", "SSCP", "CCSP", "CGRC", "CISSP", "Cloud+", "Linux+", "Server+", "Project+", "Network+", "Security+",
    "CySA+", "PenTest+", "SecurityX", "SecAI+", "CCST Networking", "CCST IT Support", "CCST Cybersecurity", "CCNA Cybersecurity",
    "CCNP Cybersecurity", "CCNP Enterprise", "CCNP Security", "LPIC-1", "LPIC-2", "Linux Essentials", "Security Essentials",
    "Cloud Practitioner", "Solutions Architect Associate", "Security Specialty", "Azure Fundamentals", "Azure Administrator",
    "Cloud and AI Security Engineer", "SAL1 · Security Analyst L1", "SAL2 · Security Analyst L2", "SEC1 · Cyber Security 101",
    "PT1 · Junior Pentester",
]
LONGEST = "Cloud and AI Security Engineer"
GUIDE_IDS = sorted(p.stem for p in (ROOT / "guides").glob("*.json") if not p.stem.startswith("_"))


def _labs():
    import subprocess
    js = ("global.window={};for(const l of ['python','bash','git','powershell','sql'])require(process.argv[1]+'/vendor/codelab-'+l+'.js');"
          "const o={};for(const [k,L] of Object.entries(window.CODELAB_LANGS))o[k]=L.units.flatMap(u=>u.labs.map(l=>l.id));console.log(JSON.stringify(o))")
    return json.loads(subprocess.run(["node", "-e", js, str(ROOT)], capture_output=True, text=True, check=True).stdout)


def _j(v):
    return json.dumps(v, ensure_ascii=False)


def states(today=None):
    today = today or dt.date.today()
    tomorrow = today + dt.timedelta(days=1)
    labs = _labs()
    now_ms = int(dt.datetime.now().timestamp() * 1000)

    # My certs: all 38, a real mix: passed long ago (expired), expiring within months, never expires, no month yet,
    # and one cert with a long list of continuing-education activities
    wallet = []
    for i, c in enumerate(CERTS):
        e = {"c": c, "ce": []}
        kind = i % 4
        if kind == 0:
            e.update(y=today.year - 3, m=today.month)            # expires about now
        elif kind == 1:
            e.update(y=2019, m=1)                                 # long expired
        elif kind == 2:
            e.update(y=today.year, m=today.month)                # just passed
        wallet.append(e)                                          # kind 3: no month given
    wallet[0]["ce"] = [{"a": a, "n": n} for a, n in zip(["course", "event", "exam", "teach", "work", "college", "other"] * 6, range(1, 43))]

    worst = {
        "cgcp.splash": None,
        "cgcp.wallet": _j(wallet),
        "cgcp.exam": _j({"c": LONGEST, "d": tomorrow.isoformat(), "t": "23:59", "w": [0, 1, 2, 3, 4, 5, 6], "h": 3,
                         "done": [(today - dt.timedelta(days=k)).isoformat() for k in range(1, 60)]}),
        "cgcp.mypath": _j({"exp": "sr", "goal": "20 year career", "hpw": 15, "wgu": "wgu",
                           "have": ["A+", "CC", "Network+", "Security+", "SSCP", "Cloud+", "CySA+", "CCNA", "CCST Networking", "PenTest+"]}),
        "cgcp.compare": _j({"a": LONGEST, "b": "SAL2 · Security Analyst L2"}),
        "cgcp.ready": _j(GUIDE_IDS),
        "cgcp.resume": _j({"n": LONGEST, "t": now_ms, "p": 47, "s": 99,
                           "o": {"id": "4-12", "t": "Configure Microsoft Defender for Cloud regulatory compliance standards, "
                                               "workflow automation, and continuous export to a Log Analytics workspace"}}),
        "cgcp.last": _j({"k": "g", "g": LONGEST, "t": now_ms}),
        "cgcp.lab": _j({"cur": "powershell", **{k: {"done": {i: 1 for i in v}} for k, v in labs.items()}}),
    }
    # guide progress: most of every guide ticked
    for g in GUIDE_IDS:
        worst["cgcp.%s.quizbest" % g] = "100"

    one = {
        "cgcp.wallet": _j([{"c": "Security+", "y": today.year, "m": today.month, "ce": [{"a": "course", "n": 1}]}]),
        "cgcp.exam": _j({"c": "Security+", "d": tomorrow.isoformat(), "t": "08:00", "w": [today.weekday() + 1 if today.weekday() < 6 else 0], "h": 1, "done": []}),
        "cgcp.mypath": _j({"exp": "new", "goal": "Network", "hpw": 6, "wgu": "no", "have": ["A+"]}),
        "cgcp.ready": _j(["secplus"]),
        "cgcp.lab": _j({"cur": "python", "python": {"done": {"u1.1": 1}}}),
    }
    soon = (dt.datetime.now() + dt.timedelta(minutes=10))
    todays = {
        "cgcp.exam": _j({"c": "Security+", "d": soon.date().isoformat(), "t": soon.strftime("%H:%M"), "w": [0, 1, 2, 3, 4, 5, 6], "h": 2, "done": []}),
    }
    return {"demo": {}, "worst": worst, "one": one, "today": todays}


if __name__ == "__main__":
    # write the worst case as a backup file the owner can import on his own device (Settings > Restore)
    print(json.dumps({k: v for k, v in states()["worst"].items() if v is not None}, indent=1, ensure_ascii=False)[:2000])
