"""CI config checks: the secret scan must only look at the branch being tested."""
import pathlib
import re

WORKFLOWS = pathlib.Path(__file__).resolve().parent.parent / ".github" / "workflows"


def test_gitleaks_git_is_scoped_to_head():
    found = False
    for wf in sorted(WORKFLOWS.glob("*.y*ml")):
        for line in wf.read_text().splitlines():
            if re.search(r"gitleaks\"?\s+git\b", line):
                found = True
                assert "--log-opts" in line, f"{wf.name}: `gitleaks git` needs --log-opts=\"HEAD\": {line.strip()}"
    assert found, "no `gitleaks git` step found; update this test if the scan moved"


def test_browser_tests_are_sharded_and_keep_the_required_check_name():
    # PR #90 (Nov 28 2026): one runner hit its 40-min limit, so the suite runs as parallel shards (4 since Nov 29 2026, 5 since Dec 15 2026). The ruleset
    # requires a check named exactly "Browser tests", so a gate job with that name must wait for every shard.
    ci = (WORKFLOWS / "ci.yml").read_text()
    assert "shard: [1, 2, 3, 4, 5]" in ci and "TEST_SHARD: ${{ matrix.shard }}/5" in ci
    gate = ci.split("  browser-tests:\n", 1)[1].split("\n  lighthouse:", 1)[0]
    assert "name: Browser tests\n" in gate and "needs: browser-shards" in gate and "if: always()" in gate
    assert 'test "$RESULT" = "success"' in gate


def test_every_test_lands_in_exactly_one_shard():
    from conftest import shard_of
    for total in (1, 2, 3, 4, 5):
        seen = [shard_of(i, total) for i in range(500)]
        assert set(seen) == set(range(1, total + 1))
        counts = [seen.count(s) for s in range(1, total + 1)]
        assert max(counts) - min(counts) <= 1           # evenly split
