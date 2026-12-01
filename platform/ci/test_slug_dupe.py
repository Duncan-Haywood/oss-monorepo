"""Tests for slug_dupe.py against a throwaway origin."""
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

import slug_dupe


def run(cwd, *args):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True,
                          env=dict(os.environ, GIT_TERMINAL_PROMPT="0",
                                   GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t",
                                   GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@t")).stdout.strip()


class T(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        origin, self.clone = root / "o.git", root / "c"
        run(root, "init", "--bare", "-b", "main", str(origin))
        run(root, "clone", str(origin), str(self.clone))
        (self.clone / "ventures/foo-calc").mkdir(parents=True)
        (self.clone / "ventures/foo-calc/a.txt").write_text("x")
        run(self.clone, "add", "-A")
        run(self.clone, "commit", "-m", "foo-calc: new venture")
        run(self.clone, "push", "origin", "HEAD:main")
        run(self.clone, "push", "origin", "HEAD:refs/heads/claude/bar-tool-1")
        run(self.clone, "fetch", "origin")
        self.cwd = os.getcwd()
        os.chdir(self.clone)

    def tearDown(self):
        os.chdir(self.cwd)
        self.tmp.cleanup()

    def test_on_main(self):
        on_main, commits, _ = slug_dupe.check("foo-calc")
        self.assertTrue(on_main)
        self.assertEqual(len(commits), 1)
        import contextlib, io
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(slug_dupe.main(["foo-calc"]), 1)
        self.assertIn("already on origin/main", out.getvalue())
        self.assertNotIn("no duplicate found", out.getvalue())

    def test_recent_commit_without_directory_is_duplicate(self):
        (self.clone / "other.txt").write_text("y")
        run(self.clone, "add", "-A")
        run(self.clone, "commit", "-m", "baz-gadget: started")
        run(self.clone, "push", "origin", "HEAD:main")
        run(self.clone, "fetch", "origin")
        on_main, commits, _ = slug_dupe.check("baz-gadget")
        self.assertFalse(on_main)
        self.assertEqual(len(commits), 1)
        import contextlib, io
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(slug_dupe.main(["baz-gadget"]), 1)
        self.assertIn("landed recently", out.getvalue())
        self.assertNotIn("no duplicate found", out.getvalue())

    def test_directory_older_than_window_is_still_duplicate(self):
        (self.clone / "ventures/old-tool").mkdir(parents=True)
        (self.clone / "ventures/old-tool/a.txt").write_text("x")
        run(self.clone, "add", "-A")
        os.environ["GIT_AUTHOR_DATE"] = os.environ["GIT_COMMITTER_DATE"] = "2020-01-01T00:00:00"
        try:
            run(self.clone, "commit", "-m", "old-tool: new venture")
        finally:
            del os.environ["GIT_AUTHOR_DATE"], os.environ["GIT_COMMITTER_DATE"]
        run(self.clone, "push", "origin", "HEAD:main")
        run(self.clone, "fetch", "origin")
        on_main, commits, _ = slug_dupe.check("old-tool")
        self.assertTrue(on_main)
        self.assertEqual(commits, [])
        self.assertEqual(slug_dupe.main(["old-tool"]), 1)

    def test_branch_only_is_notice(self):
        on_main, commits, branches = slug_dupe.check("bar-tool")
        self.assertFalse(on_main)
        self.assertEqual(commits, [])
        self.assertEqual(branches, ["claude/bar-tool-1"])
        import contextlib, io
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(slug_dupe.main(["bar-tool"]), 0)
        self.assertIn("notice: branch claude/bar-tool-1", out.getvalue())
        self.assertNotIn("no duplicate found", out.getvalue())

    def test_unknown_slug_says_no_duplicate(self):
        import contextlib, io
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(slug_dupe.main(["nope-zzz"]), 0)
        self.assertIn("nope-zzz: no duplicate found", out.getvalue())
        # Nobody has claimed it, so the next step is the claim (a later PR is invisible here).
        self.assertIn("roadmap_claim.py <app> --slug nope-zzz", out.getvalue())

    def test_default_window_is_14_days(self):
        seen = []
        orig = slug_dupe.check
        slug_dupe.check = lambda slug, days, remote, **kw: seen.append((days, remote)) or (False, [], [])
        try:
            slug_dupe.main(["x"])
        finally:
            slug_dupe.check = orig
        self.assertEqual(seen, [(14, "origin")])

    def test_own_claim_says_held_not_claim_it(self):
        # friction 2026-11-30 18:25: after its own claim, slug_dupe still said
        # "unless you have claimed it, claim it before building".
        import contextlib, io
        orig = slug_dupe.check
        def fake(slug, days, remote, mine=None):
            mine.append("claim/process/zed")
            return False, [], []
        slug_dupe.check = fake
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                slug_dupe.main(["zed", "--no-fetch", "--no-search"])
        finally:
            slug_dupe.check = orig
        self.assertIn("claimed by this run: claim/process/zed", out.getvalue())
        self.assertNotIn("unless you have claimed it", out.getvalue())

    def test_check_default_window_is_14_days(self):
        import inspect
        self.assertEqual(inspect.signature(slug_dupe.check).parameters["days"].default, 14)

    def test_current_and_archive_branches_are_not_notices(self):
        run(self.clone, "checkout", "-b", "claude/qux-widget-1")
        run(self.clone, "push", "origin", "claude/qux-widget-1")
        run(self.clone, "push", "origin", "HEAD:refs/heads/archive/qux-widget-old")
        run(self.clone, "push", "origin", "HEAD:refs/heads/claude/qux-widget-2")
        _, _, branches = slug_dupe.check("qux-widget")
        self.assertEqual(branches, ["claude/qux-widget-2"])

    def test_own_claim_branch_is_not_a_notice(self):
        import contextlib, io
        tree = run(self.clone, "rev-parse", "HEAD^{tree}")
        mine = run(self.clone, "commit-tree", tree, "-m", "claim x {run aaaaaaaaaa} (1)")
        theirs = run(self.clone, "commit-tree", tree, "-m", "claim x {run bbbbbbbbbb} (2)")
        run(self.clone, "push", "origin", f"{mine}:refs/heads/claim/app/zed-gizmo")
        run(self.clone, "push", "origin", f"{theirs}:refs/heads/claim/app/zed-gizmo--2")
        os.environ["ROADMAP_CLAIM_RUN"] = "x"
        try:
            import hashlib
            tag = hashlib.sha256(b"x").hexdigest()[:10]
            self.assertTrue(slug_dupe.own_claim(mine, tag="aaaaaaaaaa"))
            self.assertFalse(slug_dupe.own_claim(theirs, tag="aaaaaaaaaa"))
            self.assertFalse(slug_dupe.own_claim("0" * 40, tag="aaaaaaaaaa"))
            # With this session's real tag neither commit is ours, so both stay listed.
            self.assertNotEqual(tag, "aaaaaaaaaa")
            _, _, branches = slug_dupe.check("zed-gizmo")
            self.assertEqual(sorted(branches), ["claim/app/zed-gizmo", "claim/app/zed-gizmo--2"])
            # A rival's claim is listed, so no "claim it" hint.
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                slug_dupe.main(["zed-gizmo", "--no-fetch", "--no-search"])
            self.assertIn("notice: branch claim/app/zed-gizmo", out.getvalue())
            self.assertNotIn("roadmap_claim.py", out.getvalue())
            mine2 = run(self.clone, "commit-tree", tree, "-m", f"claim y {{run {tag}}} (3)")
            run(self.clone, "push", "-f", "origin", f"{mine2}:refs/heads/claim/app/zed-gizmo")
            _, _, branches = slug_dupe.check("zed-gizmo")
            self.assertEqual(branches, ["claim/app/zed-gizmo--2"])
        finally:
            del os.environ["ROADMAP_CLAIM_RUN"]

    def test_help_uses_summary_line(self):
        import contextlib, io
        out = io.StringIO()
        with contextlib.redirect_stdout(out), self.assertRaises(SystemExit):
            slug_dupe.main(["--help"])
        self.assertIn("Has someone already shipped", out.getvalue())

    def test_missing_ref_is_an_error_not_no_duplicate(self):
        import contextlib, io
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            self.assertEqual(slug_dupe.main(["foo-calc", "--remote", "nosuch"]), 2)
        self.assertNotIn("no duplicate found", out.getvalue())
        self.assertIn("nosuch/main not found", err.getvalue())

    def test_bad_slugs_are_rejected(self):
        import contextlib, io
        for bad in ["", " ", "*", "a/b", "a\\b"]:
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(slug_dupe.main([bad]), 2, bad)

    def test_unknown(self):
        self.assertEqual(slug_dupe.check("nope-zzz"), (False, [], []))

    def test_title_keyword_is_searched_not_refused(self):
        # "prompts: review" and "reaudit: <slug>" were refused as "not a venture slug"
        # (friction 2026-11-28); a keyword is searched in commit subjects and PR titles.
        import contextlib, io
        (self.clone / "r.txt").write_text("y")
        run(self.clone, "add", "-A")
        run(self.clone, "commit", "-m", "Prompts: review 2026-11-28 (#7)")
        run(self.clone, "push", "origin", "HEAD:main")
        run(self.clone, "fetch", "origin")
        on_main, commits, branches = slug_dupe.check("prompts: review")
        self.assertEqual((on_main, len(commits), branches), (False, 1, []))
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            self.assertEqual(slug_dupe.main(["prompts:  review", "--no-fetch", "--no-search"]), 1)
            self.assertEqual(slug_dupe.main(["reaudit: nope-zzz", "--no-fetch", "--no-search"]), 0)
        self.assertIn("landed recently", out.getvalue())
        self.assertIn("reaudit: nope-zzz: no duplicate found", out.getvalue())
        self.assertIn("title keyword", err.getvalue())

    def test_refreshes_stale_origin_main_first(self):
        # A sibling merges after this clone last fetched: the local origin/main
        # cannot see it, so only the refresh catches the duplicate.
        import contextlib, io
        sib = Path(self.tmp.name) / "sib"
        run(Path(self.tmp.name), "clone", str(Path(self.tmp.name) / "o.git"), str(sib))
        (sib / "ventures/late-tool").mkdir(parents=True)
        (sib / "ventures/late-tool/a.txt").write_text("x")
        run(sib, "add", "-A")
        run(sib, "commit", "-m", "late-tool: sibling merged it")
        run(sib, "push", "origin", "HEAD:main")
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(slug_dupe.main(["late-tool", "--no-fetch"]), 0)
            self.assertEqual(slug_dupe.main(["late-tool"]), 1)


    def test_deepen_timeout_still_refreshes_tip_and_names_window(self):
        # The tip fetch (days=0) must happen even when the deepen runs out of budget,
        # and the note must say the window was cut rather than claim --days.
        import contextlib, io
        calls = []
        orig_fetch, orig_shallow = slug_dupe.fetch_ref.fetch_ref, slug_dupe.fetch_ref.is_shallow

        def fake(ref, remote, days, cwd, out, timeout=None):
            calls.append((days, timeout))
            if days:
                raise subprocess.TimeoutExpired("git fetch", timeout)
            return 0
        slug_dupe.fetch_ref.fetch_ref, slug_dupe.fetch_ref.is_shallow = fake, lambda cwd: True
        err = io.StringIO()
        try:
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
                self.assertEqual(slug_dupe.main(["foo-calc", "--days", "100000", "--budget", "5"]), 1)
        finally:
            slug_dupe.fetch_ref.fetch_ref, slug_dupe.fetch_ref.is_shallow = orig_fetch, orig_shallow
        self.assertEqual(calls, [(0, None), (100000, 5)])
        self.assertIn("searched back to", err.getvalue())

    def test_full_clone_skips_the_deepen(self):
        import contextlib, io
        calls = []
        orig = slug_dupe.fetch_ref.fetch_ref
        slug_dupe.fetch_ref.fetch_ref = lambda ref, remote, days, cwd, out, timeout=None: calls.append(days) or 0
        try:
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                slug_dupe.main(["nope-zzz"])
        finally:
            slug_dupe.fetch_ref.fetch_ref = orig
        self.assertEqual(calls, [0])  # the test clone is not shallow


    def test_search_answer_skips_the_deepen(self):
        # PR titles cover the window, so a shallow clone fetches only the tip (no ~30 s deepen);
        # when the search fails, the deepen runs as before.
        import contextlib, io
        orig = (slug_dupe.fetch_ref.fetch_ref, slug_dupe.fetch_ref.is_shallow, slug_dupe.repo_of, slug_dupe.search_prs)
        for answer, want in [(([], []), [0]), (None, [0, 14])]:
            calls = []
            slug_dupe.fetch_ref.fetch_ref = lambda ref, remote, days, cwd, out, timeout=None: calls.append(days) or 0
            slug_dupe.fetch_ref.is_shallow = lambda cwd: True
            slug_dupe.repo_of = lambda remote="origin": "o/r"
            slug_dupe.search_prs = lambda slug, days, repo, a=answer, **kw: a
            try:
                with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                    self.assertEqual(slug_dupe.main(["nope-zzz"]), 0)
            finally:
                (slug_dupe.fetch_ref.fetch_ref, slug_dupe.fetch_ref.is_shallow,
                 slug_dupe.repo_of, slug_dupe.search_prs) = orig
            self.assertEqual(calls, want, answer)


class Search(unittest.TestCase):
    """search_prs: GitHub search covers the --days window whatever the clone's depth."""

    def fake(self, items, rc=0):
        import json
        seen = {}

        def run(cmd, **kw):
            seen["cmd"] = cmd
            return subprocess.CompletedProcess(cmd, rc, json.dumps({"items": items}), "")
        return run, seen

    def test_merged_open_and_loose_matches(self):
        import datetime as dt
        run, seen = self.fake([
            {"number": 5, "state": "closed", "title": "x: Foo-Calc part 2",
             "pull_request": {"merged_at": "2026-11-20T01:00:00Z"}},
            {"number": 6, "state": "open", "title": "foo-calc: wip", "created_at": "2026-11-25T00:00:00Z",
             "pull_request": {"merged_at": None}},
            {"number": 7, "state": "closed", "title": "foo calc loosely", "pull_request": {"merged_at": "2026-11-21"}},
            {"number": 8, "state": "closed", "title": "foo-calc closed unmerged", "pull_request": {"merged_at": None}},
            {"number": 9, "state": "closed", "title": "foo-calc old", "pull_request": {"merged_at": "2026-10-01"}},
        ])
        merged, open_ = slug_dupe.search_prs("foo-calc", 14, "o/r", run=run, today=dt.date(2026, 11, 26))
        self.assertEqual(merged, ["#5 2026-11-20 x: Foo-Calc part 2"])
        self.assertEqual(open_, ["#6 2026-11-25 foo-calc: wip"])
        self.assertIn('q=repo:o/r is:pr in:title "foo-calc" updated:>=2026-11-12', seen["cmd"])

    def test_spaced_title_is_a_possible_match_not_a_duplicate(self):
        import datetime as dt
        run, _ = self.fake([
            {"number": 7, "state": "closed", "title": "foo calc loosely", "pull_request": {"merged_at": "2026-11-21"}},
            {"number": 10, "state": "open", "title": "redteam: Foo Calc 2026-11-28", "pull_request": {"merged_at": None}},
            {"number": 11, "state": "closed", "title": "foo calc unmerged", "pull_request": {"merged_at": None}},
            {"number": 12, "state": "closed", "title": "food calculator", "pull_request": {"merged_at": "2026-11-21"}},
        ])
        loose = []
        merged, open_ = slug_dupe.search_prs("foo-calc", 14, "o/r", run=run, today=dt.date(2026, 11, 26),
                                             loose=loose)
        self.assertEqual((merged, open_), ([], []))
        self.assertEqual(loose, ["#7 2026-11-21 foo calc loosely", "#10 open redteam: Foo Calc 2026-11-28"])

    def test_unavailable_is_none(self):
        run, _ = self.fake([], rc=1)
        self.assertIsNone(slug_dupe.search_prs("foo-calc", 14, "o/r", run=run))

        def boom(cmd, **kw):
            raise FileNotFoundError("gh")
        self.assertIsNone(slug_dupe.search_prs("foo-calc", 14, "o/r", run=boom))

    def test_repo_of_urls(self):
        orig = slug_dupe.git
        try:
            for url, want in [("https://github.com/A/b.git", "A/b"), ("git@github.com:A/b.git", "A/b"),
                              ("http://local_proxy@127.0.0.1:1/git/A/b", "A/b"), ("/tmp/o.git", None)]:
                slug_dupe.git = lambda *a, u=url: (0, u + "\n")
                self.assertEqual(slug_dupe.repo_of(), want, url)
        finally:
            slug_dupe.git = orig


if __name__ == "__main__":
    unittest.main()
