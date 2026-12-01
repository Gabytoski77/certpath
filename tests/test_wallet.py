"""v2.122: My certs (the cert wallet): add a cert with the month you passed, expiry and renewal, CE logging, the home
reminder near expiry, and the shared list with the DoD 8140 tab's "What I hold"."""
import datetime
import json

import pytest


def _ago(months):
    """(year, month) `months` before this month."""
    t = datetime.date.today()
    n = t.year * 12 + t.month - 1 - months
    return n // 12, n % 12 + 1


def _seed(p, wallet=None, ins=None):
    p.evaluate("([w,i])=>{if(w) localStorage.setItem('cgcp.wallet',JSON.stringify(w));if(i) localStorage.setItem('cgcp.ins',JSON.stringify(i));}", [wallet, ins])
    p.reload()
    p.wait_for_timeout(2500)


def _open(p, tab="wallet"):
    p.click("[data-dk=explore]:visible")
    p.wait_for_timeout(800)
    p.click(f'#sheet button[aria-selected][data-go="{tab}"]')
    p.wait_for_timeout(700)


def _wallet(p):
    return json.loads(p.evaluate("localStorage.getItem('cgcp.wallet')") or "[]")


def test_add_a_cert_then_log_ce(site):
    p = site("desktop").page
    _open(p)
    y, m = _ago(10)
    p.select_option("#wal-c", "Security+")
    p.select_option('[data-walm="new"]', str(m))
    p.select_option('[data-waly="new"]', str(y))
    p.click("#wal-add")
    p.wait_for_selector(".wal-card")
    card = p.inner_text(".wal-card")
    assert "Security+" in card and "2 yrs 2 months left" in card and "50 CEUs every 3 years" in card
    assert p.locator('.wal-card .wal-chip[data-cert="CySA+"]').count() == 1      # earning CySA+ also renews it
    assert "0 of 50" in card
    p.click('.wal-card [data-wal="ce"]')
    for _ in range(4):
        p.click('.wal-card [data-wal="plus"]')
    p.select_option(".wal-card [data-wala]", "event")
    p.click('.wal-card [data-wal="log"]')
    assert "5 of 50" in p.inner_text(".wal-card")
    w = _wallet(p)
    assert w == [{"c": "Security+", "y": y, "m": m, "ce": [{"a": "event", "n": 5}]}]
    # Security+ is no longer offered in the add list
    assert p.locator('#wal-c option[value="Security+"]').count() == 0


def test_needs_a_date_and_two_taps_to_remove(site):
    p = site("desktop").page
    _open(p)
    p.select_option("#wal-c", "CCNA")
    p.click("#wal-add")
    p.wait_for_timeout(300)
    assert _wallet(p) == [] and "month and year" in p.inner_text("#toast")
    y, m = _ago(2)
    _seed(p, [{"c": "CCNA", "y": y, "m": m, "ce": []}])
    _open(p)
    p.click('.wal-card [data-wal="rm"]')
    assert len(_wallet(p)) == 1 and "Tap again" in p.text_content('.wal-card [data-wal="rm"]')
    p.click('.wal-card [data-wal="rm"]')
    p.wait_for_timeout(300)
    assert _wallet(p) == [] and p.locator(".wal-card").count() == 0


def test_never_expiring_and_rule_change_dates(site):
    p = site("desktop").page
    _seed(p, [{"c": "Azure Fundamentals", "y": 2024, "m": 3, "ce": []},
              {"c": "Project+", "y": 2025, "m": 5, "ce": []},        # before Oct 2025: doesn't expire
              {"c": "Server+", "y": 2025, "m": 11, "ce": []}])      # after: 3 years
    _open(p)
    t = p.inner_text("#wal")
    assert t.count("Doesn't expire") == 2
    assert "expires Nov 2028" in t


def test_home_reminder_near_expiry(site):
    p = site("desktop").page
    y, m = _ago(32)                                  # Security+: 3 years = 36 months, so 4 months left
    _seed(p, [{"c": "Security+", "y": y, "m": m, "ce": []}])
    rt = p.locator("#st-ret .wal-rt")
    assert rt.count() == 1 and "expires in 4 months" in rt.inner_text()
    p.click("#st-ret .st-rt-go")
    p.wait_for_selector("#sv-wallet:not([hidden]) .wal-card")
    assert "4 months left" in p.inner_text(".wal-card .wal-st")
    # closing it is remembered
    p.reload()
    p.wait_for_timeout(2500)
    p.click("#st-ret .wal-rt [data-rt]")
    p.reload()
    p.wait_for_timeout(2500)
    assert p.locator("#st-ret .wal-rt").count() == 0


def test_no_reminder_when_far_off(site):
    p = site("desktop").page
    y, m = _ago(6)
    _seed(p, [{"c": "Security+", "y": y, "m": m, "ce": []}])
    assert p.locator("#st-ret .wal-rt").count() == 0


def test_one_list_with_dod_8140(site):
    p = site("desktop").page
    # an old "What I hold" tick moves into My certs; the degree stays where it was
    _seed(p, None, {"w": "enl", "r": "511", "h": {"Security+": True, "deg:b": True}})
    assert [e["c"] for e in _wallet(p)] == ["Security+"]
    assert json.loads(p.evaluate("localStorage.getItem('cgcp.ins')"))["h"] == {"deg:b": True}
    _open(p, "dod")
    assert p.get_attribute('#ins-app [data-insh="Security+"]', "aria-pressed") == "true"
    p.click('#ins-app [data-insh="CySA+"]')
    assert [e["c"] for e in _wallet(p)] == ["Security+", "CySA+"]
    p.click('#sheet button[aria-selected][data-go="wallet"]')
    p.wait_for_timeout(700)
    assert "Add the month you passed" in p.inner_text("#wal")


@pytest.mark.parametrize("device", ["small320", "iphone13"])
def test_fits_small_screens(site, device):
    p = site(device).page
    y, m = _ago(32)
    _seed(p, [{"c": "Cloud and AI Security Engineer", "ce": []}, {"c": "Security+", "y": y, "m": m, "ce": [{"a": "course", "n": 3}]}])
    _open(p)
    p.click('.wal-card [data-wal="ce"]')
    p.wait_for_timeout(300)
    over = p.evaluate("""()=>{var r=document.getElementById('wal').getBoundingClientRect();
      return [...document.querySelectorAll('#wal *')].filter(e=>e.getBoundingClientRect().right>r.right+1).map(e=>e.className||e.tagName).slice(0,5);}""")
    assert not over, over
