"""Career paths tab (v2.115): 6 fields, the new civilian jobs, "Who's hiring" pay, DoD 8140 work role chips,
job levels and Coast Guard rank -> civilian job links."""
import pytest

NEW_JOBS = ["Incident responder", "Threat intel analyst", "Detection engineer", "OT security engineer",
            "Supply-chain risk analyst", "DevSecOps engineer", "Systems analyst", "Database admin"]


def _open_paths(p):
    p.click("[data-dk=explore]:visible")
    p.wait_for_timeout(800)
    p.click('#sheet button[aria-selected][data-go="paths"]')
    p.wait_for_selector("#pt-trail .pt-list", state="visible")
    p.wait_for_timeout(300)


def _field(p, short):
    p.locator("#pt-trail .pt-row", has_text=short).first.click()
    p.wait_for_selector("#pt-trail .pt-jrow")
    p.wait_for_timeout(250)


def _job(p, name):
    p.locator("#pt-trail .pt-jrow", has_text=name).first.click()
    p.wait_for_selector("#pt-trail .pt-hire, #pt-trail .pt-civ")
    p.wait_for_timeout(250)


def test_six_fields_and_every_new_job_is_on_the_tree(site):
    w = site()
    p = w.page
    _open_paths(p)
    assert p.locator("#pt-trail .pt-list > .pt-row").count() == 6
    assert p.locator("#pt-tracks .ptn.is-kid").count() == 6
    names = []
    for i in range(1, 6):   # every civilian field (0 is the 20 year career)
        p.evaluate("i => { const b = document.createElement('button'); b.dataset.ptf = i; document.getElementById('pt-trail').appendChild(b); b.click(); }", i)
        p.wait_for_timeout(300)
        n = p.locator("#pt-trail .pt-jrow").count()
        assert n <= 5, "field %d has %d jobs: more than 5 crowd the tree on phones" % (i, n)
        names += p.locator("#pt-trail .pt-jrow .pt-rt b").all_inner_texts()
    for j in NEW_JOBS:
        assert j in names, j


@pytest.mark.parametrize("device", ["desktop", "small320"])
def test_job_page_shows_hiring_roles_and_level(site, device):
    w = site(device=device)
    p = w.page
    _open_paths(p)
    _field(p, "Cyber")
    _job(p, "Incident responder")
    t = p.locator("#pt-trail").inner_text()
    assert "Entry level" in t.replace("ENTRY LEVEL", "Entry level")
    hire = p.locator("#pt-trail .pt-hire").inner_text()
    for s in ("Any employer", "Federal civilian", "Cleared contractor", "$129,180", "$142,823", "GS-12", "Scott AFB", "Top Secret $126,839"):
        assert s in hire, s
    chips = p.locator("#pt-trail .pt-wr button").all_inner_texts()
    assert any(c.startswith("531") for c in chips) and any(c.startswith("212") for c in chips), chips
    # nothing spills out sideways on a small phone
    over = p.evaluate("() => { const t = document.getElementById('pt-trail'); return [...t.querySelectorAll('.pt-hire *')].some(e => e.getBoundingClientRect().right > t.getBoundingClientRect().right + 1); }")
    assert not over


def test_work_role_chip_opens_the_dod_tab_on_that_role(site):
    w = site()
    p = w.page
    _open_paths(p)
    _field(p, "Security")
    _job(p, "OT security engineer")
    p.locator("#pt-trail .pt-wr button", has_text="462").click()
    p.wait_for_timeout(900)
    assert p.evaluate("document.querySelector('#sheet .tabs [data-go=dod]').getAttribute('aria-selected')") == "true"
    assert "Control Systems Security Specialist" in p.locator("#sv-dod").inner_text()


def test_job_without_a_matrix_role_explains_why(site):
    w = site()
    p = w.page
    _open_paths(p)
    _field(p, "Security")
    _job(p, "Supply-chain risk analyst")
    assert p.locator("#pt-trail .pt-wr").count() == 0
    assert "OG-WRL-017" in p.locator("#pt-trail .pt-wrn").inner_text()


def test_non_cyber_job_uses_its_own_cleared_category_and_grade(site):
    w = site()
    p = w.page
    _open_paths(p)
    _field(p, "Admin")
    _job(p, "Help desk")
    hire = p.locator("#pt-trail .pt-hire").inner_text()
    assert "IT Specialist, GS-2210" in hire and "INFOSEC" not in hire
    assert "GS-7" in hire and "$43,106" in hire and "$104,040" in hire and "Scott AFB" not in hire


def test_rank_links_to_civilian_jobs_and_getting_out(site):
    w = site()
    p = w.page
    _open_paths(p)
    _field(p, "20 year career")
    _job(p, "IT1")
    civ = p.locator("#pt-trail .pt-civ button").all_inner_texts()
    assert civ == ["Systems admin", "Network admin", "SOC analyst"], civ
    p.locator("#pt-trail .pt-civ button", has_text="SOC analyst").click()
    p.wait_for_timeout(500)
    assert p.locator("#pt-trail .pt-head h3").inner_text() == "SOC analyst."
    _field_back = p.locator("#pt-trail .pt-crumb button", has_text="IT").first
    _field_back.click()
    p.wait_for_timeout(400)
    _field(p, "20 year career")
    _job(p, "IT1")
    p.locator("#pt-trail .pt-lk[data-go=out]").click()
    p.wait_for_timeout(900)
    assert p.evaluate("document.querySelector('#sheet .tabs [data-go=out]').getAttribute('aria-selected')") == "true"
