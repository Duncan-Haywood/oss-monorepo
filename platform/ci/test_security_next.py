import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(__file__))

import security_alerts  # noqa: E402
import security_next  # noqa: E402
from security_next import batch_of, claimed_numbers, json_triaged, parse_queue, pick, triaged_numbers  # noqa: E402

QUEUE = """# Security queue

Scanned commit: `8e093a6fe6a3` (the commit ...).

- [high] #7 `py/clear-text-storage-sensitive-data` in `platform/security/risk_review.py:490`: alerts/7.md
- [high] #65 `js/incomplete-sanitization` in `ventures/pay-app-guides/template.test.mjs:62`: alerts/65.md
- [medium] #120 `js/double-escaping` in `a.test.mjs:3`: alerts/120.md
- [medium] #200 `js/xss` in `b.html:9`: alerts/200.md
"""

TRIAGE = """# Security queue: alerts checked

| Alert | Rule |
| --- | --- |
| #7, #42 | py/clear-text |
| #68–#91 and the other usage.mjs | js/clear-text-storage |

- #115 to #118. Each decoder now decodes last.

## Not checked this run

Everything else, including #200.

## Second pass

- **Still unchecked:** the remaining alerts, #119 onward.
- #65 already fixed on main.
"""


class ParseTest(unittest.TestCase):
    def test_queue_lines_in_order(self):
        alerts, unavailable = parse_queue(QUEUE)
        self.assertIsNone(unavailable)
        self.assertEqual([a["number"] for a in alerts], [7, 65, 120, 200])
        self.assertEqual(alerts[1]["rule"], "js/incomplete-sanitization")

    def test_unavailable(self):
        alerts, unavailable = parse_queue("# Security queue\n\nUnavailable: HTTP 403\n")
        self.assertEqual(alerts, [])
        self.assertTrue(unavailable.startswith("Unavailable:"))

    def test_empty_queue(self):
        self.assertEqual(parse_queue("# Security queue\n\nEmpty: no open alerts.\n"), ([], None))

    def test_parses_what_security_alerts_renders(self):
        # The queue format and this parser live in two files; keep them in step.
        a = {"number": 9, "state": "open",
             "rule": {"id": "js/xss", "security_severity_level": "high", "severity": "error"},
             "tool": {"name": "CodeQL"},
             "most_recent_instance": {"location": {"path": "x.html", "start_line": 4},
                                      "message": {"text": "m"}, "commit_sha": "c" * 40},
             "created_at": "2026-11-25T00:00:00Z", "html_url": "https://example.test/9"}
        alerts, _ = parse_queue(security_alerts.render([a])["QUEUE.md"])
        self.assertEqual([(x["number"], x["rule"]) for x in alerts], [(9, "js/xss")])
        self.assertEqual(security_next.BRANCH_PREFIX, security_alerts.BRANCH_PREFIX)
        self.assertEqual(security_next.TRIAGE_GLOB, security_alerts.TRIAGE_NOTES)

    def test_triaged_ranges_and_singles(self):
        t = triaged_numbers(TRIAGE)
        self.assertTrue({7, 42, 65, 68, 80, 91, 115, 116, 118} <= t)
        self.assertNotIn(92, t)

    def test_unchecked_numbers_are_not_triaged(self):
        t = triaged_numbers(TRIAGE)
        self.assertNotIn(200, t)  # under "Not checked this run"
        self.assertNotIn(119, t)  # "#119 onward" on an "unchecked" line

    def test_triaged_section_is_not_work(self):
        q = QUEUE + "\n## Triaged, awaiting dismissal\n\n- [high] #12 `py/x` in `a.py:1`: alerts/12.md\n"
        self.assertNotIn(12, [a["number"] for a in parse_queue(q)[0]])

    def test_json_triage(self):
        self.assertEqual(json_triaged('{"false_positives": [{"number": 7}, {"number": "x"}, 3]}'), {7})
        self.assertEqual(json_triaged(""), set())
        self.assertEqual(json_triaged("[]"), set())

    def test_claimed_from_ls_remote(self):
        out = ("abc\trefs/heads/security-fix/code-scanning-7\n"
               "def\trefs/heads/security-fix/code-scanning-1049\n"
               "123\trefs/heads/security-fix/code-scanning-batch\n")
        self.assertEqual(claimed_numbers(out), {7, 1049})

    def test_pick_skips_claimed_and_triaged(self):
        alerts, _ = parse_queue(QUEUE)
        todo = pick(alerts, claimed={120}, triaged=triaged_numbers(TRIAGE))
        self.assertEqual([a["number"] for a in todo], [200])
        self.assertEqual(pick(alerts, claimed={7, 65, 120, 200}, triaged=set()), [])


def run(cwd, *args):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True)


class ClaimRaceTest(unittest.TestCase):
    """claim() against a real remote: create-only, so the second run for one alert loses."""

    def test_second_claim_loses(self):
        here = os.getcwd()
        with tempfile.TemporaryDirectory() as tmp:
            bare, a, b = (Path(tmp) / x for x in ("origin.git", "a", "b"))
            run(tmp, "init", "-q", "--bare", "-b", "main", str(bare))
            run(tmp, "clone", "-q", str(bare), str(a))
            run(a, "-c", "user.name=t", "-c", "user.email=t@example.invalid",
                "commit", "-q", "--allow-empty", "-m", "base")
            run(a, "push", "-q", "origin", "HEAD:refs/heads/main")
            run(a, "fetch", "-q", "origin")
            run(tmp, "clone", "-q", str(bare), str(b))
            try:
                os.chdir(a)
                self.assertTrue(security_next.claim(1049))
                run(b, "fetch", "-q", "origin")
                os.chdir(b)
                self.assertIsNone(security_next.claim(1049))
                self.assertTrue(security_next.claim(1050))
            finally:
                os.chdir(here)
            refs = run(a, "ls-remote", "origin").stdout
            for n in (1049, 1050):
                self.assertIn(f"refs/heads/{security_next.BRANCH_PREFIX}{n}", refs)


class LostClaimMessageTest(unittest.TestCase):
    """--claim with nothing workable says this run claimed nothing (a lost race reads as one)."""

    def _main(self, argv):
        import contextlib
        import io
        from unittest import mock

        ls = "\n".join(f"0\trefs/heads/{security_next.BRANCH_PREFIX}{n}" for n in (7, 65, 120, 200))

        def fake_git(*args, check=True):
            out = {"show": QUEUE, "ls-remote": ls}.get(args[0], "")
            return subprocess.CompletedProcess(args, 0, out, "")

        buf = io.StringIO()
        # fetch_queue_and_main reaches the real origin through fetch_ref, not the fake git:
        # 3.6 s a test and a moved origin/main in the clone running the suite (2026-11-30).
        with mock.patch.object(security_next, "git", fake_git), \
                mock.patch.object(security_next, "triaged_on_main", lambda: set()), \
                mock.patch.object(security_next, "fetch_queue_and_main", lambda: None), \
                mock.patch.object(security_next, "find_stale", lambda *a: {}), \
                contextlib.redirect_stdout(buf):
            code = security_next.main(argv)
        return code, buf.getvalue()

    def test_claim_with_nothing_workable(self):
        code, out = self._main(["--claim"])
        self.assertEqual(code, 3)
        self.assertIn("Nothing claimed by this run", out)

    def test_plain_read_keeps_short_message(self):
        code, out = self._main([])
        self.assertEqual(code, 3)
        self.assertNotIn("Nothing claimed", out)


BATCH_QUEUE = """# Security queue

- [high] #1489 `js/bad-tag-filter` in `ventures/pay-app-guides/txnotice.test.mjs:128`: alerts/1489.md
- [high] #1490 `js/double-escaping` in `ventures/pay-app-guides/txnotice.test.mjs:128`: alerts/1490.md
- [high] #1491 `js/bad-tag-filter` in `ventures/pay-app-guides/other.test.mjs:9`: alerts/1491.md
- [high] #1492 `js/double-escaping` in `ventures/pay-app-guides/other.test.mjs:9`: alerts/1492.md
- [high] #1493 `js/bad-tag-filter` in `ventures/elsewhere/x.mjs:1`: alerts/1493.md
"""


class BatchTest(unittest.TestCase):
    """The batch the alert files ask for: same file, plus the same rule beside it."""

    def test_same_file_and_same_rule_in_sibling(self):
        alerts, _ = parse_queue(BATCH_QUEUE)
        got = [a["number"] for a in batch_of(alerts[0], alerts)]
        # 1492: other rule, other file; 1493: same rule, other directory.
        self.assertEqual(got, [1490, 1491])

    def test_no_batch_for_a_lone_alert(self):
        alerts, _ = parse_queue(QUEUE)
        self.assertEqual(batch_of(alerts[0], alerts), [])

    def _main(self, argv, taken=()):
        import contextlib
        import io
        from unittest import mock

        claimed = []

        def fake_claim(n):
            if n in taken:
                return None
            claimed.append(n)
            return "abc123def4567890"

        def fake_git(*args, check=True):
            out = {"show": BATCH_QUEUE}.get(args[0], "")
            return subprocess.CompletedProcess(args, 0, out, "")

        buf = io.StringIO()
        with mock.patch.object(security_next, "git", fake_git), \
                mock.patch.object(security_next, "claim", fake_claim), \
                mock.patch.object(security_next, "triaged_on_main", lambda: set()), \
                mock.patch.object(security_next, "fetch_queue_and_main", lambda: None), \
                contextlib.redirect_stdout(buf):
            code = security_next.main(argv)
        return code, claimed, buf.getvalue()

    def test_claim_takes_the_batch(self):
        code, claimed, out = self._main(["--claim"])
        self.assertEqual(code, 0)
        self.assertEqual(claimed, [1489, 1490, 1491])
        self.assertIn("also claimed #1490, #1491", out)

    def test_work_hint_names_the_session_branch_in_the_cloud(self):
        hint = security_next.work_hint(1489, "abc123def4567890", "claude/hopeful-x")
        self.assertIn("git checkout -B claude/hopeful-x origin/main", hint)
        self.assertNotIn("checkout -B security-fix", hint)

    def test_work_hint_names_the_claim_branch_elsewhere(self):
        hint = security_next.work_hint(1489, "abc123def4567890", "main")
        self.assertIn("git checkout -B security-fix/code-scanning-1489 abc123def456", hint)

    def test_lost_batch_member_is_named(self):
        code, claimed, out = self._main(["--claim"], taken={1491})
        self.assertEqual(claimed, [1489, 1490])
        self.assertIn("Another run holds #1491", out)

    def test_no_batch_flag(self):
        code, claimed, out = self._main(["--claim", "--no-batch"])
        self.assertEqual(claimed, [1489])
        self.assertNotIn("Batch", out)

    def test_also_claims_a_caller_elsewhere(self):
        code, claimed, out = self._main(["--claim", "--also", "1493", "1490"])
        self.assertEqual(code, 0)
        self.assertEqual(claimed, [1489, 1490, 1491, 1493])  # 1490 already in the batch
        self.assertIn("--also: claimed #1493", out)

    def test_also_alone_claims_only_those(self):
        code, claimed, out = self._main(["--also", "1492", "9999"], taken={1492})
        self.assertEqual((code, claimed), (3, []))
        self.assertIn("another run holds #1492", out)
        self.assertIn("not workable (claimed, triaged, fixed or not queued): #9999", out)



class FixedSinceScanTest(unittest.TestCase):
    """An alert whose flagged line left main after the scan is not offered (#1544, #1547)."""

    OLD = "a\n  x.replaceAll('®', '®');\nb\n"

    def test_line_gone(self):
        why = security_next.line_gone(self.OLD, 2, "a\n  x.replaceAll('®', '&reg;');\nb\n")
        self.assertIn("line 2", why)

    def test_moved_line_stays(self):
        self.assertIsNone(security_next.line_gone(self.OLD, 2, "new\nlines\na\nx.replaceAll('®', '®');\n"))

    def test_file_gone(self):
        self.assertEqual(security_next.line_gone(self.OLD, 2, None), "the file is gone from main")

    def test_blank_or_out_of_range_line_is_unknown(self):
        self.assertIsNone(security_next.line_gone("a\n\nb\n", 2, "c\n"))
        self.assertIsNone(security_next.line_gone(self.OLD, 9, "c\n"))

    def test_gone_since_scan_reads_git(self):
        from unittest import mock
        sha = "0a16cf65b9baf495e1d142b84f404a0ae1947a0c"
        calls = []

        def fake_git(*args, check=True):
            calls.append(args)
            out, code = "", 0
            if args[:2] == ("show", "origin/security-alerts:alerts/1547.md"):
                out = f"- Last seen on commit: `{sha}`\n"
            elif args[:2] == ("show", f"{sha}:t.mjs"):
                out = self.OLD
            elif args[:2] == ("show", "origin/main:t.mjs"):
                out = "a\nb\n"
            elif args[0] == "cat-file":
                code = 0 if held else 1
            return subprocess.CompletedProcess(args, code, out, "")

        alert = {"number": 1547, "rule": "js/identity-replacement", "where": "t.mjs:2"}
        held = False
        with mock.patch.object(security_next, "git", fake_git):
            keep, gone = security_next.drop_fixed([alert, {**alert, "number": 1548}])
        self.assertEqual(keep, [{**alert, "number": 1548}])  # its alert file names no commit
        self.assertEqual([a["number"] for a, _ in gone], [1547])
        self.assertEqual(sum(1 for c in calls if c[0] == "fetch"), 1)

        # A scanned commit the clone already holds is read, not fetched: a depth-1 fetch of it
        # would mark it shallow and cut the history below it (2026-11-29).
        calls.clear()
        held = True
        with mock.patch.object(security_next, "git", fake_git):
            keep, gone = security_next.drop_fixed([alert])
        self.assertEqual([a["number"] for a, _ in gone], [1547])
        self.assertEqual([c for c in calls if c[0] == "fetch"], [])

    def test_refresh_keeps_main_history(self):
        """main goes through fetch_ref; only the queue branch is fetched at depth 1."""
        from unittest import mock
        calls, refs = [], []
        with mock.patch.object(security_next, "git",
                               lambda *a, check=True: calls.append(a) or subprocess.CompletedProcess(a, 0, "", "")), \
                mock.patch("fetch_ref.fetch_ref", lambda ref, **kw: refs.append(ref) or 0):
            security_next.fetch_queue_and_main()
        self.assertEqual(refs, ["main"])
        self.assertTrue(all("main" not in " ".join(c) for c in calls), calls)

    def test_main_does_not_claim_a_fixed_alert(self):
        import contextlib
        import io
        from unittest import mock
        alerts, _ = parse_queue(BATCH_QUEUE)
        claimed = []
        buf = io.StringIO()
        with mock.patch.object(security_next, "git",
                               lambda *a, check=True: subprocess.CompletedProcess(
                                   a, 0, BATCH_QUEUE if a[0] == "show" else "", "")), \
                mock.patch.object(security_next, "gone_since_scan",
                                  lambda a, f: "line 128 gone" if a["number"] == 1489 else None), \
                mock.patch.object(security_next, "claim", lambda n: claimed.append(n) or "abc123def4567890"), \
                mock.patch.object(security_next, "triaged_on_main", lambda: set()), \
                mock.patch.object(security_next, "fetch_queue_and_main", lambda: None), \
                contextlib.redirect_stdout(buf):
            code = security_next.main(["--claim", "--no-batch"])
        self.assertEqual(code, 0)
        self.assertEqual(claimed, [1490])
        self.assertIn("fixed since the scan, not offered: #1489", buf.getvalue())


class StaleClaimTest(unittest.TestCase):
    """A claim nobody is working on is offered again (2026-12-02: #1838 and #1758)."""

    import datetime as dt
    NOW = dt.datetime(2026, 12, 2, 1, 0, tzinfo=dt.timezone.utc)
    SCAN = dt.datetime(2026, 12, 1, 19, 30, tzinfo=dt.timezone.utc)

    def ago(self, hours):
        return self.NOW - self.dt.timedelta(hours=hours)

    def pr(self, number, text, open_=False, merged=None):
        return {"number": number, "text": text, "open": open_, "merged_at": merged}

    def test_named_numbers(self):
        self.assertEqual(security_next.named_numbers(
            "fix code-scanning alert #1864 (GHSA-x) and siblings #1865-#1868, #1872"),
            {1864, 1865, 1866, 1867, 1868, 1872})

    def test_old_claim_with_no_pr_is_stale(self):
        out = security_next.stale_claims({1838: self.ago(15)}, [], self.SCAN, self.NOW)
        self.assertIn("claimed 15 h ago", out[1838])

    def test_fresh_or_unknown_claim_is_kept(self):
        self.assertEqual(security_next.stale_claims(
            {1: self.ago(2), 2: None}, [], self.SCAN, self.NOW), {})

    def test_open_pr_keeps_the_claim(self):
        prs = [self.pr(21172, "alert #1864 and siblings #1865-#1868", open_=True)]
        self.assertEqual(security_next.stale_claims({1866: self.ago(30)}, prs, self.SCAN, self.NOW), {})

    def test_fix_merged_after_the_scan_waits_for_the_next_scan(self):
        prs = [self.pr(21173, "alert #1865", merged=self.ago(1))]
        self.assertEqual(security_next.stale_claims({1865: self.ago(30)}, prs, self.SCAN, self.NOW), {})

    def test_fix_merged_before_the_scan_did_not_hold(self):
        prs = [self.pr(20656, "alert #1758", merged=self.ago(37))]
        out = security_next.stale_claims({1758: self.ago(37)}, prs, self.SCAN, self.NOW)
        self.assertIn("PR #20656 merged before the scan", out[1758])

    def test_log_named_reads_security_merge_subjects(self):
        log = ("security: fix code-scanning alert #1890 (CVE-x) + #1891-#1893, base image (#21266)\n"
               "jobshop-site: MRPeasy alternative page (#21316)\n")
        self.assertEqual(security_next.log_named(log), {1890, 1891, 1892, 1893})
        self.assertEqual(security_next.log_named("unrelated #1893 (#21000)"), set())

    def test_fix_on_main_after_the_scan_keeps_the_claim_without_search(self):
        """#1893, 2026-12-06: the PR search missed a just-merged fix; main's log does not."""
        from unittest import mock
        queue = QUEUE + "\nScanned commit: `dbb0b08c24d3`\n"
        alerts, _ = parse_queue(queue)
        n = alerts[0]["number"]
        log = f"security: fix code-scanning alert #{n} (CVE-x) (#21266)\n"

        def fake_git(*args, check=True):
            return subprocess.CompletedProcess(args, 0, log if args[0] == "log" else "", "")

        with mock.patch.object(security_next, "git", fake_git), \
                mock.patch.object(security_next, "security_prs", lambda now: []), \
                mock.patch.object(security_next, "claim_time", lambda sha: self.ago(100)):
            out = security_next.find_stale(alerts[:1], {n: "sha"}, set(), queue)
        self.assertEqual(out, {})
        with mock.patch.object(security_next, "git",
                               lambda *a, check=True: subprocess.CompletedProcess(a, 0, "", "")), \
                mock.patch.object(security_next, "security_prs", lambda now: []), \
                mock.patch.object(security_next, "claim_time", lambda sha: self.ago(100)):
            self.assertIn(n, security_next.find_stale(alerts[:1], {n: "sha"}, set(), queue))

    def test_main_offers_and_takes_over_a_stale_claim(self):
        import contextlib
        import io
        from unittest import mock
        taken = []
        ls = "\n".join(f"sha{n}\trefs/heads/{security_next.BRANCH_PREFIX}{n}" for n in (7, 65, 120, 200))

        def fake_git(*args, check=True):
            out = {"show": QUEUE, "ls-remote": ls}.get(args[0], "")
            return subprocess.CompletedProcess(args, 0, out, "")

        buf = io.StringIO()
        with mock.patch.object(security_next, "git", fake_git), \
                mock.patch.object(security_next, "triaged_on_main", lambda: set()), \
                mock.patch.object(security_next, "fetch_queue_and_main", lambda: None), \
                mock.patch.object(security_next, "gone_since_scan", lambda a, f: None), \
                mock.patch.object(security_next, "find_stale", lambda *a: {65: "claimed 20 h ago"}), \
                mock.patch.object(security_next, "claim",
                                  lambda n, stale="": taken.append((n, stale)) or "abc123def4567890"), \
                contextlib.redirect_stdout(buf):
            code = security_next.main(["--claim", "--no-batch"])
        self.assertEqual(code, 0)
        self.assertEqual(taken, [(65, "sha65")])
        self.assertIn("stale claim, offered again: #65", buf.getvalue())

    def test_takeover_needs_the_old_sha(self):
        """claim(n, stale=sha) replaces that claim, and loses if the branch moved."""
        here = os.getcwd()
        with tempfile.TemporaryDirectory() as tmp:
            bare, a = Path(tmp) / "origin.git", Path(tmp) / "a"
            run(tmp, "init", "-q", "--bare", "-b", "main", str(bare))
            run(tmp, "clone", "-q", str(bare), str(a))
            run(a, "-c", "user.name=t", "-c", "user.email=t@example.invalid",
                "commit", "-q", "--allow-empty", "-m", "base")
            run(a, "push", "-q", "origin", "HEAD:refs/heads/main")
            run(a, "fetch", "-q", "origin")
            try:
                os.chdir(a)
                old = security_next.claim(1838)
                self.assertTrue(old)
                self.assertIsNone(security_next.claim(1838, "0" * 40))
                new = security_next.claim(1838, old)
                self.assertTrue(new)
                self.assertNotEqual(new, old)
                self.assertIsNone(security_next.claim(1838, old))
            finally:
                os.chdir(here)


if __name__ == "__main__":
    unittest.main()
