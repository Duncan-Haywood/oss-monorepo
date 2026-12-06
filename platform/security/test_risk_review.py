"""Tests for platform/security/risk_review.py.  Run: cd platform/security && python3 -m unittest test_risk_review"""
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))

import risk_review as rr  # noqa: E402


def diff(path, added=(), removed_at=(), new=False):
    lines = [f"diff --git a/{path} b/{path}"]
    if new:
        lines.append("new file mode 100644")
    lines += [f"--- a/{path}", f"+++ b/{path}"]
    for n in removed_at:
        lines += [f"@@ -{n},1 +{n},0 @@", "-old line"]
    if added:
        lines.append(f"@@ -0,0 +1,{len(added)} @@")
        lines += [f"+{a}" for a in added]
    return "\n".join(lines) + "\n"


def ids(result):
    return {c["id"] for c in result["checks"]}


class LicenceTests(unittest.TestCase):
    def _relicense(self, text):
        files = rr.parse_unified_diff(diff("ventures/x/LICENSE", ["new"], removed_at=[1]))
        return rr.review(files, head_text=lambda p: text)["escalate"]

    def test_the_all_rights_reserved_template_is_allowed(self):
        text = (ROOT / "portfolio/monetization/licences/ALL-RIGHTS-RESERVED").read_text()
        self.assertEqual(rr.licence_name(text), "LicenseRef-AllRightsReserved")
        self.assertEqual(self._relicense(text), [])

    def test_fsl_and_mit_stay_allowed(self):
        self.assertEqual(self._relicense((ROOT / "LICENSE").read_text()), [])
        self.assertEqual(self._relicense("Permission is hereby granted, free of charge, ..."), [])

    def test_a_bare_all_rights_reserved_line_or_other_licence_is_not_enough(self):
        self.assertTrue(self._relicense("Copyright (c) 2026 X. All rights reserved."))
        self.assertTrue(self._relicense("GNU AFFERO GENERAL PUBLIC LICENSE Version 3"))


class ParseTests(unittest.TestCase):
    def test_added_and_removed_lines_are_tracked_per_file(self):
        files = rr.parse_unified_diff(diff("a.md", ["x", "y"], removed_at=[7]) + diff("b.py", ["z"], new=True))
        self.assertEqual(files["a.md"].added, ["x", "y"])
        self.assertEqual(files["a.md"].removed_old_lines, [7])
        self.assertEqual(files["b.py"].status, "A")

    def test_lines_starting_with_plus_plus_or_minus_minus_inside_a_hunk_count(self):
        # Quality audit 2026-11-30-security.json: "+++x" / "---x" inside a hunk
        # were skipped as file headers, so `++<key>` went unscanned and a
        # removed `-- ...` guardrail line went uncounted.
        key = "AKIA" + "IOSFODNN7EXAMPLE"
        text = ("diff --git a/n.md b/n.md\n--- a/n.md\n+++ b/n.md\n@@ -1,2 +1,2 @@\n"
                "--- hr\n-second\n+++" + key + "\n+ok\n")
        f = rr.parse_unified_diff(text)["n.md"]
        self.assertEqual(f.added, ["++" + key, "ok"])
        self.assertEqual(f.removed_old_lines, [1, 2])
        self.assertEqual(rr.find_secrets({"n.md": f}), [("n.md", "AWS access key id")])

    def test_file_headers_of_a_second_file_are_still_skipped(self):
        text = ("diff --git a/a.md b/a.md\n--- a/a.md\n+++ b/a.md\n@@ -3 +3 @@\n-x\n+y\n"
                "diff --git a/b.md b/b.md\n--- a/b.md\n+++ b/b.md\n@@ -1 +1 @@\n-p\n+q\n")
        files = rr.parse_unified_diff(text)
        self.assertEqual((files["a.md"].added, files["a.md"].removed_old_lines), (["y"], [3]))
        self.assertEqual((files["b.md"].added, files["b.md"].removed_old_lines), (["q"], [1]))

    def test_section_range_stops_at_next_heading_of_same_level(self):
        text = "# T\n## A\na\n## Guardrails\ng1\n### sub\ng2\n## After\nz\n"
        self.assertEqual(rr.section_range(text, r"^## Guardrails"), (4, 7))


class CheckTests(unittest.TestCase):
    def test_instruction_edit_triggers_the_instruction_check_but_run_data_does_not(self):
        r = rr.review(rr.parse_unified_diff(diff("CLAUDE.md", ["new rule"])))
        self.assertIn("C-instructions", ids(r))
        r = rr.review(rr.parse_unified_diff(diff("prompts/runs/2026-11-24-x.json", ["{}"], new=True)))
        self.assertNotIn("C-instructions", ids(r))

    def test_a_post_with_a_fake_user_count_triggers_the_claims_check(self):
        r = rr.review(rr.parse_unified_diff(diff("docs/posts/x.md", ["Trusted by 10,000 businesses"])))
        self.assertIn("L-claims", ids(r))

    def test_innerhtml_in_code_triggers_injection_but_not_in_markdown(self):
        r = rr.review(rr.parse_unified_diff(diff("ventures/x/app.mjs", ["el.innerHTML = q"])))
        self.assertIn("C-injection", ids(r))
        r = rr.review(rr.parse_unified_diff(diff("docs/x.md", ["el.innerHTML = q"])))
        self.assertNotIn("C-injection", ids(r))

    # Lines run records reported as false positives, 2026-11-24 to 2026-12-01
    # (doc_friction naming risk_review.py), and the real uses that must still fire.
    QUIET = [
        ("platform/ci/main_health.py", '"""Run every check on main from a cloud session."""', "C-auth-payments"),
        ("platform/ci/roadmap_claim.py", 'print("claimed by this session")', "C-auth-payments"),
        ("platform/ci/test_x.py", "# a sparse checkout of the tree", "C-auth-payments"),
        ("platform/ci/test_x.py", 'g("git checkout -qb work")', "C-auth-payments"),
        ("ventures/x/pages.mjs", '"@context": "https://schema.org",', "C-outbound"),
        ("ventures/x/test_ids.py", 'NS = "http://standards.buildingsmart.org/IDS"', "C-outbound"),
        ("ventures/x/msp.test.mjs", 'xmlns="http://schemas.microsoft.com/project"', "C-outbound"),
        ("prompts/runs/2026-12-01-x.json", '"outbound": 3,', "L-email"),
        ("ventures/x/roof.mjs", '<a href="/drip-edge/">drip edge</a>', "L-email"),
        # 2026-12-02: page prose, tests, French "ses" and the verb "resend".
        ("ventures/x/story.html", "<p>No accounts, cookies or analytics vendor.</p>", "L-privacy"),
        ("ventures/x/guide.html", "<p>Send the lien notice to the owner's address by email.</p>", "L-privacy"),
        ("ventures/x/test/worker/a.test.ts", "const row = { email: 'a@example.invalid' };", "L-privacy"),
        ("platform/ci/test_x.py", 'ADDRESS = "1 Main St"', "L-privacy"),
        ("ventures/x/fr.html", "<p>Le sous-traitant et ses employés</p>", "L-email"),
        ("ventures/x/app.js", "// resend the invoice when the client asks", "L-email"),
    ]
    LOUD = [
        ("ventures/x/auth.ts", "const session = await getSession(req);", "C-auth-payments"),
        ("ventures/x/auth.ts", "req.session.user = u;", "C-auth-payments"),
        ("ventures/x/auth.ts", 'cookies.set("session", token);', "C-auth-payments"),
        ("ventures/x/auth.ts", "const sessionId = crypto.randomUUID();", "C-auth-payments"),
        ("ventures/x/pay.ts", "await stripe.checkout.sessions.create(o);", "C-auth-payments"),
        ("ventures/x/api.mjs", 'fetch("https://api.example.net/x")', "C-outbound"),
        ("ventures/x/api.mjs", 'fetch("https://schema.org.evil.net/x")', "C-outbound"),
        ("ventures/x/api.mjs", 'fetch("https://schema.org@evil.net/x")', "C-outbound"),
        ("ventures/x/mail.mjs", "// queue outbound emails to the lead list", "L-email"),
        ("docs/posts/x.md", "Start a drip campaign for new trials.", "L-email"),
        ("ventures/x/src/customers.tsx", "<input value={c.address} />", "L-privacy"),
        ("ventures/x/signup.html", '<input name="e" type="email">', "L-privacy"),
        ("ventures/x/page.html", "<form action=/x method=post>", "L-privacy"),
        ("ventures/x/page.html", "localStorage.setItem('k', v)", "L-privacy"),
        ("ventures/x/page.html", '<script src="https://www.googletagmanager.com/gtag/js"></script>', "L-privacy"),
        ("ventures/x/mail.ts", "const client = new SESv2Client({});", "L-email"),
        ("ventures/x/mail.ts", "await resend.emails.send(msg);", "L-email"),
        ("ventures/x/mail.ts", "import { Resend } from 'resend';", "L-email"),
    ]

    def test_reported_false_positives_stay_quiet(self):
        for path, line, check in self.QUIET:
            r = rr.review(rr.parse_unified_diff(diff(path, [line])))
            self.assertNotIn(check, ids(r), line)

    def test_real_auth_outbound_and_outreach_lines_still_fire(self):
        for path, line, check in self.LOUD:
            r = rr.review(rr.parse_unified_diff(diff(path, [line])))
            self.assertIn(check, ids(r), line)

    def test_plain_product_change_needs_no_owner(self):
        r = rr.review(rr.parse_unified_diff(diff("ventures/x/engine.mjs", ["export const a = 1;"])))
        self.assertEqual(r["escalate"], [])


class EscalationTests(unittest.TestCase):
    def test_a_likely_secret_escalates(self):
        r = rr.review(rr.parse_unified_diff(diff("x.env.example", ["KEY=AKIA" + "ABCDEFGHIJKLMNOP"])))
        self.assertTrue(r["secrets"])
        self.assertTrue(any("likely secret" in e for e in r["escalate"]))

    def test_sensitive_core_is_reported_but_needs_no_owner(self):
        # Owner, 2026-11-24: owner review only where "really human dependent".
        for path in [".github/workflows/priv-x.yml", ".claude/settings.json", "prompts/promptctl.py",
                     "platform/ci/control_plane_guard.py"]:
            r = rr.review(rr.parse_unified_diff(diff(path, ["x = 1"])))
            self.assertEqual(r["escalate"], [], path)
            self.assertIn(path, r["sensitive"], path)
        r = rr.review(rr.parse_unified_diff(diff(".github/workflows/x-ci.yml", ["on: push"])))
        self.assertEqual(r["sensitive"], [])
        r = rr.review(rr.parse_unified_diff(diff("prompts/goals.md", ["a new direction"])))
        self.assertEqual(r["escalate"], [])

    def test_sensitive_files_say_why_from_codeowners(self):
        text = ("# Section lead. More words.\n/a/ @o\n# Only b. Detail.\n/b/ @o\n/c/ @o\n"
                "/d/\n\n/e/ @o\n")
        reasons = rr.owner_core_reasons(text)
        self.assertEqual(rr.owner_core_reason("a/x", reasons), ("/a/", "Section lead."))
        self.assertEqual(rr.owner_core_reason("b/x", reasons), ("/b/", "Only b."))
        # Another rule between: the section's lead comment, not b's.
        self.assertEqual(rr.owner_core_reason("c/x", reasons), ("/c/", "Section lead."))
        self.assertIsNone(rr.owner_core_reason("d/x", reasons))
        self.assertEqual(rr.owner_core_reason("e/x", reasons), ("/e/", ""))
        # The real file gives every owned venture a reason.
        r = rr.review(rr.parse_unified_diff(diff("ventures/payapps/src/a.test.ts", ["x"])))
        out = rr.render(r)
        self.assertIn(": Code that priv- workflows run in a job holding a secret, a write token or a required check (`/ventures/payapps/`).", out)
        self.assertIn("Tests only.", out)
        r = rr.review(rr.parse_unified_diff(diff("ventures/payapps/src/a.ts", ["x"])))
        self.assertNotIn("Tests only.", rr.render(r))

    def test_the_gate_may_grow_but_not_shrink(self):
        co_base = "/a/ @o\n/b/ @o\n"
        grow = rr.parse_unified_diff(diff(".github/CODEOWNERS", ["/c/ @o"]))
        r = rr.review(grow, lambda p: co_base, head_text=lambda p: co_base + "/c/ @o\n")
        self.assertEqual(r["escalate"], [])
        r = rr.review(grow, lambda p: co_base, head_text=lambda p: "/a/ @o\n")
        self.assertTrue(any("no longer owned: /b/" in e for e in r["escalate"]))

    def test_dropping_a_required_check_or_rule_is_blocked(self):
        import json
        def rs(checks, types=("deletion", "required_status_checks")):
            rules = [{"type": t} for t in types if t != "required_status_checks"]
            rules.append({"type": "required_status_checks", "parameters": {
                "required_status_checks": [{"context": c} for c in checks]}})
            return json.dumps({"enforcement": "active", "rules": rules})
        d = rr.parse_unified_diff(diff(".github/rulesets/main.json", ["x"]))
        ok = rr.review(d, lambda p: rs(["a"]), head_text=lambda p: rs(["a", "risk-review"]))
        self.assertEqual(ok["escalate"], [])
        bad = rr.review(d, lambda p: rs(["a", "b"]), head_text=lambda p: rs(["a"]))
        self.assertTrue(any("required checks removed: b" in e for e in bad["escalate"]))
        bad = rr.review(d, lambda p: rs(["a"]), head_text=lambda p: rs(["a"], types=("required_status_checks",)))
        self.assertTrue(any("rules removed: deletion" in e for e in bad["escalate"]))

    def test_dropping_a_secret_pattern_from_the_reviewer_is_blocked(self):
        base = Path(rr.__file__).read_text()
        lines = base.splitlines(keepends=True)
        head = "".join(l for l in lines if '("Slack token"' not in l)
        self.assertNotEqual(base, head)
        d = rr.parse_unified_diff(diff("platform/security/risk_review.py", ["x"]))
        r = rr.review(d, lambda p: base, head_text=lambda p: head)
        self.assertTrue(any("SECRET_PATTERNS" in e for e in r["escalate"]))
        r = rr.review(d, lambda p: base, head_text=lambda p: base + "\n# comment\n")
        self.assertEqual(r["escalate"], [])

    def test_the_workflow_must_keep_running_mains_reviewer(self):
        base = "\n".join(rr.WORKFLOW_ANCHORS)
        d = rr.parse_unified_diff(diff(".github/workflows/priv-risk-review.yml", ["x"]))
        r = rr.review(d, lambda p: base, head_text=lambda p: base.replace("pull_request_target:", "pull_request:"))
        self.assertTrue(any("pull_request_target" in e for e in r["escalate"]))

    def test_deleting_a_gate_file_is_blocked(self):
        d = rr.parse_unified_diff(diff(".github/CODEOWNERS", removed_at=[1]))
        r = rr.review(d, lambda p: "/a/ @o\n", head_text=lambda p: None)
        self.assertTrue(any("file deleted" in e for e in r["escalate"]))


class GateTests(unittest.TestCase):
    """No approval path: blocked means fix it."""

    def verdict(self, files_diff, base=lambda p: None, head=lambda p: None):
        return rr.gate_exit(rr.review(rr.parse_unified_diff(files_diff), base, head_text=head))[0]

    def test_a_clean_pr_passes_even_with_triggered_checks_and_sensitive_files(self):
        self.assertEqual(self.verdict(diff("CLAUDE.md", ["new rule"])), 0)
        self.assertEqual(self.verdict(diff(".github/workflows/priv-x.yml", ["on: push"])), 0)

    def test_a_secret_fails(self):
        self.assertEqual(self.verdict(diff("x.txt", ["KEY=AKIA" + "ABCDEFGHIJKLMNOP"])), 1)

    def test_a_guardrail_cut_fails(self):
        base = "## Guardrails\nnever fabricate\n## After\n"
        self.assertEqual(self.verdict(diff("prompts/goals.md", removed_at=[2]), base=lambda p: base), 1)


    def test_ruleset_readme_is_prose_not_a_ruleset(self):
        # Only *.json under .github/rulesets/ is parsed as a ruleset; editing the
        # README there used to block as "cannot be parsed".
        self.assertEqual(rr.gate_weakenings(".github/rulesets/README.md", "# Rulesets\n", "# Rulesets\nmore\n"), [])

    def test_ruleset_json_losing_a_required_check_still_fails(self):
        base = '{"enforcement": "active", "rules": [{"type": "required_status_checks", "parameters": {"required_status_checks": [{"context": "risk-review"}]}}]}'
        head = '{"enforcement": "active", "rules": [{"type": "required_status_checks", "parameters": {"required_status_checks": []}}]}'
        self.assertTrue(rr.gate_weakenings(".github/rulesets/main.json", base, head))

class OwnerCoreTests(unittest.TestCase):
    """The owner-only core is read from .github/CODEOWNERS, not kept here."""

    def core(self, path):
        return rr.in_owner_core(path, rr.owner_core_rules())

    def test_privileged_workflows_and_session_start_code_are_core(self):
        for path in [".github/CODEOWNERS", ".github/workflows/priv-portfolio-pages.yml", ".claude/settings.json",
                     ".mcp.json", "prompts/promptctl.py", "platform/security/risk_review.py"]:
            self.assertTrue(self.core(path), path)

    def test_instructions_and_unprivileged_workflows_are_not_core(self):
        for path in ["CLAUDE.md", "AGENTS.md", "prompt.md", "prompts/goals.md", ".github/prompts/land-your-work.md",
                     ".github/workflows/ventures-tests.yml", "docs/posts/x.md"]:
            self.assertFalse(self.core(path), path)


class RenderTests(unittest.TestCase):
    def test_render_says_nothing_blocked(self):
        out = rr.render(rr.review(rr.parse_unified_diff(diff("CLAUDE.md", ["x"]))))
        self.assertIn("Blocked:** nothing", out)
        self.assertIn("- [ ] **Agent instructions changed**", out)

    def test_a_keyword_hit_names_the_word_it_matched(self):
        # A run reading "Auth, session or payment code changed" on a test of a
        # measurement script should see at once that the word was "session".
        res = rr.review(rr.parse_unified_diff(diff("prompts/x.py", ['rec = {"session": "s"}'])))
        auth = [c for c in res["checks"] if c["id"] == "C-auth-payments"][0]
        self.assertEqual(auth["terms"], {"prompts/x.py": ["session"]})
        self.assertIn('`prompts/x.py` on "session"', rr.render(res))

    def test_a_path_triggered_check_names_no_word(self):
        out = rr.render(rr.review(rr.parse_unified_diff(diff("CLAUDE.md", ["x"]))))
        self.assertIn("(`CLAUDE.md`)", out)


class StaleBaseTests(unittest.TestCase):
    """A branch that merged a newer main than the local base ref."""

    def setUp(self):
        import os, subprocess, tempfile
        self.tmp = tempfile.TemporaryDirectory()
        self.cwd = os.getcwd()
        os.chdir(self.tmp.name)
        env = {"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.invalid",
               "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.invalid"}
        os.environ.update(env)

        def g(*a):
            subprocess.run(["git", *a], check=True, capture_output=True)
        self.g = g
        g("init", "-q", "-b", "main")
        for name in ("a", "b"):
            Path(name).write_text(name)
            g("add", name)
            g("commit", "-qm", name)
        g("branch", "stale", "HEAD~1")      # the session's old view of main
        g("checkout", "-qb", "work", "HEAD~1")
        Path("mine").write_text("x")
        g("add", "mine")
        g("commit", "-qm", "mine")

    def tearDown(self):
        import os
        os.chdir(self.cwd)
        self.tmp.cleanup()

    def mb(self, base):
        return rr.git("merge-base", base, "HEAD").strip()

    def test_no_warning_before_merging_main(self):
        self.assertIsNone(rr.stale_base_warning("stale", "HEAD", self.mb("stale"), 1))

    def test_warns_after_merging_a_newer_main(self):
        self.g("merge", "-q", "--no-edit", "main")
        w = rr.stale_base_warning("stale", "HEAD", self.mb("stale"), 2)
        self.assertIn("does not contain", w)
        self.assertIsNone(rr.stale_base_warning("main", "HEAD", self.mb("main"), 1))

    def test_no_warning_when_relanding_another_branch(self):
        # A re-land merges an old PR head that main lacks: its diff is this PR's.
        self.g("checkout", "-qb", "old-pr", "stale")
        Path("old").write_text("o")
        self.g("add", "old")
        self.g("commit", "-qm", "old")
        self.g("checkout", "-qB", "reland", "main")
        self.g("merge", "-q", "--no-edit", "old-pr")
        self.assertIsNone(rr.stale_base_warning("main", "HEAD", self.mb("main"), 2))


class NonUtf8DiffTests(unittest.TestCase):
    """P089: a diff with Latin-1 or binary bytes still gets a review."""

    def setUp(self):
        import os, subprocess, tempfile
        self.tmp = tempfile.TemporaryDirectory()
        self.cwd = os.getcwd()
        os.chdir(self.tmp.name)
        os.environ.update({"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.invalid",
                           "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.invalid"})

        def g(*a):
            subprocess.run(["git", *a], check=True, capture_output=True)
        g("init", "-q", "-b", "main")
        Path("a").write_text("a")
        g("add", "a")
        g("commit", "-qm", "a")
        g("checkout", "-qb", "work")
        Path("latin1.txt").write_bytes("caf\xe9 se\xf1or\nKEY=AKIA".encode("latin-1") + b"ABCDEFGHIJKLMNOP\n")
        Path("blob.bin").write_bytes(bytes(range(256)))
        g("add", ".")
        g("commit", "-qm", "fixtures")

    def tearDown(self):
        import os
        os.chdir(self.cwd)
        self.tmp.cleanup()

    def test_review_runs_and_still_finds_the_secret(self):
        import contextlib, io
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = rr.main(["--base", "main", "--no-fetch", "--strict"])
        self.assertEqual(code, 1)  # --strict: the secret in the Latin-1 file was seen
        self.assertTrue(out.getvalue().strip())


class ShallowCloneTests(unittest.TestCase):
    """origin/main and HEAD share no commit in a shallow clone until deepened."""

    def setUp(self):
        import os, subprocess, tempfile
        self.tmp = tempfile.TemporaryDirectory()
        self.cwd = os.getcwd()
        os.environ.update({"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.invalid",
                           "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.invalid"})

        def g(*a, cwd=None):
            subprocess.run(["git", *a], check=True, capture_output=True, cwd=cwd)
        up = Path(self.tmp.name) / "up"
        up.mkdir()
        g("init", "-q", "-b", "main", cwd=up)
        for i in range(3):
            (up / f"f{i}").write_text(str(i))
            g("add", ".", cwd=up)
            g("commit", "-qm", f"c{i}", cwd=up)
        g("clone", "-q", "--depth=1", up.as_uri(), "clone", cwd=self.tmp.name)
        for i in range(3, 6):  # main moves on after the clone
            (up / f"f{i}").write_text(str(i))
            g("add", ".", cwd=up)
            g("commit", "-qm", f"c{i}", cwd=up)
        os.chdir(Path(self.tmp.name) / "clone")
        g("fetch", "-q", "--depth=1", "origin", "main")
        g("checkout", "-qb", "work")
        Path("mine").write_text("x")
        g("add", "mine")
        g("commit", "-qm", "mine")

    def tearDown(self):
        import os
        os.chdir(self.cwd)
        self.tmp.cleanup()

    def test_no_fetch_finds_nothing(self):
        self.assertIsNone(rr.find_merge_base("origin/main", "HEAD", fetch=False))

    def test_deepens_until_histories_meet(self):
        import contextlib, io
        with contextlib.redirect_stderr(io.StringIO()) as err:
            mb = rr.find_merge_base("origin/main", "HEAD")
        self.assertEqual(mb, rr.git("rev-parse", "HEAD~1").strip())
        self.assertIn("--deepen=40", err.getvalue())

    def test_local_base_is_not_fetched(self):
        self.assertIsNone(rr.find_merge_base("nosuchremote/main", "HEAD"))

    def test_uncommitted_note(self):
        self.assertIsNone(rr.uncommitted_note("HEAD"))
        Path("new").write_text("y")
        self.assertIn("1 uncommitted", rr.uncommitted_note("HEAD"))
        self.assertIsNone(rr.uncommitted_note("abc123"))


if __name__ == "__main__":
    unittest.main()
