"""Tests for quality_claim.py: a create-only subject claim against a real local remote, and queue's use of it."""
import argparse
import contextlib
import io
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import quality_claim as qc  # noqa: E402
import quality_metrics as m  # noqa: E402


def run(cwd, *args):
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, check=True)


class ClaimRaceTest(unittest.TestCase):
    """Two clones of one remote, as two parallel fix sessions: the second claim of a subject loses."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        t = Path(self.tmp.name)
        bare, self.a, self.b = t / "origin.git", t / "a", t / "b"
        run(t, "init", "-q", "--bare", "-b", "main", str(bare))
        run(t, "clone", "-q", str(bare), str(self.a))
        (self.a / "README.md").write_text("x\n")
        run(self.a, "add", "-A")
        run(self.a, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "-m", "base")
        run(self.a, "push", "-q", "origin", "HEAD:refs/heads/main")
        run(t, "clone", "-q", str(bare), str(self.b))

    def tearDown(self):
        self.tmp.cleanup()

    def claim(self, repo, subject, **kw):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = qc.claim(subject, repo=str(repo), **kw)
        return code, buf.getvalue()

    def test_second_claim_loses_and_changes_no_path(self):
        code, out = self.claim(self.a, "research/energy-store-hx", note="defect 0")
        self.assertEqual(code, 0, out)
        code, out = self.claim(self.b, "research/energy-store-hx")
        self.assertEqual(code, 4, out)
        self.assertIn("TAKEN", out)
        self.assertEqual(self.claim(self.b, "research/swe-orgs")[0], 0)
        live = qc.live_claims(str(self.b))
        self.assertEqual(sorted(live), ["research-energy-store-hx", "research-swe-orgs"])
        self.assertIn("defect 0", live["research-energy-store-hx"][1])
        # The claim commit is a child of main with main's tree, so no path-filtered workflow sees a change.
        sha = run(self.a, "ls-remote", "origin", "refs/heads/claim/quality-fix/research-energy-store-hx").stdout.split()[0]
        run(self.a, "fetch", "-q", "origin", sha)
        self.assertEqual(run(self.a, "rev-parse", f"{sha}^{{tree}}").stdout, run(self.a, "rev-parse", "origin/main^{tree}").stdout)
        self.assertEqual(run(self.a, "rev-parse", f"{sha}^").stdout, run(self.a, "rev-parse", "origin/main").stdout)

    def test_stale_claim_is_free_and_retaken(self):
        self.claim(self.a, "platform/agents")
        later = time.time() + (qc.STALE_HOURS + 1) * 3600
        self.assertEqual(qc.live_claims(str(self.b), now=later), {})
        code, out = self.claim(self.b, "platform/agents", now=later)
        self.assertEqual(code, 0, out)
        self.assertIn("platform-agents--2", out)

    def test_release(self):
        self.claim(self.a, "platform/agents")
        self.assertEqual(self.claim(self.a, "platform/agents", release=True)[0], 0)
        self.assertEqual(self.claim(self.b, "platform/agents")[0], 0)

    def test_unreadable_origin_is_none(self):
        self.assertIsNone(qc.live_claims(self.tmp.name + "/nowhere"))


class ShallowCloneTest(unittest.TestCase):
    """Reading claims in a shallow clone fetches the claim commits, not the history under them.

    2026-12-01: without --depth=1 the claim fetch pulled every ancestor of an old claim the
    clone lacked; one `queue` took 413 s and grew a 1,251-commit clone to 25,968 commits.
    """

    def test_live_claims_fetch_no_history_and_keep_main(self):
        with tempfile.TemporaryDirectory() as tmp:
            t = Path(tmp)
            bare, a, shallow = t / "origin.git", t / "a", t / "s"
            run(t, "init", "-q", "--bare", "-b", "main", str(bare))
            run(t, "clone", "-q", str(bare), str(a))
            ident = ["-c", "user.name=t", "-c", "user.email=t@example.invalid"]
            for i in range(12):
                (a / "f.txt").write_text(f"{i}\n")
                run(a, "add", "-A")
                run(a, *ident, "commit", "-q", "-m", f"c{i}")
            run(a, "push", "-q", "origin", "HEAD:refs/heads/main")
            # an old claim, cut from the third commit, as stale claims are
            old = run(a, "rev-parse", "HEAD~9").stdout.strip()
            made = run(a, *ident, "commit-tree", f"{old}^{{tree}}", "-p", old, "-m", "claim quality fix x").stdout.strip()
            run(a, "push", "-q", "origin", f"{made}:refs/heads/claim/quality-fix/x")
            run(t, "clone", "-q", "--depth=2", "--no-tags", f"file://{bare}", str(shallow))
            before = run(shallow, "rev-list", "--count", "HEAD").stdout.strip()
            live = qc.live_claims(str(shallow))
            self.assertEqual(sorted(live), ["x"])
            self.assertEqual(run(shallow, "rev-list", "--count", "HEAD").stdout.strip(), before)
            # main's 2 commits plus the claim commit alone, not the 3 below it
            self.assertEqual(run(shallow, "rev-list", "--count", "--all").stdout.strip(), "3")


class QueueMarksClaimsTest(unittest.TestCase):
    def test_claimed_row_goes_last_and_is_marked(self):
        # ventures/, not research/: the queue drops paused research subjects (quality_metrics.PAUSED_PREFIXES).
        def audit(subject, f):
            return {"subject": subject, "date": "2026-11-20", "_file": f,
                    "defects": [{"severity": "high", "what": f"bug in {subject}", "where": "x"}]}
        audits = [audit("ventures/aaa", "2026-11-20-aaa.json"), audit("ventures/bbb", "2026-11-20-bbb.json")]
        args = argparse.Namespace(cmd="queue", severity="high", seed=None, limit=10, no_git=True,
                                  no_prs=False, no_fetch=True)
        buf = io.StringIO()
        with mock.patch.object(m, "open_pr_titles", lambda: []), \
                mock.patch.object(qc, "live_claims", lambda: {"ventures-aaa": (int(time.time()) - 120, "claim x")}), \
                contextlib.redirect_stdout(buf):
            m.main_metrics(args, audits, {}, None, None)
        out = buf.getvalue()
        self.assertLess(out.index("ventures/bbb"), out.index("[high] ventures/aaa"))
        self.assertIn("claimed 2 min ago by another session", out)
        self.assertIn("quality_audit.py claim <subject>", out)

    def test_claim_shows_even_when_an_open_pr_names_the_row(self):
        # 2026-11-29: a row named by an unrelated redteam PR hid its live claim, so `claim` said TAKEN.
        audits = [{"subject": "ventures/aaa", "date": "2026-11-20", "_file": "2026-11-20-aaa.json",
                   "defects": [{"severity": "high", "what": "bug", "where": "x"}]}]
        args = argparse.Namespace(cmd="queue", severity="high", seed=None, limit=10, no_git=True,
                                  no_prs=False, no_fetch=True)
        buf = io.StringIO()
        with mock.patch.object(m, "open_pr_titles", lambda: [(9, "redteam: ventures/aaa status logic")]), \
                mock.patch.object(qc, "live_claims", lambda: {"ventures-aaa": (int(time.time()) - 60, "claim x")}), \
                contextlib.redirect_stdout(buf):
            m.main_metrics(args, audits, {}, None, None)
        out = buf.getvalue()
        self.assertIn("open PR naming it: #9", out)
        self.assertIn("claimed 1 min ago by another session", out)
        self.assertIn("1 shown already have", out)


class ReauditMarksClaimsTest(unittest.TestCase):
    URL = "https://github.com/o/r/pull/1"

    def audit(self, subject):
        return {"subject": subject, "date": "2026-11-20", "status": "audited",
                "_file": f"2026-11-20-{subject.split('/')[-1]}.json",
                "fix_prs": [self.URL], "defects": [{"severity": "high", "what": "bug", "fixed_by": self.URL}]}

    def run_reaudit(self, fix, old):
        # 2026-12-01: 13 of 15 `reaudit --paid` rows were claimed and nothing said so (run-record doc friction).
        audits = [self.audit(s) for s in ("ventures/aaa", "ventures/bbb", "ventures/ccc")]
        args = argparse.Namespace(cmd="reaudit", seed="s", limit=10, no_prs=False, research=False, paid=False)
        now = int(time.time())

        def live(repo=None, now_=None, app=qc.APP):
            return {k: (now - 120, "claim x") for k in (fix if app == qc.APP else old)}
        buf = io.StringIO()
        with mock.patch.object(m, "open_pr_titles", lambda: []), mock.patch.object(qc, "live_claims", live), \
                contextlib.redirect_stdout(buf):
            m.main_metrics(args, audits, {}, None, None)
        return buf.getvalue()

    def test_claimed_rows_go_last_and_are_marked(self):
        out = self.run_reaudit(fix={"ventures-aaa"}, old={"bbb-reaudit"})
        self.assertLess(out.index("ventures/ccc"), out.index("ventures/aaa"))
        self.assertLess(out.index("ventures/ccc"), out.index("ventures/bbb"))
        self.assertEqual(out.count("claimed 2 min ago by another session"), 2)
        self.assertIn("2 of these have a live claim", out)
        self.assertIn("quality_audit.py claim <subject> --note reaudit", out)

    def test_no_claims_no_claim_lines(self):
        out = self.run_reaudit(fix=set(), old=set())
        self.assertNotIn("claimed", out.replace("live claim", ""))
        self.assertNotIn("have a live claim", out)

    def test_reaudit_slug(self):
        self.assertEqual(qc.reaudit_slug("ventures/jobshop-quote"), "jobshop-quote-reaudit")
        self.assertEqual(qc.reaudit_slug("platform/email"), "email-reaudit")


if __name__ == "__main__":
    unittest.main()
