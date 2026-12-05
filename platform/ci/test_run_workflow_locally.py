#!/usr/bin/env python3
"""Unit tests for the local workflow runner."""
from __future__ import annotations

import argparse
import io
import json
import contextlib
import os
import shutil
import subprocess
import sys
import tempfile
import textwrap
import time
import unittest
from unittest import mock
from unittest import mock

import run_workflow_locally as runner
import yaml


def fixed_fingerprint():
    """Stub the before/after checkout reading for a test about something else.

    A real one hashes every tracked path of this checkout (0.2-0.5 s each, two
    per sweep): 3 s of the suite went on four tests that never look at it.
    The drift check has its own tests (CheckoutStability, and the stubs at
    the sweep tests that feed it sequences)."""
    return mock.patch.object(runner, "checkout_fingerprint",
                             lambda **_: runner.Fingerprint("a" * 40, "d1"))


def workflow(body: str) -> dict:
    return yaml.safe_load(textwrap.dedent(body))


class Collect(unittest.TestCase):
    def collect(self, body):
        return runner.collect(workflow(body))

    def test_run_steps_are_collected_in_file_order(self):
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: first
                    run: echo 1
                  - name: second
                    run: echo 2
        """)
        self.assertEqual([s.name for s in steps], ["first", "second"])

    def test_independent_jobs_run_cheapest_declared_first(self):
        # portfolio-pages' shape: a 30-minute test suite in file order ahead
        # of a 20-minute build whose first step is a seconds-long gate.
        steps, _ = self.collect("""
            jobs:
              gate:
                timeout-minutes: 2
                steps: [{name: g, run: "true"}]
              test:
                timeout-minutes: 30
                steps: [{name: suite, run: "true"}]
              build:
                needs: gate
                timeout-minutes: 20
                steps: [{name: frontmatter, run: "true"}]
        """)
        self.assertEqual([s.name for s in steps], ["g", "frontmatter", "suite"])

    def test_needs_wins_over_a_lower_timeout(self):
        steps, _ = self.collect("""
            jobs:
              slow:
                timeout-minutes: 50
                steps: [{name: first, run: "true"}]
              quick:
                needs: [slow]
                timeout-minutes: 1
                steps: [{name: second, run: "true"}]
              plain:
                steps: [{name: undeclared, run: "true"}]
        """)
        self.assertEqual([s.name for s in steps], ["first", "second", "undeclared"])

    def test_a_needs_cycle_keeps_file_order(self):
        order = runner.job_order({"a": {"needs": "b", "timeout-minutes": 9},
                                  "b": {"needs": "a", "timeout-minutes": 1}})
        self.assertEqual(order, ["a", "b"])

    def test_steps_and_jobs_ci_skips_on_a_pull_request_are_not_run(self):
        steps, skipped = self.collect("""
            jobs:
              a:
                steps:
                  - {name: always, run: "true"}
                  - {name: main-only, if: "github.event_name != 'pull_request'", run: "sleep 600"}
                  - {name: chained, if: "${{ !cancelled() && github.event_name == 'schedule' }}", run: "true"}
                  - {name: either, if: "github.event_name == 'schedule' || inputs.x", run: "true"}
                  - {name: pr-only, if: "github.event_name == 'pull_request'", run: "true"}
                  - {name: not-push, if: "github.event_name != 'push'", run: "true"}
              deploy:
                if: github.event_name == 'push'
                steps: [{name: ship, run: "true"}]
        """)
        self.assertEqual([s.name for s in steps],
                         ["always", "either", "pr-only", "not-push"])
        self.assertEqual(len(skipped), 3)
        self.assertTrue(all("pull request" in note for note in skipped))

    def test_an_or_inside_parentheses_does_not_hide_a_false_event_term(self):
        """portfolio-pages' deploy job ran locally and reached IndexNow's
        --submit because its if: holds a parenthesised `||`."""
        f = runner.false_on_pull_request
        self.assertTrue(f("${{ !cancelled() && (a != 'true' || b == 'success') "
                          "&& github.event_name != 'pull_request' }}"))
        self.assertTrue(f("x == 'a || b' && github.event_name == 'push'"))
        self.assertFalse(f("(github.event_name == 'push') || inputs.x"))
        self.assertFalse(f("github.event_name == 'push' || inputs.x"))
        self.assertFalse(f("(a && github.event_name == 'push'"))
        self.assertFalse(f("a && (b || c) && github.event_name == 'pull_request'"))

    def test_this_repositorys_deploy_jobs_are_skipped_locally(self):
        path = os.path.join(runner.REPO, ".github/workflows/priv-portfolio-pages.yml")
        steps, skipped = runner.collect(runner.load_workflow(path))
        self.assertFalse([s.label for s in steps if s.job in ("deploy", "deploy-cloudflare")])
        self.assertIn("deploy: job's if: is false on a pull request", skipped)

    def test_this_repositorys_pages_build_reaches_frontmatter_before_suite(self):
        path = os.path.join(runner.REPO, ".github/workflows/priv-portfolio-pages.yml")
        steps, _ = runner.collect(runner.load_workflow(path))
        names = [s.name for s in steps]
        self.assertLess(names.index("Check blog post front matter before the long build"),
                        names.index("Test the site builder"))

    def test_uses_steps_are_reported_not_silently_dropped(self):
        steps, skipped = self.collect("""
            jobs:
              a:
                steps:
                  - uses: actions/checkout@v4
                  - name: real
                    run: echo 1
        """)
        self.assertEqual(len(steps), 1)
        self.assertEqual(len(skipped), 1)
        self.assertIn("actions/checkout@v4", skipped[0])

    def test_a_failure_after_download_artifact_is_no_verdict(self):
        # priv-codeql.yml's gate reads SARIF another job's CodeQL action
        # uploaded; locally there is none, which is not a repository defect.
        steps, skipped = self.collect("""
            jobs:
              gate:
                steps:
                  - uses: actions/checkout@v4
                  - uses: actions/download-artifact@v4
                    with:
                      name: sarif
                      path: sarif-results
                  - name: gate
                    run: test -d sarif-results
        """)
        self.assertEqual([s.status for s in steps], ["skipped", "pending"])
        self.assertIn("sarif", steps[0].reason)
        self.assertEqual(len(skipped), 1)  # checkout only
        with contextlib.redirect_stdout(io.StringIO()):
            runner.run_steps(steps, 60)
            code = runner.report("wf.yml", steps, skipped, False)
        self.assertEqual(steps[1].status, "unrun")
        self.assertEqual(steps[1].missing_kind, "after-skip")
        self.assertEqual(code, runner.AFTER_SKIP)

    def test_this_repositorys_codeql_gate_follows_its_artifact_download(self):
        path = os.path.join(runner.REPO, ".github/workflows/priv-codeql.yml")
        steps, _ = runner.collect(runner.load_workflow(path))
        gate = [s.name for s in steps if s.job == "gate"]
        self.assertLess(gate.index("actions/download-artifact@d3f86a106a0bac45b974a628896c90dbdf5c8093"),
                        gate.index("Gate new findings on this PR's lines"))

    def test_working_directory_is_carried_from_the_step(self):
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: scoped
                    working-directory: portfolio/ledger
                    run: echo 1
        """)
        self.assertEqual(steps[0].workdir, "portfolio/ledger")

    def test_job_level_default_working_directory_applies(self):
        steps, _ = self.collect("""
            jobs:
              a:
                defaults:
                  run:
                    working-directory: gitops
                steps:
                  - name: inherits
                    run: echo 1
        """)
        self.assertEqual(steps[0].workdir, "gitops")

    def test_workflow_level_default_working_directory_applies(self):
        """Missing this ran every step one or more directories too high.
        `agent-permission-harness-ci.yml` sets it at the top level, and there
        `python3 harness.py` fails outright while `unittest discover` quietly
        collects a different set of tests and reports them green."""
        steps, _ = self.collect("""
            defaults:
              run:
                working-directory: portfolio/pipeline/probes
            jobs:
              a:
                steps:
                  - name: inherits
                    run: echo 1
        """)
        self.assertEqual(steps[0].workdir, "portfolio/pipeline/probes")

    def test_job_defaults_override_workflow_defaults(self):
        steps, _ = self.collect("""
            defaults:
              run:
                working-directory: top
            jobs:
              a:
                defaults:
                  run:
                    working-directory: job
                steps:
                  - name: s
                    run: echo 1
        """)
        self.assertEqual(steps[0].workdir, "job")

    def test_a_step_overrides_both(self):
        steps, _ = self.collect("""
            defaults:
              run:
                working-directory: top
            jobs:
              a:
                defaults:
                  run:
                    working-directory: job
                steps:
                  - name: s
                    working-directory: step
                    run: echo 1
        """)
        self.assertEqual(steps[0].workdir, "step")

    def test_expression_steps_are_skipped_rather_than_run_literally(self):
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: templated
                    run: echo ${{ inputs.target }}
        """)
        self.assertEqual(steps[0].status, "skipped")
        self.assertIn("expression", steps[0].reason)

    def test_a_step_that_narrows_the_checkout_is_skipped_and_later_steps_still_run(self):
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: narrow
                    run: git sparse-checkout set --no-cone /platform/ci/
                  - name: check
                    run: echo checked
        """)
        self.assertEqual([s.status for s in steps], ["skipped", "pending"])
        self.assertTrue(steps[0].narrows)
        self.assertIn("full tree", steps[0].reason)

    def test_a_step_whose_env_needs_an_expression_is_skipped(self):
        """`priv-portfolio-pages.yml`'s post-deploy check: the command is plain
        bash, but PAGE_URL comes from the deploy action's output, so locally
        it runs with the variable unset and dies on `set -u`. Reporting that
        as a failure would be reporting the absence of a deploy as a bug."""
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: post-deploy
                    env:
                      PAGE_URL: ${{ steps.deployment.outputs.page_url }}
                    run: curl -fsS "$PAGE_URL"
        """)
        self.assertEqual(steps[0].status, "skipped")

    def test_a_plain_env_block_does_not_skip_the_step(self):
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: ordinary
                    env:
                      LEVEL: quiet
                    run: echo 1
        """)
        self.assertEqual(steps[0].status, "pending")

    def test_an_unset_repository_variable_resolves_to_empty_rather_than_skipping(self):
        """`priv-portfolio-pages.yml`'s "Build the site": the command is plain, and
        `PAGES_BASE_URL: ${{ vars.PAGES_BASE_URL }}` is an optional override
        that `build.mjs` reads as `process.env.X || DEFAULT_BASE_URL`. Skipping
        it did not just lose one step -- "Check the built artifact" then ran
        against a `dist` nothing had created and was reported FAIL, so the
        deploy-critical workflow read red while it was green."""
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: build
                    env:
                      PAGES_BASE_URL: ${{ vars.PAGES_BASE_URL }}
                    run: node build.mjs --out=dist
        """)
        self.assertEqual(steps[0].status, "pending")
        self.assertEqual(steps[0].env, {"PAGES_BASE_URL": ""})
        self.assertEqual(steps[0].unset_vars, ["PAGES_BASE_URL"])

    def test_a_secret_in_env_still_skips(self):
        """Blanking a secret would run the step without the credential it
        exists to use, which is a confusing failure, not a verification."""
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: publish
                    env:
                      TOKEN: ${{ secrets.NPM_TOKEN }}
                    run: echo hi
        """)
        self.assertEqual(steps[0].status, "skipped")

    def test_workflow_and_job_env_reach_the_step(self):
        """einvoice-preflight-ci.yml sets `PYTHONPATH: src` on the job; until
        2026-11-12 plain env values were dropped at every level, so its 22
        Python tests failed locally on an import that is green in CI."""
        steps, _ = self.collect("""
            env:
              TOP: a
              SHARED: top
            jobs:
              a:
                env:
                  PYTHONPATH: src
                  SHARED: job
                  TOKEN: ${{ secrets.NPM_TOKEN }}
                steps:
                  - name: t
                    env:
                      SHARED: step
                    run: echo 1
        """)
        self.assertEqual(steps[0].status, "pending")
        self.assertEqual(steps[0].env, {"TOP": "a", "SHARED": "step", "PYTHONPATH": "src"})

    def test_a_vars_expression_in_the_command_still_skips(self):
        """Only `env:` is resolved. A `vars.` reference inline in the command
        would have to be substituted into shell text, which is the literal-text
        hazard the skip exists for."""
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: inline
                    run: echo ${{ vars.CI_RUNNER }}
        """)
        self.assertEqual(steps[0].status, "skipped")

    def test_a_partially_templated_env_value_keeps_its_literal_half(self):
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: mixed
                    env:
                      BASE: https://${{ vars.HOST }}/tools
                    run: echo 1
        """)
        self.assertEqual(steps[0].status, "pending")
        self.assertEqual(steps[0].env, {"BASE": "https:///tools"})

    def test_multiline_run_blocks_are_collected(self):
        """The ad-hoc runs that missed a red `main` skipped these."""
        steps, _ = self.collect("""
            jobs:
              a:
                steps:
                  - name: block
                    run: |
                      echo one
                      echo two
        """)
        self.assertEqual(len(steps), 1)
        self.assertIn("echo two", steps[0].run)


class Screen(unittest.TestCase):
    def screened(self, command):
        return runner.screen(runner.Step("j", "n", command, "."))

    def test_a_read_only_command_passes(self):
        self.assertIsNone(self.screened("python3 -m pytest tests -q"))

    def test_git_push_is_refused(self):
        self.assertEqual(self.screened("git push origin main"), "git push")

    def test_branch_deletion_is_refused(self):
        self.assertIsNotNone(self.screened("git push origin --delete stale"))

    def test_sparse_checkout_of_the_local_clone_is_skipped_not_run(self):
        step = runner.Step("j", "n", 'git sparse-checkout set --no-cone "${patterns[@]}"', ".")
        self.assertIsNone(runner.screen(step))  # the job is not held
        runner.execute(step, 5)
        self.assertEqual(step.status, "skipped")
        self.assertIn("sparse-checkout", step.reason)
        self.assertIsNone(runner.checkout_only(runner.Step("j", "n", "git sparse-checkout list", ".")))

    def test_infra_apply_is_refused(self):
        self.assertEqual(self.screened("tofu apply -auto-approve"), "infra apply")

    def test_a_github_api_write_is_refused(self):
        self.assertIsNotNone(self.screened("gh api repos/x/y -X DELETE"))

    def test_narrowing_the_checkout_is_caught_and_listing_is_not(self):
        # Skipped at parse time (NARROWS_CHECKOUT), not refused: the job's other steps still run.
        self.assertIsNone(self.screened("git sparse-checkout set --no-cone a b"))
        self.assertTrue(runner.NARROWS_CHECKOUT.search('git sparse-checkout set --no-cone "${p[@]}"'))
        self.assertTrue(runner.NARROWS_CHECKOUT.search("git sparse-checkout add ventures/x"))
        self.assertIsNone(runner.NARROWS_CHECKOUT.search("git sparse-checkout list"))

    def test_a_github_api_read_is_allowed(self):
        self.assertIsNone(self.screened("gh api repos/x/y/commits"))

    def test_a_refused_step_does_not_execute(self):
        step = runner.Step("j", "n", "git push origin main", ".")
        runner.execute(step, timeout=5)
        self.assertEqual(step.status, "refused")
        self.assertEqual(step.seconds, 0.0)


# A budget that must cut a `sleep 5` step: half a second, not one, since four
# tests wait it out (the bug pinned by the short-budget test below needs 1 s).
CUT = 0.5


class WorkflowBudget(unittest.TestCase):
    def test_budget_reports_timeout_instead_of_hanging(self):
        steps = [runner.Step("j", "slow", "sleep 5", "."),
                 runner.Step("j", "after", "true", ".")]
        with contextlib.redirect_stdout(io.StringIO()):
            runner.run_steps(steps, 900, budget=CUT)
        # UNRUN, not FAILED: a budget cut is no verdict on the check.
        self.assertEqual([s.status for s in steps], ["unrun", "unrun"])
        self.assertEqual({s.missing_kind for s in steps}, {"budget"})
        self.assertTrue(all(s.reason.startswith("TIMEOUT") for s in steps))
        self.assertLess(steps[0].seconds, 4)

    def test_a_timed_out_step_keeps_what_it_printed(self):
        # Dropped, a timed-out build showed no output: slow and broken looked
        # the same (doc friction, 2026-11-16).
        step = runner.Step("j", "slow", "echo 'not ok 3 - faq is visible'; "
                           "echo 'error: boom' >&2; sleep 5", ".")
        runner.execute(step, timeout=CUT)
        self.assertEqual(step.status, "failed")
        self.assertTrue(step.reason.startswith("timed out after"))
        self.assertIn("not ok 3 - faq is visible", step.tail)
        self.assertIn("error: boom", step.tail)
        self.assertLess(step.seconds, 4)

    def test_a_budget_cut_step_prints_its_last_output(self):
        steps = [runner.Step("j", "slow", "echo building page 4021; sleep 5", ".")]
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            runner.run_steps(steps, 900, budget=CUT)
            runner.report("wf.yml", steps, [], False)
        self.assertEqual(steps[0].status, "unrun")
        self.assertIn("last output before the cut:", out.getvalue())
        self.assertIn("building page 4021", out.getvalue())

    def test_a_short_budget_still_runs_its_first_step(self):
        # The time left was int()-truncated, so 0.99 s read as 0 and a 1 s
        # budget marked every step UNRUN before any ran.
        steps = [runner.Step("j", "quick", "true", ".")]
        with contextlib.redirect_stdout(io.StringIO()):
            runner.run_steps(steps, 900, budget=1)
        self.assertEqual(steps[0].status, "ok")

    def test_a_budget_cut_workflow_is_not_green_and_not_failed(self):
        steps = [runner.Step("j", "ok", "true", "."),
                 runner.Step("j", "slow", "sleep 5", ".")]
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            runner.run_steps(steps, 900, budget=CUT)
            code = runner.report("wf.yml", steps, [], False)
        self.assertEqual(code, runner.BUDGET_SPENT)
        self.assertNotIn("FAILED", out.getvalue())
        self.assertIn("run_workflow_locally.py wf.yml", out.getvalue())

    def test_a_failure_after_a_skipped_step_is_no_verdict(self):
        build = runner.Step("j", "build", "true", ".")
        build.status = "skipped"
        build.reason = "contains a ${{ }} expression this cannot evaluate"
        steps = [build, runner.Step("j", "check", "echo no _site; false", "."),
                 runner.Step("other", "real", "false", ".")]
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            runner.run_steps(steps, 900)
            code = runner.report("wf.yml", steps, [], False)
        # Same job as the skip: UNRUN with its output kept; another job's
        # failure stays a real FAILED and decides the exit.
        self.assertEqual([s.status for s in steps], ["skipped", "unrun", "failed"])
        self.assertEqual(steps[1].missing_kind, "after-skip")
        self.assertIn("no _site", out.getvalue())
        self.assertEqual(code, 1)
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(runner.report("wf.yml", steps[:2], [], False),
                             runner.AFTER_SKIP)

    def test_standalone_checks_run_before_a_budget_spending_step(self):
        # portfolio-pages: job `test` (300 s suite) came first in file order
        # and starved job `build`'s 1 s front-matter check (2026-11-12).
        steps = [runner.Step("test", "slow", "sleep 5", "."),
                 runner.Step("build", "fm", "python3 platform/ci/check_post_frontmatter.py", "."),
                 runner.Step("build", "after", "true", ".")]
        order = []
        with mock.patch.object(runner, "execute",
                               side_effect=lambda s, t: (order.append(s.name), setattr(s, "status", "ok"))), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            runner.run_steps(steps, 900, budget=60)
        self.assertEqual(order, ["fm", "slow", "after"])
        self.assertIn("1 standalone check(s) first", out.getvalue())

    def test_only_argument_free_ci_checks_count_as_standalone(self):
        S = runner.Step
        self.assertTrue(runner.standalone(S("j", "n", "python3 platform/ci/check_x.py", ".")))
        self.assertTrue(runner.standalone(S("j", "n", "python3 check_x.py", "platform/ci")))
        for step in (S("j", "n", "python3 platform/ci/check_x.py --base main", "."),
                     S("j", "n", "python3 check_x.py", "."),
                     S("j", "n", "python3 platform/ci/check_built_site.py", "."),
                     S("j", "n", "python3 -m unittest test_check_x", "platform/ci")):
            self.assertFalse(runner.standalone(step), step.run)

    def test_no_budget_keeps_file_order(self):
        steps = [runner.Step("a", "first", "true", "."),
                 runner.Step("b", "fm", "python3 platform/ci/check_x.py", ".")]
        order = []
        with mock.patch.object(runner, "execute",
                               side_effect=lambda s, t: (order.append(s.name), setattr(s, "status", "ok"))), \
                contextlib.redirect_stdout(io.StringIO()):
            runner.run_steps(steps, 900)
        self.assertEqual(order, ["first", "fm"])

    def test_no_budget_runs_normally(self):
        steps = [runner.Step("j", "ok", "true", ".")]
        with contextlib.redirect_stdout(io.StringIO()):
            runner.run_steps(steps, 900)
        self.assertEqual(steps[0].status, "ok")


class Execute(unittest.TestCase):
    def run_one(self, command, workdir="."):
        step = runner.Step("j", "n", command, workdir)
        runner.execute(step, timeout=60)
        return step

    def test_a_passing_command_is_ok(self):
        self.assertEqual(self.run_one("true").status, "ok")

    def test_a_failing_command_is_failed_with_its_exit_code(self):
        step = self.run_one("exit 3")
        self.assertEqual(step.status, "failed")
        self.assertIn("exit 3", step.reason)

    def test_output_is_captured_for_the_report(self):
        step = self.run_one("echo diagnostic; exit 1")
        self.assertIn("diagnostic", step.tail)

    def test_a_step_can_write_github_output_and_friends(self):
        """priv-portfolio-pages.yml's first step is `echo day=... >> "$GITHUB_OUTPUT"`;
        unset, that is an ambiguous redirect and a FAILED row on every run."""
        saved = {k: os.environ.pop(k) for k in ("GITHUB_OUTPUT", "GITHUB_ENV",
                 "GITHUB_STEP_SUMMARY", "RUNNER_TEMP") if k in os.environ}
        self.addCleanup(os.environ.update, saved)
        step = self.run_one('echo day=1 >> "$GITHUB_OUTPUT" && echo X=1 >> "$GITHUB_ENV" '
                            '&& echo ok >> "$GITHUB_STEP_SUMMARY" && test -d "$RUNNER_TEMP"')
        self.assertEqual(step.status, "ok", step.tail)

    def fake_home(self, gitconfig):
        """A HOME holding `gitconfig`, a fresh runner temp dir, and no
        inherited GIT_CONFIG_GLOBAL/XDG_CONFIG_HOME, all undone on cleanup."""
        home = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, home, True)
        with open(os.path.join(home, ".gitconfig"), "w") as f:
            f.write(gitconfig)
        env = mock.patch.dict(os.environ, {"HOME": home})
        env.start()
        self.addCleanup(env.stop)
        for key in ("GIT_CONFIG_GLOBAL", "XDG_CONFIG_HOME"):
            os.environ.pop(key, None)
        files = mock.patch.dict(runner._RUNNER_FILES, clear=True)
        files.start()
        self.addCleanup(files.stop)
        return home

    def test_a_global_git_config_write_does_not_reach_the_sessions_config(self):
        """portfolio-validate's supersede-check step runs `git config --global
        user.email ci@example.com`; run here it overwrote ~/.gitconfig and the
        session's next commit went out as CI, Unverified (run record
        2026-11-17, session_01XpHqye3mm8o2YXnvRwxsJV)."""
        original = "[user]\n\tname = Session\n\temail = session@example.org\n"
        home = self.fake_home(original)
        step = self.run_one('git config --global user.email "ci@example.com" '
                            '&& git config --global user.name CI '
                            '&& test "$(git config --global user.email)" = ci@example.com')
        self.assertEqual(step.status, "ok", step.tail)
        with open(os.path.join(home, ".gitconfig")) as f:
            self.assertEqual(f.read(), original)

    def test_a_step_still_reads_the_sessions_global_git_config(self):
        self.fake_home("[user]\n\temail = session@example.org\n")
        step = self.run_one('test "$(git config --global user.email)" = session@example.org')
        self.assertEqual(step.status, "ok", step.tail)

    def test_an_exported_git_config_global_is_copied_not_written(self):
        self.fake_home("")
        mine = os.path.join(tempfile.mkdtemp(), "mine")
        self.addCleanup(shutil.rmtree, os.path.dirname(mine), True)
        with open(mine, "w") as f:
            f.write("[user]\n\temail = mine@example.org\n")
        os.environ["GIT_CONFIG_GLOBAL"] = mine
        step = self.run_one('test "$(git config --global user.email)" = mine@example.org '
                            '&& git config --global user.email ci@example.com')
        self.assertEqual(step.status, "ok", step.tail)
        with open(mine) as f:
            self.assertIn("mine@example.org", f.read())

    def test_a_site_build_queues_behind_another_local_build(self):
        """A second session's build held platform/pages/dist.building and
        --for-changes reported 'Build the site' FAIL on exit 75 (doc friction
        2026-11-21); the step now waits (build-lock.mjs)."""
        with mock.patch.dict(os.environ):
            os.environ.pop("PAGES_BUILD_LOCK_WAIT", None)
            step = self.run_one(f'test "$PAGES_BUILD_LOCK_WAIT" = {runner.PAGES_BUILD_LOCK_WAIT_S}')
            self.assertEqual(step.status, "ok", step.tail)
            os.environ["PAGES_BUILD_LOCK_WAIT"] = "7"
            step = self.run_one('test "$PAGES_BUILD_LOCK_WAIT" = 7')
            self.assertEqual(step.status, "ok", step.tail)

    def test_a_resolved_variable_reaches_the_step_as_empty(self):
        step = runner.Step("j", "n", 'test -z "${BASE_URL-unset}"', ".")
        step.env = {"BASE_URL": ""}
        runner.execute(step, timeout=60)
        self.assertEqual(step.status, "ok", step.tail)

    def test_a_resolved_variable_beats_one_already_in_the_environment(self):
        """The point is to reproduce CI's unset state. A developer's stray
        export would otherwise verify a configuration CI does not have."""
        os.environ["PF_TEST_STRAY"] = "leaked"
        self.addCleanup(os.environ.pop, "PF_TEST_STRAY", None)
        step = runner.Step("j", "n", 'test -z "$PF_TEST_STRAY"', ".")
        step.env = {"PF_TEST_STRAY": ""}
        runner.execute(step, timeout=60)
        self.assertEqual(step.status, "ok", step.tail)

    def test_the_rest_of_the_environment_survives_a_resolved_variable(self):
        os.environ["PF_TEST_KEEP"] = "kept"
        self.addCleanup(os.environ.pop, "PF_TEST_KEEP", None)
        step = runner.Step("j", "n", 'test "$PF_TEST_KEEP" = kept', ".")
        step.env = {"OTHER": ""}
        runner.execute(step, timeout=60)
        self.assertEqual(step.status, "ok", step.tail)

    def test_a_missing_working_directory_fails_rather_than_runs_in_the_repo(self):
        step = self.run_one("true", workdir="no/such/dir")
        self.assertEqual(step.status, "failed")
        self.assertIn("does not exist", step.reason)

    def test_steps_run_under_bash_not_dash(self):
        """Actions runs Linux `run:` steps under bash and workflows here rely
        on it. Under /bin/sh `set -o pipefail` is a syntax error, and the tool
        would report a false failure on working code."""
        self.assertEqual(self.run_one("set -euo pipefail; true").status, "ok")

    def test_step_script_reaches_bash_as_argv_not_a_shell_string(self):
        """Code-scanning #1563: the script is passed as `bash -c <script>`,
        never through Python's `shell=True` path."""
        step = runner.Step("j", "n", "true", ".")
        with mock.patch.object(runner.subprocess, "run", wraps=subprocess.run) as run:
            runner.execute(step, timeout=60)
        args, kwargs = run.call_args
        self.assertEqual(args[0], [runner.SHELL, "-c", "true"])
        self.assertFalse(kwargs.get("shell", False))
        self.assertEqual(step.status, "ok")

    def test_bash_only_syntax_does_not_read_as_a_repository_failure(self):
        self.assertEqual(self.run_one("[[ 1 == 1 ]]").status, "ok")

    def test_a_failing_dependency_install_is_setup_not_a_verdict(self):
        """A sandbox that already has the package, from another installer,
        must not read as the repository being broken."""
        step = self.run_one("pip install nothing-here-at-all-xyz 2>/dev/null; exit 1")
        self.assertEqual(step.status, "setup-failed")

    def test_a_failing_real_step_is_still_a_verdict(self):
        self.assertEqual(self.run_one("python3 -c 'raise SystemExit(1)'").status,
                         "failed")


class ToolchainMissing(unittest.TestCase):
    """A step that could not find its tools did not run the check it makes.

    The measured case this class exists for: on 2026-09-07 `--tree` reported
    `55/60 ... 5 failed` and then `60/60` on the same clean checkout of
    `main`, minutes apart, with nothing between the runs but
    `pip install pytest`. All five said `No module named pytest`. Reading the
    first as a red `main` is the failure being prevented.
    """

    def run_one(self, command, workdir="."):
        step = runner.Step("j", "n", command, workdir)
        runner.execute(step, timeout=60)
        return step

    def test_an_absent_python_module_is_unrun_not_failed(self):
        step = self.run_one("python3 -m pytest_absent_xyz --version")
        self.assertEqual(step.status, "unrun")
        self.assertEqual(step.missing, "pytest_absent_xyz")

    def test_an_absent_binary_is_unrun_not_failed(self):
        step = self.run_one("definitely-not-a-real-binary-xyz --version")
        self.assertEqual(step.status, "unrun")

    def test_an_absent_node_module_is_unrun_not_failed(self):
        step = self.run_one(
            "node -e \"require('playwright-absent-xyz')\"")
        self.assertEqual(step.status, "unrun")

    def test_a_module_this_repo_provides_is_a_real_failure(self):
        """The discrimination the whole class turns on.

        `platform/ci`'s suites import by bare name and resolve only with
        `platform/ci` as the working directory -- CLAUDE.md records that
        `python3 -m pytest platform/ci` from the root fails collection for
        exactly this reason. Classifying that as a missing toolchain would
        bury the defect the check exists to surface.
        """
        step = self.run_one("python3 -c 'import pages_state'")
        self.assertEqual(step.status, "failed",
                         "pages_state.py is in platform/ci; not a missing tool")

    def test_a_repo_module_missing_from_the_wrong_cwd_is_still_a_failure(self):
        step = self.run_one("python3 -c 'import pages_state'",
                            workdir="platform/marketing")
        self.assertEqual(step.status, "failed")

    def test_an_ordinary_assertion_failure_is_untouched(self):
        step = self.run_one("python3 -c 'assert False, \"real defect\"'")
        self.assertEqual(step.status, "failed")

    def test_a_compiled_extension_that_will_not_load_names_pkg_dot_ext(self):
        # PATH's python3 3.11 picked up a Pillow built for 3.13 (2026-11-12).
        line = "ImportError: cannot import name '_imaging' from 'PIL' (/usr/lib/python3/dist-packages/PIL/__init__.py)"
        self.assertEqual(runner.missing_toolchain([line], "."), "PIL._imaging")

    PTH_NOISE = [
        "Error processing line 1 of /usr/lib/python3/dist-packages/distutils-precedence.pth:",
        "",
        "  Traceback (most recent call last):",
        '    File "<frozen site>", line 213, in addpackage',
        '    File "<string>", line 1, in <module>',
        "  ModuleNotFoundError: No module named '_distutils_hack'",
        "",
        "Remainder of file ignored",
    ]

    def test_a_broken_pth_at_startup_is_not_the_missing_tool(self):
        # pip into python3.13 left a distutils-precedence.pth whose import
        # fails on every start (run record 2026-11-15); the step ran anyway.
        self.assertIsNone(runner.missing_toolchain(
            self.PTH_NOISE + ["AssertionError: real defect"], "."))

    def test_a_real_missing_module_after_pth_noise_is_still_found(self):
        self.assertEqual(runner.missing_toolchain(
            self.PTH_NOISE + ["ModuleNotFoundError: No module named 'pytest'"], "."),
            "pytest")

    def test_a_step_with_pth_noise_that_fails_reads_failed(self):
        pth = "/tmp/rwl-pth-" + str(os.getpid())
        os.makedirs(pth, exist_ok=True)
        with open(os.path.join(pth, "zz.pth"), "w") as fh:
            fh.write("import _no_such_hack_rwl\n")
        step = self.run_one(
            f"python3 -c \"import site; site.addsitedir('{pth}'); "
            "assert False, 'real defect'\"")
        self.assertEqual(step.status, "failed")

    def test_a_public_name_missing_from_a_package_is_not_a_tool(self):
        # `cannot import name 'foo'` is usually a code bug, not a broken install.
        self.assertIsNone(runner.missing_toolchain(
            ["ImportError: cannot import name 'Image' from 'PIL'"], "."))

    def test_a_failing_install_is_still_classified_as_setup_first(self):
        """SETUP is checked before this, and must stay that way: an install
        that fails because a package is absent is the setup class, not a
        step that owes an answer."""
        step = self.run_one(
            "pip install nothing-here-at-all-xyz 2>&1; "
            "echo 'No module named nothing_here'; exit 1")
        self.assertEqual(step.status, "setup-failed")


class CredentialMissing(unittest.TestCase):
    """The same "did not run" class, reached by an absent credential.

    Added 2026-09-07 with `pages-freshness-ci.yml`, the first verification-only
    workflow here whose check cannot run without a token. Left in the `failed`
    class it would have reported `main` as red in every sandbox without one,
    which is the costume-of-a-real-failure problem `ToolchainMissing` exists to
    prevent, one credential further along.
    """

    def run_one(self, command, workdir="."):
        step = runner.Step("j", "n", command, workdir)
        runner.execute(step, timeout=60)
        return step

    def test_the_real_tool_with_no_token_is_unrun_not_failed(self):
        """The measured case, run against the tool itself rather than a fake."""
        step = runner.Step(
            "j", "n", "python3 platform/ci/pages_state.py --require-current", ".")
        step.env = {"GH_TOKEN": "", "GITHUB_TOKEN": ""}
        runner.execute(step, timeout=120)
        self.assertEqual(step.status, "unrun")
        self.assertEqual(step.missing_kind, "credential")

    def test_a_named_unset_token_is_unrun(self):
        step = self.run_one("echo 'GH_TOKEN is not set' >&2; exit 2")
        self.assertEqual(step.status, "unrun")
        self.assertEqual(step.missing, "GH_TOKEN")
        self.assertEqual(step.missing_kind, "credential")

    def test_a_rejected_token_is_a_real_failure(self):
        """The discrimination this class turns on.

        A token that is present and refused is a real result -- burying it here
        would hide exactly what a session most needs to see. Only an explicit
        statement that a named credential is *absent* is classified as unrun.
        """
        step = self.run_one(
            "echo 'HTTP 401: Bad credentials' >&2; exit 1")
        self.assertEqual(step.status, "failed")

    def test_a_generic_permission_error_is_a_real_failure(self):
        step = self.run_one(
            "echo 'Resource not accessible by integration' >&2; exit 1")
        self.assertEqual(step.status, "failed")

    def test_an_ordinary_variable_being_unset_is_not_a_credential(self):
        """`PAGE_URL is not set` is a step output, not a credential."""
        step = self.run_one("echo 'PAGE_URL is not set' >&2; exit 1")
        self.assertEqual(step.status, "failed")

    def test_a_missing_tool_still_reports_as_a_tool(self):
        step = self.run_one("python3 -m absent_module_xyz")
        self.assertEqual(step.status, "unrun")
        self.assertEqual(step.missing_kind, "tool")


class DeclaredUnrun(unittest.TestCase):
    """The same "did not run" class, reached by the check saying so itself.

    Added 2026-09-16 for `check_venture_regression.py` -- the only check here
    that already draws this distinction internally, and the one where reading
    it wrong is most expensive. When it cannot *prove* that a venture missing
    from the tree is really gone (your checkout is an ancestor of the base, or
    a shallow clone leaves ancestry unanswerable) it refuses to pass, exits 2,
    and prints `UNRUN: ...`. The sweep read that as an ordinary `FAILED`, so
    `main` was reported red under a step named "Check no live venture
    disappears from the served catalogue" -- which reads like live product
    going dark.

    That is not a rare race. A `--tree` sweep takes ~20 minutes and this
    repository lands merges from up to 4 sessions inside 15, so `main` moving
    mid-sweep is the ordinary case. Measured 2026-09-16: it happened on the
    first sweep of the session.
    """

    def run_one(self, command, workdir="."):
        step = runner.Step("j", "n", command, workdir)
        runner.execute(step, timeout=60)
        return step

    def test_the_real_checker_against_a_ref_it_cannot_resolve_is_unrun(self):
        """The measured case, run against the tool itself rather than a fake."""
        step = self.run_one(
            "python3 platform/ci/check_venture_regression.py "
            "--base HEAD --head refs/nope/definitely-absent")
        self.assertEqual(step.status, "unrun")
        self.assertEqual(step.missing_kind, "self-reported")

    def test_the_unrun_marker_carries_the_step_s_own_words(self):
        step = self.run_one("echo 'UNRUN: your checkout is behind the base' >&2; exit 2")
        self.assertEqual(step.status, "unrun")
        self.assertEqual(step.missing_kind, "self-reported")
        self.assertIn("behind the base", step.reason)

    def test_a_real_regression_stays_a_failure(self):
        """The discrimination this class turns on.

        A venture genuinely gone, with ancestry proven, exits 1 and prints no
        `UNRUN:` line. Reclassifying that would bury the one defect this check
        exists to catch, so the marker -- not the exit code -- is what decides.
        """
        step = self.run_one(
            "echo '1 live venture removed by this change:'; "
            "echo '    widget-calculator'; exit 1")
        self.assertEqual(step.status, "failed")

    def test_the_word_unrun_in_prose_is_not_a_self_report(self):
        """Only a line that *starts* with the marker counts.

        A step that merely mentions the word -- a checker describing its own
        exit codes, say -- is reporting a result, not disclaiming one.
        """
        step = self.run_one(
            "echo 'exits UNRUN: when it cannot tell' >&2; "
            "echo 'assertion failed' >&2; exit 1")
        self.assertEqual(step.status, "failed")

    def test_a_missing_tool_still_reports_as_a_tool(self):
        """Order matters: a toolchain miss is the more specific diagnosis."""
        step = self.run_one("python3 -m absent_module_xyz")
        self.assertEqual(step.status, "unrun")
        self.assertEqual(step.missing_kind, "tool")


class StatusMark(unittest.TestCase):
    """Every status the executor can set must be printable.

    On 2026-09-07 it was not: the mark table was written out twice and the
    single-workflow path was not updated when `unrun` was added, so running one
    workflow by name died with `KeyError: 'unrun'` the first time a step hit
    that status. One table now, and this asserts it stays complete.
    """

    def test_every_status_the_executor_sets_has_a_mark(self):
        for status in ("ok", "failed", "skipped", "refused",
                       "setup-failed", "unrun"):
            self.assertIn(status, runner.STATUS_MARK)


class Report(unittest.TestCase):
    def report(self, steps, uses_skipped=(), forced=False):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = runner.report("w.yml", steps, list(uses_skipped), forced)
        return code, out.getvalue()

    def done(self, status, name="s"):
        step = runner.Step("j", name, "echo 1", ".")
        step.status = status
        return step

    def test_all_passing_is_exit_zero(self):
        code, out = self.report([self.done("ok")])
        self.assertEqual(code, 0)
        self.assertIn("1/1", out)

    def test_a_failure_is_exit_one(self):
        code, _ = self.report([self.done("ok"), self.done("failed")])
        self.assertEqual(code, 1)

    def test_running_nothing_is_not_a_pass(self):
        code, out = self.report([], uses_skipped=["a / b: uses: step"])
        self.assertEqual(code, runner.NOTHING_RAN)  # 1 by name, no verdict in a sweep
        self.assertNotEqual(code, 0)
        self.assertIn("nothing was verified", out.lower())

    def test_skipped_steps_are_named_and_the_report_says_it_is_not_green(self):
        code, out = self.report([self.done("ok"), self.done("skipped", "sk")])
        self.assertEqual(code, 0, "a skip is not a failure")
        self.assertIn("Not a green check", out)
        self.assertIn("sk", out)

    def test_setup_failure_does_not_fail_the_run_but_is_named(self):
        code, out = self.report([self.done("ok"), self.done("setup-failed", "deps")])
        self.assertEqual(code, 0)
        self.assertIn("SETUP", out)
        self.assertIn("deps", out)

    def test_an_unrun_step_is_not_a_failure_and_not_green(self):
        step = self.done("unrun", "pytest-step")
        step.missing = "pytest"
        code, out = self.report([self.done("ok"), step])
        self.assertEqual(code, 0, "a missing tool is not the repository's fault")
        self.assertIn("UNRUN", out)
        self.assertIn("pytest-step", out)
        self.assertIn("Not a green check", out,
                      "it still owes an answer; it must not read as passing")

    def test_an_unrun_step_names_what_to_install(self):
        step = self.done("unrun", "s")
        step.missing = "pytest"
        _, out = self.report([step])
        self.assertIn("pytest", out)

    def test_an_unrun_step_is_counted_as_not_run_rather_than_passed(self):
        step = self.done("unrun", "s")
        step.missing = "pytest"
        _, out = self.report([self.done("ok"), step])
        self.assertIn("1/1 run: step(s) passed", out)
        self.assertIn("(1 not run)", out)

    def test_a_real_failure_alongside_an_unrun_step_still_fails(self):
        step = self.done("unrun", "s")
        step.missing = "pytest"
        code, _ = self.report([step, self.done("failed", "real")])
        self.assertEqual(code, 1)


class AgainstThisRepository(unittest.TestCase):
    def test_the_validate_workflow_parses_and_yields_steps(self):
        path = os.path.join(runner.WORKFLOWS, "portfolio-validate.yml")
        steps, _ = runner.collect(runner.load_workflow(path))
        self.assertGreater(len(steps), 20)

    def test_no_validate_step_trips_the_mutation_screen(self):
        """`Portfolio validate` is verification; if a step here ever starts
        pushing, this fails rather than the tool quietly refusing it."""
        path = os.path.join(runner.WORKFLOWS, "portfolio-validate.yml")
        steps, _ = runner.collect(runner.load_workflow(path))
        for step in steps:
            self.assertIsNone(runner.screen(step), f"{step.label} looks mutating")

    def test_branch_cleanup_is_not_on_the_verification_only_list(self):
        """It deletes branches. Running it locally must need --force."""
        self.assertNotIn("priv-branch-cleanup.yml", runner.VERIFICATION_ONLY)

    def test_every_verification_only_workflow_exists(self):
        for name in runner.VERIFICATION_ONLY:
            self.assertTrue(os.path.isfile(os.path.join(runner.WORKFLOWS, name)),
                            f"{name} is listed but not in .github/workflows/")

    def test_an_unlisted_workflow_is_refused_without_force(self):
        self.assertEqual(runner.main(["priv-branch-cleanup.yml"]), 2)

    def test_an_unlisted_read_only_workflow_lists_without_force(self):
        """doc-refs-ci.yml is not in VERIFICATION_ONLY, but --for-changes
        already runs it; naming it must not need --force."""
        self.assertNotIn("doc-refs-ci.yml", runner.VERIFICATION_ONLY)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = runner.main(["--list", "doc-refs-ci.yml"])
        self.assertEqual(code, 0)
        self.assertIn("[run", out.getvalue())

    def test_a_mixed_workflow_by_name_lists_only_its_read_only_jobs(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = runner.main(["--list", "priv-uitest-ci.yml"])
        self.assertEqual(code, 0)
        self.assertIn("[held  ] priv-uitest-ci.yml / manual", out.getvalue())
        self.assertNotIn("manual /", out.getvalue().split("[held", 1)[0])

    def test_only_and_names_together_are_refused(self):
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            code = runner.main(["--only", "doc-refs-ci", "doc-refs-ci.yml"])
        self.assertEqual(code, 2)

    def test_several_names_list_in_turn(self):
        """Friction 2026-11-16/17: one workflow per call. Names (with or
        without .yml) now run in turn, each with its own steps."""
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = runner.main(["--list", "doc-refs-ci", "priv-uitest-ci.yml"])
        self.assertEqual(code, 0)
        self.assertIn("[held  ] priv-uitest-ci.yml / manual", out.getvalue())
        self.assertIn("exit 0  doc-refs-ci.yml", out.getvalue())

    def test_only_alone_runs_the_named_workflows(self):
        calls = []
        with mock.patch.object(runner, "_run_one",
                               side_effect=lambda n, a: calls.append(n) or 0):
            self.assertEqual(runner.main(["--only", "priv-uitest-ci,doc-refs-ci"]), 0)
        self.assertEqual(calls, ["doc-refs-ci.yml", "priv-uitest-ci.yml"])

    def test_a_missing_name_is_refused_before_anything_runs(self):
        err = io.StringIO()
        with mock.patch.object(runner, "_run_one") as one, \
                contextlib.redirect_stderr(err):
            code = runner.main(["doc-refs-ci", "no-such-workflow"])
        self.assertEqual(code, 2)
        one.assert_not_called()
        self.assertIn("no-such-workflow.yml", err.getvalue())


class CombineNamed(unittest.TestCase):
    def combine(self, *codes):
        with contextlib.redirect_stdout(io.StringIO()):
            return runner.combine_named([(f"w{i}.yml", c) for i, c in enumerate(codes)])

    def test_all_pass_is_zero(self):
        self.assertEqual(self.combine(0, 0), 0)

    def test_a_failure_beats_no_verdict(self):
        self.assertEqual(self.combine(4, 1, 0), 1)

    def test_usage_error_wins(self):
        self.assertEqual(self.combine(1, 2), 2)

    def test_otherwise_the_largest(self):
        self.assertEqual(self.combine(0, 4, 3), 4)


class OnlyFilter(unittest.TestCase):
    def test_names_take_an_optional_suffix(self):
        self.assertEqual(runner.only_names("doc-refs-ci, prompts-ci.yml,"),
                         {"doc-refs-ci.yml", "prompts-ci.yml"})
        self.assertIsNone(runner.only_names(None))

    def test_narrow_keeps_named_and_reports_absent(self):
        args = argparse.Namespace(only="a,c")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            sel, held = runner.narrow(args, [("a.yml", {}, {"j"}), ("b.yml", {}, {"j"})],
                                      [("b.yml", "k", "grants write")])
        self.assertEqual([s[0] for s in sel], ["a.yml"])
        self.assertEqual(held, [])
        self.assertIn("[absent] c.yml", out.getvalue())

    def test_no_only_keeps_everything(self):
        args = argparse.Namespace(only=None)
        sel = [("a.yml", {}, {"j"})]
        self.assertEqual(runner.narrow(args, sel, []), (sel, []))

    def test_a_missing_workflow_is_reported(self):
        self.assertEqual(runner.main(["no-such-workflow.yml"]), 2)


class GlobToRegex(unittest.TestCase):
    def match(self, pattern, path):
        return bool(runner.glob_to_regex(pattern).match(path))

    def test_double_star_crosses_directories(self):
        self.assertTrue(self.match("ventures/**", "ventures/a/index.html"))
        self.assertTrue(self.match("ventures/**", "ventures/a"))

    def test_single_star_does_not_cross_directories(self):
        self.assertTrue(self.match("ventures/*", "ventures/a"))
        self.assertFalse(self.match("ventures/*", "ventures/a/index.html"))

    def test_a_suffix_glob_matches_at_any_depth(self):
        self.assertTrue(self.match("**.md", "portfolio/ledger/README.md"))
        self.assertFalse(self.match("**.md", "platform/ci/runner.py"))

    def test_the_pattern_must_match_the_whole_path(self):
        # A prefix match would make `platform/ci` select every platform
        # workflow, which is the failure mode that makes the tool useless.
        self.assertFalse(self.match("platform/ci", "platform/ci/runner.py"))

    def test_a_literal_dot_is_not_a_wildcard(self):
        self.assertFalse(self.match("a.yml", "axyml"))


class Selects(unittest.TestCase):
    def selects(self, body, changed):
        return runner.selects(workflow(body), changed)

    def test_a_bare_on_key_is_read_despite_yaml_resolving_it_to_true(self):
        # YAML 1.1 turns `on:` into the boolean True. Reading only "on" would
        # find no triggers and select nothing at all, silently.
        parsed = workflow("""
            on:
              push:
                paths: ["ventures/**"]
        """)
        self.assertNotIn("on", parsed, "expected PyYAML to resolve `on` to True")
        self.assertTrue(runner.selects(parsed, ["ventures/a/index.html"]))

    def test_a_path_filter_selects_only_matching_changes(self):
        body = """
            on:
              push:
                paths: ["ventures/**"]
        """
        self.assertTrue(self.selects(body, ["ventures/a/index.html"]))
        self.assertFalse(self.selects(body, ["platform/ci/runner.py"]))

    def test_no_path_filter_means_every_change_selects_it(self):
        self.assertTrue(self.selects("on:\n  push: {}\n", ["anything"]))

    def test_paths_ignore_holds_only_when_it_covers_every_change(self):
        body = """
            on:
              push:
                paths-ignore: ["**.md"]
        """
        self.assertFalse(self.selects(body, ["README.md"]))
        # One non-doc file is enough to start it, exactly as Actions does.
        self.assertTrue(self.selects(body, ["README.md", "platform/ci/x.py"]))

    def test_a_pull_request_filter_counts_too(self):
        body = """
            on:
              pull_request:
                paths: ["gitops/**"]
        """
        self.assertTrue(self.selects(body, ["gitops/prod/site.yaml"]))

    def test_a_schedule_only_workflow_is_never_selected(self):
        self.assertFalse(self.selects("on:\n  schedule:\n    - cron: '0 4 * * *'\n",
                                      ["ventures/a/index.html"]))

    def test_a_list_form_trigger_has_no_path_filter(self):
        self.assertTrue(self.selects("on: [push, pull_request]\n", ["anything"]))

    def test_a_pull_request_filter_wins_over_a_post_merge_push(self):
        # priv-portfolio-pages.yml's shape: `push` to main with no path filter
        # (every merge redeploys), `pull_request` with one. The PR runs only
        # the filtered trigger, so a change outside it selects nothing.
        body = """
            on:
              push:
                branches: [main]
              pull_request:
                paths: ["ventures/**"]
        """
        self.assertFalse(self.selects(body, ["research/x/README.md"]))
        self.assertTrue(self.selects(body, ["ventures/a/index.html"]))

    def test_a_push_only_workflow_still_reads_its_push_filter(self):
        body = """
            on:
              push:
                branches: [main]
                paths: ["edge/**"]
        """
        self.assertTrue(self.selects(body, ["edge/worker.js"]))
        self.assertFalse(self.selects(body, ["research/x/README.md"]))


class ReadOnlyJobs(unittest.TestCase):
    def read_only(self, body):
        """True when every job in the workflow is safe to run here."""
        allowed, held = runner.read_only_jobs(workflow(body))
        return bool(allowed) and not held

    def test_a_workflow_of_assertions_is_read_only(self):
        self.assertTrue(self.read_only("""
            permissions:
              contents: read
            jobs:
              a:
                steps:
                  - run: node --test
        """))

    def test_one_mutating_step_holds_the_whole_workflow(self):
        self.assertFalse(self.read_only("""
            permissions:
              contents: read
            jobs:
              a:
                steps:
                  - run: node --test
                  - run: git push origin main
        """))

    def test_a_workflow_with_no_run_steps_is_not_treated_as_verified(self):
        self.assertFalse(self.read_only("""
            permissions:
              contents: read
            jobs:
              a:
                steps:
                  - uses: actions/checkout@v4
        """))

    def test_an_absent_permissions_block_is_held_back(self):
        """Absent means the repository default, which may be read/write."""
        self.assertFalse(self.read_only("""
            jobs:
              a:
                steps:
                  - run: node --test
        """))

    def test_a_job_may_not_widen_a_read_only_workflow(self):
        self.assertFalse(self.read_only("""
            permissions:
              contents: read
            jobs:
              a:
                permissions:
                  contents: write
                steps:
                  - run: node --test
        """))

    def test_a_secret_reference_holds_the_workflow(self):
        self.assertFalse(self.read_only("""
            permissions:
              contents: read
            jobs:
              a:
                steps:
                  - run: echo "${{ secrets.TOKEN }}"
        """))

    def test_the_github_token_is_the_one_secret_that_does_not_hold(self):
        """Narrowed 2026-09-07, and pinned here so the narrowing is not silent.

        `secrets.GITHUB_TOKEN` is minted per run rather than held by the owner,
        and every session here already has the same value in `GH_TOKEN`, so it
        has an honest local stand-in where no other secret does. The capability
        question it used to stand in for is answered directly by
        `_grants_write` on the declared permissions -- see the two tests below,
        which are what keep this exception from widening into a hole.
        """
        self.assertTrue(self.read_only("""
            permissions:
              contents: read
            jobs:
              a:
                steps:
                  - run: python3 x.py
                    env:
                      GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        """))

    def test_another_secret_still_holds_even_beside_the_github_token(self):
        self.assertFalse(self.read_only("""
            permissions:
              contents: read
            jobs:
              a:
                steps:
                  - run: python3 x.py
                    env:
                      GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
                      HETZNERSSHKEY: ${{ secrets.HETZNERSSHKEY }}
        """))

    def test_a_github_token_job_that_grants_write_is_still_held(self):
        """The exception is about the credential, never about the capability."""
        self.assertFalse(self.read_only("""
            permissions:
              contents: write
            jobs:
              a:
                steps:
                  - run: python3 x.py
                    env:
                      GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        """))

    def test_a_writing_job_is_held_without_holding_its_read_only_sibling(self):
        allowed, held = runner.read_only_jobs(workflow("""
            permissions:
              contents: read
            jobs:
              build:
                steps:
                  - run: node --test
              deploy:
                permissions:
                  pages: write
                steps:
                  - run: ./publish.sh
        """))
        self.assertEqual(allowed, {"build"})
        self.assertEqual([job for job, _ in held], ["deploy"])

    def test_branch_cleanup_is_held_back_by_capability_not_by_the_list(self):
        """The regression that shaped this check.

        `priv-branch-cleanup.yml` deletes refs from inside `branch_cleanup.py`, so
        every shell command in it is an innocent `python3 ...` and the mutation
        screen passes it. Only the declared capability gives it away.
        """
        parsed = runner.load_workflow(
            os.path.join(runner.WORKFLOWS, "priv-branch-cleanup.yml"))
        steps, _ = runner.collect(parsed)
        self.assertFalse(any(runner.screen(s) for s in steps),
                         "expected the pattern screen alone to miss this")
        allowed, held = runner.read_only_jobs(parsed)
        self.assertEqual(allowed, set(), f"held: {held}")

    def test_portfolio_pages_runs_its_build_job_and_holds_its_deploy_job(self):
        """The motivating case: the FAQ guard lives in `build`."""
        parsed = runner.load_workflow(
            os.path.join(runner.WORKFLOWS, "priv-portfolio-pages.yml"))
        allowed, held = runner.read_only_jobs(parsed)
        self.assertIn("build", allowed)
        self.assertIn("deploy", [job for job, _ in held])
        steps, _ = runner.collect(parsed, only=allowed)
        self.assertTrue(any("--test" in s.run for s in steps),
                        "the build job must still carry the test step")

    def test_a_filename_that_contains_secrets_does_not_hold_a_job(self):
        """The regression this narrowing fixes, reduced to its essentials.

        The screen used to ask whether the literal text `secrets.` appeared
        anywhere in the job. `load-secrets.sh` contains it, so a job that
        merely *names* the file was classified as reading a credential.
        """
        allowed, held = runner.read_only_jobs(workflow("""
            permissions:
              contents: read
            jobs:
              lint:
                steps:
                  - run: shellcheck bootstrap/scripts/load-secrets.sh
        """))
        self.assertEqual(allowed, {"lint"}, f"held: {held}")

    def test_a_secret_reference_holds_the_job_however_long_the_command(self):
        """Why the screen walks scalars instead of re-serialising them.

        `yaml.safe_dump` line-wraps long strings, and this repository has a
        `run:` step 24 paths long. A screen that reads the dump can have a
        `${{ secrets.X }}` split across two lines by the dumper -- a false
        *negative* on the safety-critical side, which is the one direction
        this must never fail in.
        """
        long_command = "\n".join(
            f"shellcheck bootstrap/scripts/some-rather-long-name-{i}.sh"
            for i in range(40))
        job = {"steps": [{
            "run": long_command,
            "env": {"KEY": "${{ secrets.HETZNERSSHKEY }}"},
        }]}
        self.assertTrue(runner._mentions_secret(job))

    def test_the_screen_fails_closed_on_forms_it_cannot_read_a_name_from(self):
        # `secrets[...]` yields no readable name, and a reusable-workflow
        # `secrets:` key passes credentials with no `${{ }}` anywhere. Both
        # must hold the job rather than be waved through.
        self.assertTrue(runner._mentions_secret(
            {"steps": [{"run": "x", "env": {"K": "${{ secrets['NAME'] }}"}}]}))
        self.assertTrue(runner._mentions_secret({"secrets": "inherit"}))
        # And a secret reached through a longer expression is still a secret.
        self.assertTrue(runner._mentions_secret(
            {"steps": [{"run": "x",
                        "env": {"K": "${{ inputs.on && secrets.TOKEN || '' }}"}}]}))

    def test_no_auto_run_job_in_the_repo_can_write_or_read_a_secret(self):
        """Whole-repository sweep: the gate must hold across all 218 files.

        Read the secret half as "reads a secret other than `GITHUB_TOKEN`"
        since 2026-09-07 -- `_mentions_secret` excludes that one name, for the
        reasons its docstring gives. The write half is unnarrowed and is what
        actually bounds an auto-run job: the three `ReadOnlyJobs` tests above
        pin both sides of that exception.
        """
        for name in sorted(os.listdir(runner.WORKFLOWS)):
            if not name.endswith((".yml", ".yaml")):
                continue
            parsed = runner.load_workflow(os.path.join(runner.WORKFLOWS, name))
            if not isinstance(parsed, dict):
                continue
            allowed, _ = runner.read_only_jobs(parsed)
            for job_id in allowed:
                job = parsed["jobs"][job_id]
                self.assertFalse(runner._grants_write(parsed),
                                 f"{name} auto-runs {job_id} but grants write")
                self.assertFalse(
                    job.get("permissions") is not None and runner._grants_write(job),
                    f"{name}/{job_id} auto-runs but grants write")
                self.assertFalse(runner._mentions_secret(job),
                                 f"{name}/{job_id} auto-runs but reads a secret")


class ForChanges(unittest.TestCase):
    """The end the tool exists for: a change selects the workflows CI would run."""

    def selected(self, changed):
        names = []
        for name in sorted(os.listdir(runner.WORKFLOWS)):
            if not name.endswith((".yml", ".yaml")):
                continue
            parsed = runner.load_workflow(os.path.join(runner.WORKFLOWS, name))
            if isinstance(parsed, dict) and runner.selects(parsed, changed):
                names.append(name)
        return names

    def test_a_venture_page_selects_the_workflow_that_runs_the_faq_guard(self):
        # The regression this mode exists for. `priv-portfolio-pages.yml` runs
        # `platform/pages/*.test.mjs`, which includes the FAQPage visibility
        # guard that a session verifying only `portfolio-validate.yml` misses.
        names = self.selected(["ventures/cloud-egress-calculator/index.html"])
        self.assertIn("priv-portfolio-pages.yml", names)
        self.assertIn("ventures-tests.yml", names)

    def test_a_venture_change_does_not_select_an_unrelated_venture(self):
        names = self.selected(["ventures/cloud-egress-calculator/index.html"])
        self.assertNotIn("no-show-fee-calculator-ci.yml", names)

    def test_a_research_readme_does_not_select_the_site_build(self):
        # priv-portfolio-pages.yml's pull_request filter names research/_homepage,
        # research/README.md and research/*/app only; its path-less push to
        # main used to select it for every research diff anyway.
        names = self.selected(["research/_audit/README.md"])
        self.assertNotIn("priv-portfolio-pages.yml", names)
        self.assertIn("research-ci.yml", names)
        # A post is a site input (loadPosts throws on a malformed one).
        self.assertIn("priv-portfolio-pages.yml", self.selected(["docs/posts/x.md"]))


class LocalContext(unittest.TestCase):
    """`${{ }}` values with an honest local answer run instead of skipping."""

    def test_the_pull_request_base_is_the_local_merge_base(self):
        base = runner._git_out("merge-base", runner.LOCAL_BASE["ref"], "HEAD")
        if not base:
            self.skipTest("no merge base with " + runner.LOCAL_BASE["ref"])
        text, names = runner.resolve_context(
            'x=${{ github.event.pull_request.base.sha || github.event.before }}')
        self.assertEqual(text, "x=" + base)
        self.assertEqual(names,
                         ["github.event.pull_request.base.sha || github.event.before"])

    def test_an_expression_without_a_local_meaning_is_left_for_the_skip(self):
        text, names = runner.resolve_context("${{ inputs.target }} ${{ steps.a.outputs.b }}")
        self.assertEqual(text, "${{ inputs.target }} ${{ steps.a.outputs.b }}")
        self.assertEqual(names, [])

    def test_a_diff_scoped_step_is_collected_as_runnable(self):
        workflow = {"jobs": {"j": {"steps": [{
            "name": "diff",
            # `github.sha` always has a local value; the PR base needs a merge
            # base with origin/main, which a depth-1 CI checkout lacks.
            "env": {"BASE": "${{ github.sha }}"},
            "run": 'git diff --stat "$BASE" HEAD'}]}}}
        steps, _ = runner.collect(workflow)
        self.assertNotEqual(steps[0].status, "skipped")
        self.assertNotIn("${{", steps[0].env["BASE"])

    def test_a_cache_restored_under_runner_temp_outlives_the_process(self):
        """portfolio-pages' share cards were redrawn on every local run (330 s
        cold, past the 300 s budget) because runner.temp is a fresh directory."""
        with tempfile.TemporaryDirectory() as kept_root, \
                tempfile.TemporaryDirectory() as temp:
            raw = {"uses": "actions/cache/restore@0123abc",
                   "with": {"path": "${{ runner.temp }}/share-cards\n~/.npm\n"
                                    "${{ runner.temp }}/../escape"}}
            notes = runner.local_cache_dirs(raw, root=kept_root, temp=temp)
            self.assertEqual(len(notes), 1)
            target = os.path.join(temp, "share-cards")
            kept = os.path.join(kept_root, "share-cards")
            self.assertEqual(os.path.realpath(target), os.path.realpath(kept))
            # A second collect in the same process keeps the existing link.
            self.assertEqual(len(runner.local_cache_dirs(raw, root=kept_root, temp=temp)), 1)

    def test_only_cache_restores_get_a_stand_in(self):
        for uses in ("actions/cache/save@0123abc", "actions/checkout@0123abc", ""):
            raw = {"uses": uses, "with": {"path": "${{ runner.temp }}/x"}}
            self.assertEqual(runner.local_cache_dirs(raw, root="/nonexistent"), [], uses)

    def test_portfolio_pages_restores_its_share_cards_locally(self):
        path = os.path.join(runner.WORKFLOWS, "priv-portfolio-pages.yml")
        with tempfile.TemporaryDirectory() as kept_root, \
                mock.patch.object(runner, "PIN_CACHE", kept_root):
            steps, skipped = runner.collect(runner.load_workflow(path), only={"test"})
        self.assertTrue(any("share-cards kept in" in note for note in skipped), skipped)
        tests = [s for s in steps if s.name == "Test the site builder"]
        self.assertEqual(len(tests), 1)
        self.assertTrue(tests[0].env["PAGES_CARD_CACHE"].endswith("/share-cards"))

    def test_naming_a_workflow_and_for_changes_together_is_refused(self):
        self.assertEqual(runner.main(["portfolio-validate.yml", "--for-changes"]), 2)

    def test_naming_nothing_at_all_is_refused(self):
        self.assertEqual(runner.main([]), 2)


class Tree(unittest.TestCase):
    """`--tree`: is this checkout green, independent of any diff?

    The mode exists because `--for-changes` on a clean `main` correctly
    reports "nothing to verify", which left no way to ask whether `main`
    itself was green -- and `score_ventures.py --check` stayed red across
    five merges as a result, invisible because Actions was starved.
    """

    def selected(self):
        return runner.pick_workflows(
            lambda name, _wf: name in runner.VERIFICATION_ONLY)

    def test_it_selects_every_verification_only_workflow(self):
        selected, held = self.selected()
        seen = {name for name, *_ in selected} | {name for name, *_ in held}
        # Not a subset assertion: a workflow silently dropping out of the
        # sweep is exactly the failure this mode was built to stop, and a
        # subset check would pass while it happened.
        self.assertEqual(seen, set(runner.VERIFICATION_ONLY))

    def test_it_ignores_the_diff_entirely(self):
        # The point of the mode. `selects()` gates --for-changes on the
        # paths filter; this must reach the same workflows with no diff.
        selected, _ = self.selected()
        self.assertIn("portfolio-validate.yml", {n for n, *_ in selected})

    def test_the_sweep_runs_the_step_that_was_red_on_main(self):
        # score_ventures.py --check is the concrete regression: merged red
        # in #3615 and unnoticed. If it ever leaves this workflow, the
        # sweep stops covering the case it was built for, and this fails.
        selected, _ = self.selected()
        workflow = next(wf for name, wf, _ in selected
                        if name == "portfolio-validate.yml")
        steps, _ = runner.collect(workflow)
        self.assertTrue(
            any("score_ventures.py --check" in s.run for s in steps),
            "the whole-tree sweep no longer runs score_ventures.py --check")

    def test_it_never_sweeps_a_workflow_that_is_not_verification_only(self):
        # A sweep is the mode most likely to be run unattended, so this is
        # the boundary that matters most. priv-branch-cleanup.yml deletes
        # branches.
        selected, held = self.selected()
        seen = {name for name, *_ in selected} | {name for name, *_ in held}
        self.assertNotIn("priv-branch-cleanup.yml", seen)

    def test_tree_with_a_workflow_name_is_refused(self):
        self.assertEqual(runner.main(["portfolio-validate.yml", "--tree"]), 2)

    def test_tree_with_for_changes_is_refused(self):
        self.assertEqual(runner.main(["--tree", "--for-changes"]), 2)

    def test_an_empty_selection_fails_rather_than_reporting_a_pass(self):
        # "Nothing ran" must never exit 0: that is the reading this
        # repository is worst at noticing, and an unattended sweep is
        # where it would do the most damage.
        out = io.StringIO()
        with fixed_fingerprint(), contextlib.redirect_stdout(out):
            code = runner._run_selected(
                argparse.Namespace(list=False, timeout=1), [], [])
        self.assertEqual(code, 1)
        self.assertIn("nothing was verified", out.getvalue().lower())

    def test_list_names_each_workflows_step_count(self):
        wf = {"jobs": {"a": {"steps": [{"run": "true"}, {"run": "true"},
                                      {"uses": "actions/checkout@v4"}]},
                       "b": {"steps": [{"run": "true"}]}}}
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = runner._run_selected(argparse.Namespace(list=True, timeout=1),
                                        [("x.yml", wf, {"a"})], [])
        self.assertEqual(code, 0)
        self.assertIn("x.yml (a; 2 step(s))", out.getvalue())
        self.assertIn("2 run: step(s) in 1 workflow(s).", out.getvalue())

    def test_a_step_is_named_before_it_runs_not_after(self):
        # A sweep of this tree takes ~13 minutes. If the label is printed
        # only once `execute()` returns, a session that pipes the output --
        # which Python then block-buffers -- watches a silent process at ~0%
        # CPU and reasonably concludes it has hung. That happened: the
        # session that merged #4326 killed it on exactly that reading and
        # fell back to CLAUDE.md's hand-copied command list, the substitution
        # this tool exists to make unnecessary.
        #
        # So the property under test is ordering, not formatting: at the
        # moment a step begins, its name must already be on stdout.
        seen = []
        out = io.StringIO()

        def fake_execute(step, _timeout):
            seen.append(out.getvalue())
            step.status = "ok"
            step.seconds = 0.0

        wf = workflow("""
            jobs:
              j:
                steps:
                  - name: the-slow-one
                    run: echo 1
        """)
        real_execute = runner.execute
        runner.execute = fake_execute
        try:
            with fixed_fingerprint(), contextlib.redirect_stdout(out):
                runner._run_selected(
                    argparse.Namespace(list=False, timeout=1),
                    [("w.yml", wf, {"j"})], [])
        finally:
            runner.execute = real_execute

        self.assertEqual(len(seen), 1, "the step did not run")
        self.assertIn("the-slow-one", seen[0],
                      "the step ran before its name reached stdout; a long "
                      "step is then indistinguishable from a hang")

    def test_only_run_steps_prints_the_progress_line(self):
        # The by-name path and the sweep each had their own copy of this
        # loop, and they drifted twice: once into `KeyError: 'unrun'` (see
        # the note above STATUS_MARK), and once when the progress fix landed
        # in the sweep and left the by-name path still printing after the
        # fact. Both were found by running the tool, not by reading it.
        #
        # So the rule is mechanical: exactly one place renders a step's
        # status. A second copy fails here rather than in six weeks.
        import inspect
        src = inspect.getsource(runner)
        printers = [ln.strip() for ln in src.splitlines()
                    if "STATUS_MARK[" in ln]
        self.assertEqual(
            len(printers), 1,
            "STATUS_MARK is rendered in more than one place: "
            f"{printers}. Call run_steps() instead of restating the loop.")
        self.assertIn("STATUS_MARK[", inspect.getsource(runner.run_steps),
                      "run_steps no longer renders the status line")

    def test_progress_is_flushed_rather_than_left_in_the_buffer(self):
        # Naming the step first only helps if it actually leaves the process.
        # Python block-buffers stdout when it is not a tty, which is the case
        # this matters in -- a session piping the sweep to a file or a pager.
        flushes = []

        class Recorder(io.StringIO):
            def flush(self):
                flushes.append(self.getvalue())
                super().flush()

        def fake_execute(step, _timeout):
            step.status = "ok"
            step.seconds = 0.0

        wf = workflow("""
            jobs:
              j:
                steps:
                  - name: the-slow-one
                    run: echo 1
        """)
        out = Recorder()
        real_execute = runner.execute
        runner.execute = fake_execute
        try:
            with fixed_fingerprint(), contextlib.redirect_stdout(out):
                runner._run_selected(
                    argparse.Namespace(list=False, timeout=1),
                    [("w.yml", wf, {"j"})], [])
        finally:
            runner.execute = real_execute

        self.assertTrue(
            any("the-slow-one" in f for f in flushes),
            "the step label was never flushed, so a piped sweep shows "
            "nothing until the buffer fills or the process exits")


class SweepExitCode(unittest.TestCase):
    """A workflow with no verdict fails the sweep on its own.

    Red-team run 2026-11-13: `failures or out_of_budget or after_skip`
    mutated to `failures or out_of_budget and after_skip` survived the whole
    suite, so a sweep where one workflow ran out of budget (and nothing else
    went wrong) could have exited 0 -- a verification that verified nothing
    reading as green before a merge.
    """

    def sweep(self, code_for_report):
        real_report, real_fp = runner.report, runner.checkout_fingerprint
        runner.report = lambda *a, **k: code_for_report
        runner.checkout_fingerprint = lambda **_: runner.Fingerprint("a" * 40, "d1")
        wf = workflow("jobs:\n  j:\n    steps:\n      - name: s\n        run: 'true'")
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                code = runner._run_selected(
                    argparse.Namespace(list=False, timeout=30),
                    [("w.yml", wf, {"j"})], [])
        finally:
            runner.report, runner.checkout_fingerprint = real_report, real_fp
        return code, out.getvalue()

    def test_out_of_budget_alone_is_not_a_pass(self):
        code, out = self.sweep(runner.BUDGET_SPENT)
        self.assertEqual(code, runner.NO_VERDICT)
        self.assertNotIn(code, (0, 1))
        self.assertIn("ran out of budget with no verdict", out)
        self.assertIn("NO VERDICT", out)

    def test_no_verdict_after_a_skipped_step_alone_is_not_a_pass(self):
        code, out = self.sweep(runner.AFTER_SKIP)
        self.assertEqual(code, runner.NO_VERDICT)
        self.assertIn("no verdict after a skipped step", out)

    def test_no_verdict_is_distinct_from_every_other_exit(self):
        # 1 failed, 2 usage error, 3 handed off: a reader (or a script)
        # must be able to tell "unverifiable here" from all three.
        self.assertNotIn(runner.NO_VERDICT,
                         (0, 1, 2, runner.HANDED_OFF))

    def test_a_failure_beside_a_no_verdict_still_exits_1(self):
        real_report, real_fp = runner.report, runner.checkout_fingerprint
        codes = iter([1, runner.BUDGET_SPENT])
        runner.report = lambda *a, **k: next(codes)
        runner.checkout_fingerprint = lambda **_: runner.Fingerprint("a" * 40, "d1")
        wf = workflow("jobs:\n  j:\n    steps:\n      - name: s\n        run: 'true'")
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                code = runner._run_selected(
                    argparse.Namespace(list=False, timeout=30),
                    [("a.yml", wf, {"j"}), ("b.yml", wf, {"j"})], [])
        finally:
            runner.report, runner.checkout_fingerprint = real_report, real_fp
        self.assertEqual(code, 1)
        self.assertNotIn("NO VERDICT", out.getvalue())

    def test_a_workflow_where_nothing_ran_is_no_verdict_in_a_sweep(self):
        code, out = self.sweep(runner.NOTHING_RAN)
        self.assertEqual(code, runner.NO_VERDICT)
        self.assertIn("NO VERDICT", out)

    def sweep_codes(self, codes):
        real_report, real_fp = runner.report, runner.checkout_fingerprint
        it = iter(codes)
        runner.report = lambda *a, **k: next(it)
        runner.checkout_fingerprint = lambda **_: runner.Fingerprint("a" * 40, "d1")
        wf = workflow("jobs:\n  j:\n    steps:\n      - name: s\n        run: 'true'")
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                code = runner._run_selected(
                    argparse.Namespace(list=False, timeout=30),
                    [(f"w{i}.yml", wf, {"j"}) for i in range(len(codes))], [])
        finally:
            runner.report, runner.checkout_fingerprint = real_report, real_fp
        return code, out.getvalue()

    def test_a_ci_only_workflow_beside_passes_does_not_block_a_pass(self):
        # priv-agent-cross-review.yml (nothing runnable here) is selected by every
        # diff; it made every clean sweep exit 5 until 2026-11-15.
        code, out = self.sweep_codes([runner.NOTHING_RAN, 0])
        self.assertEqual(code, 0)
        self.assertIn("1/1 selected workflow(s) passed", out)
        self.assertIn("w0.yml had no step that can run", out)
        self.assertNotIn("NO VERDICT", out)

    def test_a_ci_only_workflow_does_not_hide_other_no_verdicts(self):
        code, _ = self.sweep_codes([runner.NOTHING_RAN, runner.AFTER_SKIP])
        self.assertEqual(code, runner.NO_VERDICT)
        code, _ = self.sweep_codes([runner.NOTHING_RAN, 1])
        self.assertEqual(code, 1)

    def test_nothing_ran_anywhere_is_still_no_verdict(self):
        code, out = self.sweep_codes([runner.NOTHING_RAN, runner.NOTHING_RAN])
        self.assertEqual(code, runner.NO_VERDICT)
        self.assertIn("NO VERDICT", out)

    def test_nothing_ran_is_distinct_from_the_other_report_codes(self):
        self.assertNotIn(runner.NOTHING_RAN,
                         (0, 1, runner.BUDGET_SPENT, runner.AFTER_SKIP,
                          runner.NO_VERDICT))

    def test_a_clean_workflow_passes(self):
        code, _ = self.sweep(0)
        self.assertEqual(code, 0)


class PullRequestContextTest(unittest.TestCase):
    """`github.event_name` and the gate's base URL have local values."""

    def test_event_name_is_a_pull_request(self):
        self.assertEqual(runner.local_context("github.event_name"), "pull_request")

    def test_the_deploy_only_ternary_is_empty_on_a_pull_request(self):
        expr = "github.event_name != 'pull_request' && '1' || ''"
        self.assertEqual(runner.local_context(expr), "")
        self.assertEqual(runner.local_context(
            "github.event_name == 'pull_request' && 'a' || 'b'"), "a")

    def test_build_the_site_now_runs(self):
        text, resolved = runner.resolve_context(
            "X=${{ github.event_name != 'pull_request' && '1' || '' }} "
            "B=${{ needs.gate.outputs.base }}")
        self.assertEqual(text, "X= B=https://marisstella.app/")
        self.assertEqual(len(resolved), 2)

    def test_the_gate_base_is_the_builds_default_origin(self):
        build = open(os.path.join(runner.REPO, "platform/pages/build.mjs")).read()
        self.assertIn("DEFAULT_BASE_URL = '%s'" % runner.LOCAL_NEEDS["needs.gate.outputs.base"],
                      build)

    def test_other_step_outputs_keep_the_skip(self):
        self.assertIsNone(runner.local_context("needs.plan.outputs.checks"))
        self.assertIsNone(runner.local_context("github.event_name || 'x'"))


class RepositoryContextTest(unittest.TestCase):
    """pages.yml's base URL: `vars.X || format(...)` over the repository names."""

    PARTS = {"github.repository": "o/r", "github.repository_owner": "o",
             "github.event.repository.name": "r"}

    def setUp(self):
        runner.local_context.cache_clear()
        patcher = mock.patch.object(runner, "repository_parts", return_value=self.PARTS)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.addCleanup(runner.local_context.cache_clear)

    def test_pages_build_base_url_resolves(self):
        text, resolved = runner.resolve_context(
            "${{ vars.PAGES_BASE_URL || format('https://{0}.github.io/{1}', "
            "github.repository_owner, github.event.repository.name) }}")
        self.assertEqual(text, "https://o.github.io/r")
        self.assertEqual(len(resolved), 1)

    def test_format_keeps_quoted_commas_and_escaped_quotes(self):
        self.assertEqual(runner.local_context(
            "format('{1}:{0}''s', 'a,b', github.repository)"), "o/r:a,b's")

    def test_an_unknown_operand_keeps_the_skip(self):
        self.assertIsNone(runner.local_context("vars.X || needs.plan.outputs.y"))
        self.assertIsNone(runner.local_context("format('{0}', steps.a.outputs.b)"))
        self.assertIsNone(runner.local_context("format('{1}', 'a')"))

    def test_no_origin_remote_keeps_the_skip(self):
        with mock.patch.object(runner, "repository_parts", return_value={}):
            runner.local_context.cache_clear()
            self.assertIsNone(runner.local_context("github.repository_owner"))

    def test_remote_url_forms(self):
        for url in ("https://github.com/o/r.git", "git@github.com:o/r.git",
                    "http://proxy@127.0.0.1/git/x https://github.com/o/r"):
            self.assertEqual(runner.REMOTE_REPO.search(url).groups(), ("o", "r"), url)

    def test_the_pages_workflow_build_step_is_no_longer_skipped(self):
        wf = runner.load_workflow(os.path.join(runner.WORKFLOWS, "pages.yml"))
        steps, _ = runner.collect(wf)
        build = [s for s in steps if s.name == "Build the site"]
        self.assertEqual(len(build), 1)
        self.assertNotEqual(build[0].status, "skipped", build[0].reason)
        self.assertEqual(build[0].env["BASE_URL"], "https://o.github.io/r")


class PooledBudgetTest(unittest.TestCase):
    """A sweep's per-workflow budgets are pooled (see `pooled_budget`)."""

    def test_the_last_workflow_gets_what_the_fast_ones_left(self):
        # Two research workflows done in 20 s leave the site builder ~880 s.
        self.assertEqual(runner.pooled_budget(300, 3, 2, 20.0), 880)

    def test_an_early_workflow_keeps_the_later_ones_full_share(self):
        self.assertEqual(runner.pooled_budget(300, 3, 0, 0.0), 300)
        self.assertEqual(runner.pooled_budget(300, 3, 1, 10.0), 590)

    def test_never_less_than_the_old_per_workflow_budget(self):
        self.assertEqual(runner.pooled_budget(300, 3, 2, 899.0), 300)

    def test_no_budget_stays_none(self):
        self.assertEqual(runner.pooled_budget(0, 3, 2, 5.0), 0)

    def test_a_single_workflow_is_unchanged(self):
        self.assertEqual(runner.pooled_budget(300, 1, 0, 0.0), 300)

    def test_cheapest_declared_workflow_runs_first(self):
        slow = workflow("jobs:\n  t:\n    timeout-minutes: 30\n    steps:\n"
                        "      - name: s\n        run: 'true'")
        fast = workflow("jobs:\n  j:\n    timeout-minutes: 2\n    steps:\n"
                        "      - name: s\n        run: 'true'")
        seen = []
        real = (runner.report, runner.checkout_fingerprint, runner.run_steps)
        runner.report = lambda name, *a, **k: seen.append(name) or 0
        runner.checkout_fingerprint = lambda **_: runner.Fingerprint("a" * 40, "d1")
        budgets = []
        runner.run_steps = lambda steps, timeout, budget=None: budgets.append(budget)
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                runner._run_selected(
                    argparse.Namespace(list=False, timeout=30, workflow_timeout=300),
                    [("pages.yml", slow, {"t"}), ("validate.yml", fast, {"j"})], [])
        finally:
            runner.report, runner.checkout_fingerprint, runner.run_steps = real
        self.assertEqual(seen, ["validate.yml", "pages.yml"])
        self.assertEqual(budgets[0], 300)
        self.assertGreater(budgets[1], 590)


def fp(head, content, paths=None):
    """A fingerprint for the mocked sweeps below (`runner.Fingerprint`)."""
    return runner.Fingerprint(head * 40, content, paths or {})


class CheckoutStability(unittest.TestCase):
    """A sweep whose tree moved under it is not a reading of anything.

    Measured 2026-09-11: a `--tree` sweep started on `main` reported
    `FAILED validate / Check the apex tool mirror is not stale`. The mirror
    was not stale -- the session had checked out another PR's branch while
    the sweep ran. Re-run on an untouched worktree at the same commit, the
    identical step passed 260/260.
    """

    def sweep(self, before, after):
        """Run an empty-but-nonzero selection with a fingerprint sequence."""
        real = runner.checkout_fingerprint
        seq = iter([before, after])
        runner.checkout_fingerprint = lambda **_: next(seq)
        wf = workflow("jobs:\n  j:\n    steps:\n      - name: s\n        run: 'true'")
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                code = runner._run_selected(
                    argparse.Namespace(list=False, timeout=30),
                    [("w.yml", wf, {"j"})], [])
        finally:
            runner.checkout_fingerprint = real
        return code, out.getvalue()

    def test_a_moved_head_over_the_same_tree_keeps_the_verdict(self):
        # Committing the run record is the one thing a run is told to do while
        # a long sweep runs, and it changes no byte a step reads. Three of the
        # four 2026-11-12/13 friction reports lost a whole sweep to it.
        code, out = self.sweep(fp("a", "d1"), fp("b", "d1"))
        self.assertEqual(code, 0)
        self.assertNotIn("UNSTABLE CHECKOUT", out)
        self.assertIn("note: HEAD moved", out)
        self.assertIn("the verdicts above stand", out)

    def test_changed_tracked_files_fail_whether_or_not_head_moved(self):
        # A branch checkout or a merge mid-sweep: the content moved, so the
        # verdict is a reading of two trees either way.
        for after in (fp("a", "d2"), fp("b", "d2")):
            code, out = self.sweep(fp("a", "d1"), after)
            self.assertEqual(code, 1)
            self.assertIn("UNSTABLE CHECKOUT", out)
        code, out = self.sweep(fp("a", "d1"), fp("a", "d2"))
        self.assertIn("HEAD did not move", out)

    def test_the_drift_line_names_the_paths_that_moved(self):
        # "tracked files changed" alone sent runs back to a 40-minute sweep to
        # find out whether it mattered; the paths answer that in a glance.
        code, out = self.sweep(
            fp("a", "d1", {"a.py": "1", "b.py": "1"}),
            fp("a", "d2", {"a.py": "2", "b.py": "1"}))
        self.assertEqual(code, 1)
        self.assertIn("a.py", out)
        self.assertNotIn("b.py", out)

    def test_many_moved_paths_are_cut_with_a_count(self):
        before = fp("a", "d1", {f"f{i}.py": "1" for i in range(9)})
        after = fp("a", "d2", {f"f{i}.py": "2" for i in range(9)})
        self.assertIn("(+4 more)", runner.checkout_drift(before, after))

    def test_a_still_checkout_does_not_trip_it(self):
        # A guard that fails on correct input gets switched off within a day.
        code, out = self.sweep(fp("a", "d1"), fp("a", "d1"))
        self.assertEqual(code, 0)
        self.assertNotIn("UNSTABLE CHECKOUT", out)
        self.assertNotIn("note: HEAD moved", out)

    def test_an_unmeasurable_fingerprint_is_not_a_finding(self):
        # No git binary, or not a repository. "Could not measure" must not
        # masquerade as "the tree moved" -- the same distinction this file
        # draws between UNRUN and FAILED.
        code, out = self.sweep(None, None)
        self.assertEqual(code, 0)
        self.assertNotIn("UNSTABLE CHECKOUT", out)
        self.assertIsNone(runner.checkout_drift(None, fp("a", "d1")))
        self.assertIsNone(runner.checkout_drift(fp("a", "d1"), None))

    def test_the_failure_is_reported_after_the_verdict_it_invalidates(self):
        # It invalidates a pass and a failure alike, so it has to read as a
        # note about the whole run rather than as one more failing workflow.
        _, out = self.sweep(fp("a", "d1"), fp("b", "d2"))
        self.assertLess(out.index("workflow(s) passed."),
                        out.index("UNSTABLE CHECKOUT"))

    def two_workflow_sweep(self, prints):
        real = runner.checkout_fingerprint
        seq = iter(prints)
        runner.checkout_fingerprint = lambda **_: next(seq)
        wf = workflow("jobs:\n  j:\n    steps:\n      - name: s\n        run: 'true'")
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                code = runner._run_selected(
                    argparse.Namespace(list=False, timeout=30),
                    [("first.yml", wf, {"j"}), ("second.yml", wf, {"j"})], [])
        finally:
            runner.checkout_fingerprint = real
        return code, out.getvalue()

    def test_workflows_done_before_the_move_keep_their_verdict(self):
        # Eleven run records lost a whole sweep for one edit mid-run and
        # re-ran every workflow; only the ones after the move are void.
        a, b = fp("a", "d1"), fp("a", "d2")
        code, out = self.two_workflow_sweep([a, a, b])
        self.assertEqual(code, 1)
        self.assertIn("UNSTABLE CHECKOUT", out)
        self.assertIn("these verdicts stand): first.yml.", out)
        self.assertIn("run_workflow_locally.py second.yml", out)
        self.assertNotIn("run_workflow_locally.py first.yml", out)

    def test_a_move_during_the_first_workflow_voids_them_all(self):
        a, b = fp("a", "d1"), fp("a", "d2")
        code, out = self.two_workflow_sweep([a, b])
        self.assertEqual(code, 1)
        self.assertIn("not a reading of anything", out)
        self.assertNotIn("verdicts stand", out)

    def test_the_real_fingerprint_reads_this_repository(self):
        # Asserts the premise rather than assuming it: the function really
        # does return this checkout's HEAD, so a test suite passing on
        # mocks cannot hide a fingerprint that never measured anything.
        taken = runner.checkout_fingerprint()
        self.assertIsNotNone(taken)
        self.assertEqual(len(taken.head), 40, taken.head)
        self.assertEqual(len(taken.content), 64, taken.content)
        self.assertTrue(taken.paths, "no tracked path was fingerprinted")
        self.assertEqual(taken, runner.checkout_fingerprint(),
                         "the fingerprint is not stable across two reads of "
                         "an unchanged tree, so it would cry wolf on every run")


class TrackedContent(unittest.TestCase):
    """The premise of the stability check, measured against real git.

    The mocked sweeps above cannot tell whether `tracked_content` actually
    reads the same digest either side of a `git commit`; that claim is the
    whole fix, so it is checked on a repository.
    """

    def setUp(self):
        import subprocess
        import tempfile
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = self.tmp.name
        self.addCleanup(self.tmp.cleanup)

        def run(*args):
            return subprocess.run(["git"] + list(args), cwd=self.repo,
                                  capture_output=True, text=True, check=True)

        self.run = run
        run("init", "-q", "-b", "main")
        run("config", "user.email", "t@example.com")
        run("config", "user.name", "T")
        run("config", "commit.gpgsign", "false")  # the signing helper is not here
        self.write("kept.txt", "one\n")
        run("add", "-A")
        run("commit", "-qm", "first")

    def write(self, name, text):
        with open(os.path.join(self.repo, name), "w", encoding="utf-8") as f:
            f.write(text)

    def digest(self):
        content = runner.tracked_content(cwd=self.repo)
        self.assertIsNotNone(content)
        return content

    def test_committing_what_the_worktree_already_held_changes_nothing(self):
        self.write("kept.txt", "two\n")
        self.write("new.txt", "fresh\n")
        self.run("add", "-A")
        staged = self.digest()
        self.run("commit", "-qm", "the run record")
        self.assertEqual(staged, self.digest(),
                         "a commit of files already in the worktree read as "
                         "the tree moving, which voided eleven runs' sweeps")

    def fingerprint(self, untracked=False):
        content = self.digest()
        loose = runner.untracked_content(cwd=self.repo) if untracked else {}
        return runner.Fingerprint("h", repr(sorted(content.items())), content, loose)

    def test_committing_a_file_that_was_untracked_is_not_drift(self):
        # 2026-11-14, two reports: a sweep voided five workflows because the
        # run committed a new post it had written (untracked -> tracked) while
        # the sweep ran; no byte any step read had changed.
        self.write("post.md", "new post\n")
        before = self.fingerprint(untracked=True)
        self.assertIn("post.md", before.untracked)
        self.run("add", "post.md")
        self.run("commit", "-qm", "the post")
        after = self.fingerprint()
        self.assertNotEqual(before.content, after.content)
        self.assertIsNone(runner.checkout_drift(before, after))

    def test_a_new_file_with_other_bytes_than_the_untracked_one_is_drift(self):
        self.write("post.md", "draft\n")
        before = self.fingerprint(untracked=True)
        self.write("post.md", "rewritten\n")
        self.run("add", "post.md")
        self.run("commit", "-qm", "the post")
        self.assertIn("post.md", runner.checkout_drift(before, self.fingerprint()))

    def test_a_file_that_appears_from_nowhere_is_still_drift(self):
        # A checkout or merge adding a file the worktree never held.
        before = self.fingerprint(untracked=True)
        self.write("theirs.md", "from a branch\n")
        self.run("add", "theirs.md")
        self.run("commit", "-qm", "theirs")
        self.assertIn("theirs.md", runner.checkout_drift(before, self.fingerprint()))

    def test_a_file_written_mid_sweep_says_when_to_write_it(self):
        # 2026-11-18: a run record created after the sweep started, then
        # committed, voided three workflows; the hand-off note had said
        # committing written files was fine.
        before = self.fingerprint(untracked=True)
        self.write("record.json", "{}\n")
        self.run("add", "record.json")
        self.run("commit", "-qm", "the record")
        drift = runner.checkout_drift(before, self.fingerprint())
        self.assertIn("record.json", drift)
        self.assertIn("before starting a sweep", drift)

    def test_an_edit_of_a_file_that_existed_gets_no_written_hint(self):
        before = self.fingerprint(untracked=True)
        self.write("kept.txt", "edited\n")
        drift = runner.checkout_drift(before, self.fingerprint())
        self.assertIn("kept.txt", drift)
        self.assertNotIn("before starting a sweep", drift)

    def test_an_edit_changes_the_path_it_touched(self):
        before = self.digest()
        self.write("kept.txt", "edited\n")
        after = self.digest()
        self.assertNotEqual(before["kept.txt"], after["kept.txt"])
        self.assertEqual(runner.moved_paths(
            runner.Fingerprint("a", "1", before),
            runner.Fingerprint("a", "2", after)), "kept.txt")

    def test_a_deleted_tracked_file_is_marked_gone(self):
        os.remove(os.path.join(self.repo, "kept.txt"))
        self.assertEqual(self.digest()["kept.txt"], runner.GONE)

    def test_a_checkout_of_another_branch_still_moves_the_tree(self):
        # The 2026-09-11 incident: the shape the check exists for must stay caught.
        before = self.digest()
        self.run("checkout", "-q", "-b", "other")
        self.write("kept.txt", "theirs\n")
        self.run("commit", "-qam", "theirs")
        self.assertNotEqual(before, self.digest())

    def test_batching_many_dirty_files_hashes_every_one(self):
        for i in range(7):
            self.write(f"f{i}.txt", "x\n")
        self.run("add", "-A")
        self.run("commit", "-qm", "seven")
        for i in range(7):
            self.write(f"f{i}.txt", f"changed {i}\n")
        content = runner.tracked_content(cwd=self.repo, chunk=2)
        ids = [content[f"f{i}.txt"] for i in range(7)]
        self.assertEqual(len(set(ids)), 7, ids)
        self.assertEqual(content, runner.tracked_content(cwd=self.repo))

    def test_git_that_cannot_answer_reads_as_unmeasurable(self):
        empty = tempfile.mkdtemp()
        self.addCleanup(lambda: shutil.rmtree(empty, ignore_errors=True))
        self.assertIsNone(runner.tracked_content(cwd=empty))


class ChangedPaths(unittest.TestCase):
    """The diff starts where the branch left its base, not at the base's tip."""

    def setUp(self):
        import subprocess
        import tempfile
        self.repo = tempfile.mkdtemp(prefix="changed-paths-")
        self.sh = lambda *a: subprocess.run(
            ["git", *a], cwd=self.repo, check=True, capture_output=True, text=True)
        self.sh("init", "-q", "-b", "main")
        self.sh("config", "user.email", "t@example.invalid")
        self.sh("config", "user.name", "t")
        self.commit("base.txt")

    def tearDown(self):
        import shutil
        shutil.rmtree(self.repo, ignore_errors=True)

    def commit(self, name):
        with open(os.path.join(self.repo, name), "w") as fh:
            fh.write(name)
        self.sh("add", name)
        self.sh("commit", "-q", "-m", name)

    def test_commits_landed_on_the_base_after_the_branch_left_are_not_changes(self):
        self.sh("checkout", "-q", "-b", "work")
        self.commit("mine.txt")
        self.sh("checkout", "-q", "main")
        self.commit("someone-else.txt")
        self.sh("checkout", "-q", "work")
        self.assertEqual(runner.changed_paths("main", repo=self.repo), ["mine.txt"])

    def test_uncommitted_work_is_counted(self):
        self.sh("checkout", "-q", "-b", "work")
        with open(os.path.join(self.repo, "base.txt"), "w") as fh:
            fh.write("edited")
        self.assertEqual(runner.changed_paths("main", repo=self.repo), ["base.txt"])

    def test_a_new_file_not_yet_added_is_counted_and_an_ignored_one_is_not(self):
        self.sh("checkout", "-q", "-b", "work")
        for name, text in (("new-post.md", "post"), (".gitignore", "*.log\n"),
                           ("scratch.log", "noise")):
            with open(os.path.join(self.repo, name), "w") as fh:
                fh.write(text)
        self.assertEqual(sorted(runner.changed_paths("main", repo=self.repo)),
                         [".gitignore", "new-post.md"])

    def test_no_shared_commit_stops_instead_of_diffing_everything(self):
        self.sh("checkout", "-q", "--orphan", "other")
        self.commit("unrelated.txt")
        with self.assertRaises(SystemExit) as caught:
            runner.changed_paths("main", repo=self.repo)
        self.assertIn("share no commit", str(caught.exception))
        self.assertIn("git fetch", str(caught.exception))

    def test_a_shallow_remote_base_is_fetched_until_it_meets_head(self):
        import subprocess
        import tempfile
        upstream = self.repo
        self.commit("b.txt")
        clone = tempfile.mkdtemp(prefix="changed-paths-clone-")
        self.addCleanup(__import__("shutil").rmtree, clone, True)
        run = lambda *a: subprocess.run(["git", *a], cwd=clone, check=True,
                                        capture_output=True, text=True)
        subprocess.run(["git", "clone", "-q", "--depth=1", f"file://{upstream}",
                        clone], check=True, capture_output=True)
        run("config", "user.email", "t@example.invalid")
        run("config", "user.name", "t")
        run("checkout", "-q", "-b", "work")
        with open(os.path.join(clone, "mine.txt"), "w") as fh:
            fh.write("mine")
        run("add", "mine.txt")
        run("commit", "-q", "-m", "mine")
        self.commit("later.txt")          # main moves on upstream
        run("fetch", "-q", "--depth=1", "origin", "main")
        self.assertNotEqual(subprocess.run(
            ["git", "merge-base", "origin/main", "HEAD"], cwd=clone,
            capture_output=True).returncode, 0)
        self.assertEqual(runner.changed_paths("origin/main", repo=clone),
                         ["mine.txt"])

    def test_a_stale_remote_base_is_refreshed_so_mains_commits_are_not_mine(self):
        # A cloud clone's origin/main can sit behind the commit the session
        # branch was cut from (2026-11-24: 9 commits, einvoice-preflight swept).
        import subprocess
        import tempfile
        upstream = self.repo
        clone = tempfile.mkdtemp(prefix="changed-paths-stale-")
        self.addCleanup(__import__("shutil").rmtree, clone, True)
        run = lambda *a: subprocess.run(["git", *a], cwd=clone, check=True,
                                        capture_output=True, text=True).stdout.strip()
        subprocess.run(["git", "clone", "-q", f"file://{upstream}", clone],
                       check=True, capture_output=True)
        run("config", "user.email", "t@example.invalid")
        run("config", "user.name", "t")
        stale = run("rev-parse", "origin/main")
        self.commit("someone-elses-pr.txt")       # lands on main upstream
        run("fetch", "-q", "origin", "main")
        run("checkout", "-q", "-b", "work", "origin/main")   # branch cut from the newer main
        run("update-ref", "refs/remotes/origin/main", stale)  # ...but the ref is stale
        with open(os.path.join(clone, "mine.txt"), "w") as fh:
            fh.write("mine")
        with mock.patch.dict(os.environ, {"RWL_NO_FETCH": "1"}):
            self.assertEqual(sorted(runner.changed_paths("origin/main", repo=clone)),
                             ["mine.txt", "someone-elses-pr.txt"])  # the old fault
        with mock.patch.dict(os.environ, {}, clear=False) as env:
            env.pop("RWL_NO_FETCH", None)
            self.assertEqual(runner.changed_paths("origin/main", repo=clone), ["mine.txt"])

    def test_a_missing_base_says_to_fetch_it(self):
        with self.assertRaises(SystemExit) as caught:
            runner.changed_paths("origin/nope", repo=self.repo)
        self.assertIn("no ref", str(caught.exception))


class BudgetHintTest(unittest.TestCase):
    """--for-changes warns before a selection can outrun a 600 s tool call."""

    def test_large_selection_warns(self):
        hint = runner.budget_hint(13, 300, listing=False)
        self.assertIn("65 min", hint)
        self.assertIn("background", hint)

    def test_small_selection_or_listing_is_quiet(self):
        self.assertIsNone(runner.budget_hint(2, 300, listing=False))
        self.assertIsNone(runner.budget_hint(13, 300, listing=True))
        self.assertIsNone(runner.budget_hint(13, 0, listing=False))


class LocalCostHint(unittest.TestCase):
    """A sweep names its measured local cost, so a run can wait for CI instead."""

    def test_long_selection_names_cost_and_ci(self):
        hint = runner.local_cost_hint(
            ["priv-portfolio-pages.yml", "portfolio-validate.yml", "doc-refs-ci.yml"], listing=False)
        self.assertIn("about 12 min", hint)
        self.assertIn("priv-portfolio-pages.yml ~8 min", hint)
        self.assertIn("ci_starvation.py", hint)

    def test_short_selection_unknown_or_listing_is_quiet(self):
        self.assertIsNone(runner.local_cost_hint(["pages.yml", "doc-refs-ci.yml"], listing=False))
        self.assertIsNone(runner.local_cost_hint(["no-such.yml"], listing=False))
        self.assertIsNone(runner.local_cost_hint(["priv-portfolio-pages.yml"], listing=True))

    def test_table_names_real_workflows(self):
        wf = os.path.join(runner.REPO, ".github", "workflows")
        for name in runner.MEASURED_LOCAL_S:
            self.assertTrue(os.path.isfile(os.path.join(wf, name)), name)


class Handoff(unittest.TestCase):
    """A long run under an agent harness detaches instead of being cut off."""

    # The long-run tests' children wait for a file the fake nap writes,
    # instead of sleeping a fixed 5 s and 1.5 s: the fake clock already
    # passes the window on the first poll, so the note is printed while the
    # child is certainly still running, and the child ends on the next nap.
    # Same assertions; 6.8 s of the suite's 22 s was those sleeps
    # (docs/history/ci-perf-2026-11-26-workflow-runner-test-waits.md).
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)

    @staticmethod
    def release(path):
        open(path, "w").close()
        time.sleep(0.02)


    def test_only_an_agent_harness_without_a_terminal_hands_off(self):
        agent = {"CLAUDECODE": "1"}
        no_tty = lambda: False
        self.assertTrue(runner.wants_handoff(["--for-changes"], agent, no_tty))
        self.assertFalse(runner.wants_handoff(["--for-changes"], {}, no_tty))
        self.assertFalse(runner.wants_handoff(["--for-changes"], agent, lambda: True))
        self.assertFalse(runner.wants_handoff(["--for-changes", "--foreground"],
                                              agent, no_tty))
        self.assertFalse(runner.wants_handoff(["--list"], agent, no_tty))
        self.assertFalse(runner.wants_handoff(["--for-changes", "--dry-run"], agent, no_tty))
        child = dict(agent, **{runner.CHILD_ENV: "1"})
        self.assertFalse(runner.wants_handoff(["--tree"], child, no_tty))

    def test_a_short_run_reads_as_before_with_its_exit_code(self):
        out = io.StringIO()
        code = runner.handoff([], window=60, out=out, nap=lambda _s: None)
        self.assertEqual(code, 2)
        self.assertIn("name a workflow", out.getvalue())
        self.assertNotIn(runner.DONE_PREFIX, out.getvalue())

    def test_a_long_run_prints_its_log_and_how_to_wait(self):
        out = io.StringIO()
        go = os.path.join(self.tmp, "go")
        cmd = [sys.executable, "-c",
               "import os, sys, time; print('started', flush=True)\n"
               "while not os.path.exists(sys.argv[1]): time.sleep(0.01)\n"
               f"print('{runner.DONE_PREFIX}0')", go]
        ticks = iter(range(1000))
        code = runner.handoff([], window=1, out=out, clock=lambda: next(ticks),
                              nap=lambda _s: self.release(go), cmd=cmd)
        text = out.getvalue()
        self.assertIn("[handed off]", text)
        self.assertEqual(text.count("[handed off]"), 1)
        log = text.split("Log: ", 1)[1].split()[0]
        self.assertTrue(os.path.isfile(log))
        self.assertIn("wait_for.py " + log, text)
        # Editing mid-sweep voided eleven runs' verdicts: say so while it runs,
        # and say that committing (which they are told to do) is not an edit.
        self.assertIn("do not change tracked files", text)
        self.assertIn("already written when this started is fine", text)
        self.assertIn("created since, such as a new run record, is an edit", text)
        self.assertIn("do not change tracked files in " + runner.REPO, text)

    def test_the_note_names_the_checkout_a_repo_root_run_reads(self):
        # "here" left --repo-root runs unsure which checkout was off limits
        # (friction, two sessions on 2026-11-26).
        other = os.path.join(self.tmp, "private")
        self.assertEqual(runner.checkout_of(["x-ci", "--repo-root", other]), other)
        self.assertEqual(runner.checkout_of(["--repo-root=" + other, "x-ci"]), other)
        self.assertEqual(runner.checkout_of(["x-ci"]), runner.REPO)

    def test_a_long_run_still_ends_with_its_own_exit_code(self):
        # Exiting 3 at the window made a run_in_background call finish early,
        # before the verdict (friction, two sessions on 2026-11-26): the call
        # now keeps relaying and returns the child's code, after the note.
        out = io.StringIO()
        go = os.path.join(self.tmp, "go")
        cmd = [sys.executable, "-c",
               "import os, sys, time\n"
               "while not os.path.exists(sys.argv[1]): time.sleep(0.01)\n"
               "print('late line', flush=True); sys.exit(1)", go]
        ticks = iter(range(1000))
        code = runner.handoff([], window=1, out=out, clock=lambda: next(ticks),
                              nap=lambda _s: self.release(go), cmd=cmd)
        self.assertEqual(code, 1)
        text = out.getvalue()
        self.assertIn("[handed off]", text)
        self.assertLess(text.index("[handed off]"), text.index("late line"))

    def test_the_child_ends_with_a_line_wait_for_accepts(self):
        import wait_for
        self.assertTrue(wait_for.is_marker(runner.DONE_PREFIX + "1", "DONE"))


class FailureCauses(unittest.TestCase):
    """A failed suite's distinct errors, so "# fail 172" names its one cause."""

    TAP = [
        "not ok 1 - builds the writing index",
        "  ---",
        "  error: 'docs/posts/x.md: description is 208 characters; keep it to 160'",
        "  ...",
        "not ok 2 - lists every post",
        "  error: 'docs/posts/x.md: description is 208 characters; keep it to 160'",
        "not ok 3 - a block-form error",
        "  error: |-",
        "    Error: docs/posts/x.md: description is 208 characters; keep it to 160",
        "not ok 4 - an unrelated one",
        "  error: 'Expected values to be strictly equal'",
        "# fail 4",
    ]

    def test_node_tap_errors_are_grouped_most_frequent_first(self):
        self.assertEqual(runner.failure_causes(self.TAP), [
            (3, "docs/posts/x.md: description is 208 characters; keep it to 160"),
            (1, "Expected values to be strictly equal"),
        ])

    def test_pytest_summary_lines_are_read(self):
        lines = ["FAILED tests/test_a.py::test_x - AssertionError: 2 != 3",
                 "FAILED tests/test_a.py::test_y - AssertionError: 2 != 3"]
        self.assertEqual(runner.failure_causes(lines), [(2, "2 != 3")])

    def test_output_without_either_gives_nothing(self):
        self.assertEqual(runner.failure_causes(["boom", "exit 1"]), [])

    def test_each_cause_names_the_first_test_that_hit_it(self):
        lines = ["    not ok 1 - inner adds",
                 "      ---",
                 f"      location: '{runner.REPO}/platform/pages/a.test.mjs:2:36'",
                 "      error: |-",
                 "        Expected values to be strictly equal:",
                 "not ok 1 - outer",
                 "  location: '/elsewhere/a.test.mjs:2:1'",
                 "  error: '1 subtest failed'",
                 "not ok 2 - second",
                 "  error: |-",
                 "    Expected values to be strictly equal:"]
        # The parent's "1 subtest failed" repeats its child; it is no cause.
        self.assertEqual(runner.failure_causes(lines),
                         [(2, "Expected values to be strictly equal:")])
        self.assertEqual(runner.failure_sites(lines), {
            "Expected values to be strictly equal:":
                "inner adds (platform/pages/a.test.mjs:2:36)"})
        pytest = ["FAILED tests/test_a.py::test_x - AssertionError: 2 != 3"]
        self.assertEqual(runner.failure_sites(pytest),
                         {"2 != 3": "tests/test_a.py::test_x"})

    def test_report_prints_the_cause_above_the_tail(self):
        step = runner.Step("test", "Test the site builder", "node --test", ".")
        step.status, step.reason = "failed", "exit 1"
        step.causes = runner.failure_causes(self.TAP)
        step.sites = runner.failure_sites(self.TAP)
        step.tail = ["# fail 4"]
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            runner.report("priv-portfolio-pages.yml", [step], [], False)
        text = out.getvalue()
        self.assertIn("4 error(s), 2 distinct", text)
        self.assertIn("first in: builds the writing index", text)
        self.assertLess(text.index("3 x docs/posts/x.md"), text.index("# fail 4"))

    def test_named_paths_reads_relative_and_absolute_paths(self):
        lines = ["FAIL: 1 problem(s); first: docs/posts/2026-11-16-x.md: description",
                 f"    at {runner.REPO}/platform/pages/writing.mjs:389:11",
                 "see ./ventures/a/README.md, version 1.2"]
        self.assertTrue({"docs/posts/2026-11-16-x.md", "platform/pages/writing.mjs",
                         "ventures/a/README.md"} <= runner.named_paths(lines))

    def test_a_bare_name_matches_only_when_the_diff_has_one_such_file(self):
        step = runner.Step("j", "s", "true", ".")
        step.status, step.paths = "failed", {"2026-11-16-x.md", "README.md"}
        post = "docs/posts/2026-11-16-x.md"
        pairs = [("a.yml", step), ("b.yml", step)]
        self.assertEqual([p for p, _ in runner.shared_changed_paths(
            pairs, [post, "ventures/a/README.md", "ventures/b/README.md"])], [post])

    def test_a_bare_name_many_tracked_files_share_names_none_of_them(self):
        step = runner.Step("j", "s", "true", ".")
        step.status, step.paths = "failed", {"2026-11-16-x.md", "index.html"}
        post, page = "docs/posts/2026-11-16-x.md", "ventures/a/site/index.html"
        pairs = [("a.yml", step), ("b.yml", step)]
        self.assertEqual([p for p, _ in runner.shared_changed_paths(
            pairs, [post, page], tree_counts={"index.html": 412})], [post])
        # Named in full, the page still counts.
        step.paths = {page}
        self.assertEqual([p for p, _ in runner.shared_changed_paths(
            pairs, [post, page], tree_counts={"index.html": 412})], [page])

    def test_a_changed_path_two_failed_steps_name_is_shared(self):
        def failed(job, paths):
            step = runner.Step(job, "s", "true", ".")
            step.status, step.paths = "failed", set(paths)
            return step
        post = "docs/posts/2026-11-16-x.md"
        pairs = [("posts.yml", failed("check", [post])),
                 ("priv-portfolio-pages.yml", failed("build", [post, "platform/pages/writing.mjs"])),
                 ("other.yml", failed("t", ["platform/pages/writing.mjs"]))]
        # writing.mjs is named twice but is not in the diff: not a cause.
        self.assertEqual(runner.shared_changed_paths(pairs, [post]), [
            (post, ["posts.yml / check / s", "priv-portfolio-pages.yml / build / s"])])
        self.assertEqual(runner.shared_changed_paths(pairs[:1], [post]), [])

    def test_sweep_names_the_changed_file_failed_workflows_share(self):
        post = "docs/posts/2026-11-16-x.md"
        bad = f"echo '{post}: description is 167 characters' >&2; exit 1"
        wfs = [(n, {"jobs": {"j": {"steps": [{"run": bad}]}}}, {"j"})
               for n in ("a.yml", "b.yml")]
        out = io.StringIO()
        with fixed_fingerprint(), contextlib.redirect_stdout(out):
            code = runner._run_selected(
                argparse.Namespace(list=False, timeout=30), wfs, [],
                changed=[post, "ventures/z/x.py"])
        self.assertEqual(code, 1)
        self.assertIn(f"COMMON CAUSE: {post}, in your diff, is named by 2 of 2",
                      out.getvalue())

    def test_a_real_failing_node_test_is_digested(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "a.test.mjs")
            with open(path, "w") as fh:
                fh.write("import test from 'node:test';\n"
                         "for (const n of [1, 2]) test(`t${n}`, () => { "
                         "throw new Error('one shared cause'); });\n")
            step = runner.Step("j", "s", f"node --test {path}", ".")
            runner.execute(step, 60)
        self.assertEqual(step.status, "failed")
        self.assertEqual(step.causes, [(2, "one shared cause")])
        self.assertTrue(step.sites["one shared cause"].startswith(f"t1 ({path}:2:"))


class PinnedTools(unittest.TestCase):
    """A step calling a pip-pinned tool runs the pinned version (see PIN)."""

    def steps(self):
        a = runner.Step("lint", "a", "pip install ruff==0.15.8 mypy==1.19.1", ".")
        b = runner.Step("lint", "b", "ruff check .", ".")
        c = runner.Step("test", "c", "ruff check .", ".")
        d = runner.Step("lint", "d", "PYTHONPATH=src mypy && echo ok", ".")
        return a, b, c, d

    def test_pins_reach_later_steps_of_the_same_job_only(self):
        a, b, c, d = self.steps()
        pins = runner.job_pins([a, b, c, d])
        self.assertEqual(pins[a], ({}, []))
        self.assertEqual(pins[b], ({"ruff": "0.15.8", "mypy": "1.19.1"},
                                   ["ruff==0.15.8", "mypy==1.19.1"]))
        self.assertEqual(pins[c], ({}, []))

    def test_install_args_keep_unpinned_and_requirement_files(self):
        s = runner.Step("python", "i", "pip install -q -r tests/requirements.txt "
                        "pyflakes ruff==0.15.8 types-PyYAML && echo done", "ventures/x")
        self.assertEqual(runner.install_args(s), [
            "-r", os.path.join(runner.REPO, "ventures/x", "tests/requirements.txt"),
            "pyflakes", "ruff==0.15.8", "types-PyYAML"])
        m = runner.Step("python", "m", "mypy", ".")
        self.assertEqual(runner.job_pins([s, m])[m][0], {"ruff": "0.15.8"})

    def test_called_tools_needs_a_command_position(self):
        pins = {"ruff": "1", "mypy": "2"}
        self.assertEqual(runner.called_tools("ruff check .", pins), ["ruff"])
        self.assertEqual(runner.called_tools("PYTHONPATH=src mypy", pins), ["mypy"])
        self.assertEqual(runner.called_tools("echo ruff-report.txt", pins), [])
        self.assertEqual(runner.called_tools("cat x && mypy", pins), ["mypy"])

    def test_tool_comes_from_the_pin_venv(self):
        with tempfile.TemporaryDirectory() as d:
            exe = os.path.join(d, "ruff")
            with open(exe, "w") as f:
                f.write("#!/bin/sh\necho pinned\n")
            os.chmod(exe, 0o755)
            _, b, _, _ = self.steps()
            runner.pin_tools(b, ({"ruff": "0.15.8"}, ["ruff==0.15.8"]), venv_for=lambda i: d,
                             path_env="/usr/bin")
            shim = b.env["PATH"].split(os.pathsep)[0]
            self.assertEqual(os.path.realpath(os.path.join(shim, "ruff")), exe)
            self.assertEqual(b.env["PATH"].split(os.pathsep)[1:], ["/usr/bin"])
            self.assertIn("ruff 0.15.8", b.pinned[0])
            self.assertIsNone(b.pin_miss)

    def test_no_venv_and_another_version_is_a_miss(self):
        with tempfile.TemporaryDirectory() as d:
            exe = os.path.join(d, "ruff")
            with open(exe, "w") as f:
                f.write("#!/bin/sh\n")
            os.chmod(exe, 0o755)
            _, b, _, _ = self.steps()
            runner.pin_tools(b, ({"ruff": "0.15.8"}, []), venv_for=lambda i: None,
                             version_of=lambda p: "ruff 0.16.9", path_env=d)
            self.assertEqual(b.pin_miss, ("ruff", "0.15.8", "ruff 0.16.9"))
            self.assertNotIn("PATH", b.env)
            # The matching version on PATH is no miss.
            _, b2, _, _ = self.steps()
            runner.pin_tools(b2, ({"ruff": "0.15.8"}, []), venv_for=lambda i: None,
                             version_of=lambda p: "ruff 0.15.8", path_env=d)
            self.assertIsNone(b2.pin_miss)

    def test_a_failure_under_a_missed_pin_is_unrun(self):
        _, b, _, _ = self.steps()
        b.run = "false"
        b.pin_miss = ("ruff", "0.15.8", "ruff 0.16.9")
        ok = runner.Step("lint", "ok", "true", ".")
        with contextlib.redirect_stdout(io.StringIO()):
            runner.run_steps([ok, b], timeout=30)
        self.assertEqual(b.status, "unrun")
        self.assertEqual(b.missing_kind, "version")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = runner.report("w.yml", [ok, b], [], False)
        self.assertEqual(code, 0)
        self.assertIn("pip install ruff==0.15.8", out.getvalue())
        self.assertIn("Not a green check", out.getvalue())


class PickSteps(unittest.TestCase):
    """--step runs one step of a named workflow, and says what it left out."""

    def test_matches_label_case_insensitively_and_lists_the_rest(self):
        a = runner.Step("validate", "Supersede check", "true", ".")
        b = runner.Step("validate", "Build", "true", ".")
        picked, rest = runner.pick_steps([a, b], "supersede")
        self.assertEqual(picked, [a])
        self.assertEqual(rest, ["validate / Build"])

    def test_step_needs_exactly_one_workflow(self):
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            self.assertEqual(runner.main(["--for-changes", "--step", "x"]), 2)
            self.assertEqual(runner.main(["a", "b", "--step", "x"]), 2)
        self.assertIn("--step needs exactly one workflow", err.getvalue())

    def test_list_with_step_shows_only_the_picked_step(self):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            self.assertEqual(runner.main(
                ["portfolio-validate", "--list", "--step", "zzz-none"]), 2)
            self.assertEqual(runner.main(
                ["portfolio-validate", "--list", "--step", "supersede"]), 0)
        self.assertIn("matches --step 'zzz-none'", err.getvalue())
        runs = [l for l in out.getvalue().splitlines() if l.startswith("  [run")]
        self.assertTrue(runs)
        self.assertTrue(all("upersede" in l for l in runs), runs)
        self.assertIn("not selected by --step", out.getvalue())


class ResearchTests(unittest.TestCase):
    """--for-changes runs the diff's research projects' own suites."""

    def setUp(self):
        self.repo = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.repo, True)
        os.makedirs(os.path.join(self.repo, "platform", "ci"))
        for d in ("research/a/tests", "research/b", "research/_shared/tests"):
            os.makedirs(os.path.join(self.repo, d))
        with open(os.path.join(self.repo, "platform", "ci", "run_research_tests.py"), "w") as f:
            f.write("import sys\nprint(' '.join(sys.argv[1:]))\nsys.exit(1)\n")

    def test_only_projects_with_tests_are_run(self):
        calls = []
        real = subprocess.run

        def spy(cmd, **kw):
            calls.append(cmd)
            return real(cmd, **kw)
        with mock.patch.object(runner.subprocess, "run", spy), \
                contextlib.redirect_stdout(io.StringIO()):
            rc = runner.research_tests(["research/a/x.py", "research/b/y.py",
                                        "research/_shared/z.py", "README.md"], repo=self.repo)
        self.assertEqual(rc, 1)
        self.assertEqual(calls[-1][2:], ["research/a"])

    def test_no_research_diff_runs_nothing(self):
        self.assertEqual(runner.research_tests(["docs/posts/x.md"], repo=self.repo), 0)


class QualityTouchedNote(unittest.TestCase):
    """--for-changes names open quality defects in the subjects the diff touches."""

    def setUp(self):
        self.repo = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.repo, True)
        d = os.path.join(self.repo, "portfolio", "quality", "audits")
        os.makedirs(d)
        with open(os.path.join(d, "2026-11-20-widget.json"), "w") as f:
            json.dump({"date": "2026-11-20", "subject": "ventures/widget", "fix_prs": [],
                       "defects": [{"severity": "medium", "what": "rounds the wrong way"}]}, f)

    def test_note_names_the_defect(self):
        note = runner.quality_touched_note(["ventures/widget/calc.mjs"], repo=self.repo)
        self.assertIn("2026-11-20-widget.json#0", note)
        self.assertEqual(runner.quality_touched_note(["README.md"], repo=self.repo), "")

    def test_errors_are_silent(self):
        with open(os.path.join(self.repo, "portfolio", "quality", "audits", "bad.json"), "w") as f:
            f.write("{")
        self.assertEqual(runner.quality_touched_note(["ventures/widget/x"], repo=self.repo), "")


class PostPrecheck(unittest.TestCase):
    """A diff's post over a front-matter cap stops --for-changes before the sweep."""

    def setUp(self):
        self.repo = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.repo, True)
        os.makedirs(os.path.join(self.repo, "platform", "ci"))
        os.makedirs(os.path.join(self.repo, "docs", "posts"))
        shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                 "check_post_frontmatter.py"),
                    os.path.join(self.repo, "platform", "ci"))

    def post(self, description):
        path = "docs/posts/2026-11-01-a-post.md"
        with open(os.path.join(self.repo, path), "w") as f:
            f.write(f"---\ntitle: A post\ndate: 2026-11-01\n"
                    f"description: {description}\ntags: [process]\n---\n\nBody.\n")
        return path

    def test_an_over_long_description_fails_and_names_the_post(self):
        path = self.post("x" * 170)
        failed, out = runner.post_precheck([path, "README.md"], repo=self.repo)
        self.assertTrue(failed)
        self.assertIn("2026-11-01-a-post.md", out)

    def test_a_clean_post_and_a_postless_diff_pass(self):
        path = self.post("A description that is long enough to pass the minimum "
                         "the checker asks for and well under the cap.")
        self.assertEqual(runner.post_precheck([path], repo=self.repo), (False, ""))
        self.assertEqual(runner.post_precheck(["README.md"], repo=self.repo), (False, ""))

    def test_deleted_and_nested_paths_are_not_posts(self):
        self.assertEqual(runner.changed_posts(
            ["docs/posts/gone.md", "docs/posts/sub/x.md"], repo=self.repo), [])

    def _sweep(self, rc=0, **kw):
        args = argparse.Namespace(for_changes="origin/main", list=False, workflow_timeout=0,
                                  no_post_check=True, no_browser_sweeps=True,
                                  no_research_tests=True, **kw)
        out = io.StringIO()
        with mock.patch.object(runner, "changed_paths", return_value=["prompts/runs/r.json"]), \
             mock.patch.object(runner, "blank_records", return_value=["prompts/runs/r.json"]), \
             mock.patch.object(runner, "pick_workflows", return_value=([], [])) as pick, \
             mock.patch.object(runner, "_run_selected", return_value=rc), \
             contextlib.redirect_stdout(out):
            code = runner.run_for_changes(args)
        return code, out.getvalue(), pick

    def test_a_blank_record_is_named_and_the_sweep_goes_on(self):
        code, out, pick = self._sweep()
        self.assertEqual(code, 0)
        self.assertIn("prompts/runs/r.json still have outcome null", out)
        self.assertIn("expected", out)
        self.assertNotIn("otherwise green", out)  # green sweep: no end note
        pick.assert_called_once()

    def test_a_red_sweep_repeats_which_failure_is_expected(self):
        code, out, _ = self._sweep(rc=1)
        self.assertEqual(code, 1)
        self.assertIn("otherwise green", out)
        self.assertIn("promptctl.py validate", out)

    def test_no_record_check_silences_the_notes(self):
        code, out, pick = self._sweep(rc=1, no_record_check=True)
        self.assertEqual(code, 1)
        self.assertNotIn("outcome null", out)
        pick.assert_called_once()


class StartNote(unittest.TestCase):
    """The sweep says what it reads and what voids it before it starts."""

    def test_names_the_checkout_and_the_rule(self):
        note = runner.start_note("/work/repo", 3)
        self.assertIn("3 workflow(s) over /work/repo", note)
        self.assertIn("voids the later verdicts", note)
        self.assertNotIn("untracked", note)

    def test_counts_untracked_files(self):
        fp = runner.Fingerprint("h", "d", {}, {"new.sql": "b1", "x.md": "b2"})
        self.assertIn("2 untracked file(s)", runner.start_note("/r", 1, fp))


class DeferHeavyOnProse(unittest.TestCase):
    """A content-only diff leaves the measured-heavy workflows to the PR's CI."""

    SEL = [("priv-portfolio-pages.yml", {}, {"test"}), ("portfolio-validate.yml", {}, {"v"}),
           ("pages.yml", {}, {"b"})]

    def args(self, **kw):
        base = dict(full=False, only=None, list=False)
        base.update(kw)
        return argparse.Namespace(**base)

    def test_prose_diff_defers_the_heavy_two(self):
        kept, deferred = runner.defer_heavy(self.SEL, ["docs/posts/p.md", "x/notes.txt"], self.args())
        self.assertEqual([s[0] for s in kept], ["pages.yml"])
        self.assertEqual(deferred, ["priv-portfolio-pages.yml", "portfolio-validate.yml"])

    def test_story_and_research_diffs_are_content(self):
        # The diffs of PRs 18277 (a story) and 18270 (a research milestone):
        # page, feeds and code beside the prose, plus the run record.
        for changed in (["docs/posts/p.md", "prompts/runs/2026-11-22-session_x.json",
                         "ventures/hearth-and-horizon/four-of-the-six.html",
                         "ventures/hearth-and-horizon/feed.xml"],
                        ["docs/posts/p.md", "research/README.md",
                         "research/capture-sync/src/capture_sync/track.py",
                         "research/capture-sync/experiments/tracker/gated_oos.png"]):
            kept, deferred = runner.defer_heavy(self.SEL, changed, self.args())
            self.assertEqual(deferred, ["priv-portfolio-pages.yml", "portfolio-validate.yml"], changed)

    def test_tooling_and_root_files_are_not_content(self):
        for path in ("platform/ci/x.py", "portfolio/router/allocate.py",
                     ".github/workflows/a.yml", "prompts/promptctl.py",
                     "research/_homepage/build.mjs", "research/_shared/cite_check.py",
                     "package.json"):
            self.assertFalse(runner.is_content(path), path)
        for path in ("prompts/runs/r.json", "portfolio/flagships.yaml", "CLAUDE.md", "docs/posts/p.md",
                     "ventures/a/index.html", "research/x/run.py"):
            self.assertTrue(runner.is_content(path), path)

    def test_code_full_only_or_listing_keeps_everything(self):
        for changed, kw in ((["docs/posts/p.md", "platform/pages/build.mjs"], {}),
                            (["docs/posts/p.md"], {"full": True}),
                            (["docs/posts/p.md"], {"only": "portfolio-pages"}),
                            (["docs/posts/p.md"], {"list": True}),
                            ([], {})):
            kept, deferred = runner.defer_heavy(self.SEL, changed, self.args(**kw))
            self.assertEqual((kept, deferred), (self.SEL, []), (changed, kw))

    def _sweep(self, selected, run_rc=0, page_rc=0, **kw):
        args = argparse.Namespace(for_changes="origin/main", list=False, workflow_timeout=0,
                                  no_post_check=True, no_browser_sweeps=True,
                                  no_research_tests=True, full=False, only=None, **kw)
        out = io.StringIO()
        with mock.patch.object(runner, "changed_paths", return_value=["docs/posts/p.md"]), \
             mock.patch.object(runner, "pick_workflows", return_value=(selected, [])), \
             mock.patch.object(runner, "uncommitted_note", return_value=None), \
             mock.patch.object(runner, "_run_selected", return_value=run_rc) as run, \
             mock.patch.object(runner, "page_checks", return_value=page_rc) as pages, \
             contextlib.redirect_stdout(out):
            code = runner.run_for_changes(args)
        self.pages = pages
        return code, out.getvalue(), run

    def test_deferred_portfolio_pages_still_runs_the_page_checks(self):
        # Five doc-friction reports, 2026-11-25 to 28: a venture page's long
        # meta description or stale llms.txt Answers passed the deferred sweep.
        code, _, _ = self._sweep(self.SEL)
        self.pages.assert_called_once()
        self.assertEqual(code, runner.NO_VERDICT)

    def test_a_page_check_failure_fails_the_sweep(self):
        code, _, _ = self._sweep(self.SEL, page_rc=1)
        self.assertEqual(code, 1)
        code, _, _ = self._sweep(self.SEL[:2], page_rc=1)
        self.assertEqual(code, 1)

    def test_page_checks_skip_when_flagged_or_pages_not_deferred(self):
        self._sweep(self.SEL, no_page_checks=True)
        self.pages.assert_not_called()
        self._sweep([("portfolio-validate.yml", {}, {"v"}), ("pages.yml", {}, {"b"})])
        self.pages.assert_not_called()

    def test_page_checks_leave_out_only_the_whole_site_builds(self):
        with tempfile.TemporaryDirectory() as d:
            pages = os.path.join(d, "platform", "pages")
            os.makedirs(pages)
            for name in ("build.test.mjs", "custom-domain.test.mjs", "a.test.mjs", "b.mjs"):
                open(os.path.join(pages, name), "w").close()
            done = subprocess.CompletedProcess([], 0, stdout="# pass 1\n# fail 0\n")
            with mock.patch.object(runner.subprocess, "run", return_value=done) as run, \
                 mock.patch.object(runner.shutil, "which", return_value="/usr/bin/node"), \
                 contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(runner.page_checks(d), 0)
            self.assertEqual(run.call_args[0][0], ["node", "--test", "a.test.mjs"])
            run.return_value = subprocess.CompletedProcess([], 1, stdout="not ok 1 - x\n")
            with mock.patch.object(runner.subprocess, "run", return_value=run.return_value), \
                 mock.patch.object(runner.shutil, "which", return_value="/usr/bin/node"), \
                 contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(runner.page_checks(d), 1)
            self.assertIn("not ok 1 - x", out.getvalue())

    def test_a_clean_deferred_sweep_is_no_verdict_and_says_why(self):
        code, out, run = self._sweep(self.SEL)
        self.assertEqual(code, runner.NO_VERDICT)
        self.assertEqual([s[0] for s in run.call_args[0][1]], ["pages.yml"])
        self.assertIn("deferred to the pull request's CI", out)
        self.assertIn("--full", out)

    def test_a_failure_stays_a_failure(self):
        code, _, _ = self._sweep(self.SEL, run_rc=1)
        self.assertEqual(code, 1)

    def test_only_heavy_selected_runs_nothing_and_is_no_verdict(self):
        code, out, run = self._sweep(self.SEL[:2])
        self.assertEqual(code, runner.NO_VERDICT)
        run.assert_not_called()
        self.assertNotIn("Nothing was selected", out)


class DeferredPageChecks(unittest.TestCase):
    """Deferring priv-portfolio-pages still runs its cheap page checks on a page diff."""

    def _repo(self, body):
        root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, root)
        os.makedirs(os.path.join(root, "platform", "ci"))
        os.makedirs(os.path.join(root, "platform", "pages"))
        with open(os.path.join(root, "platform", "pages", "description-length.test.mjs"), "w") as f:
            f.write("import test from 'node:test';\nimport assert from 'node:assert';\n"
                    f"test('cap', () => {{ {body} }});\n")
        return root

    def _run(self, changed, root):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = runner.deferred_page_checks(changed, repo=root)
        return code, out.getvalue()

    @unittest.skipUnless(shutil.which("node"), "needs node")
    def test_a_failing_page_check_fails_the_sweep(self):
        root = self._repo("assert.ok(false, 'description over 160');")
        code, out = self._run(["ventures/x/index.html", "prompts/runs/r.json"], root)
        self.assertNotEqual(code, 0)
        self.assertIn("FAILED: site page checks", out)

    @unittest.skipUnless(shutil.which("node"), "needs node")
    def test_a_passing_page_check_is_ok(self):
        code, out = self._run(["ventures/x/style.css"], self._repo("assert.ok(true);"))
        self.assertEqual(code, 0)
        self.assertIn("ok: site page checks", out)

    def test_a_diff_without_pages_runs_nothing(self):
        root = self._repo("assert.ok(false);")
        code, out = self._run(["docs/posts/p.md", "prompts/runs/r.json", "ventures/x/a.py"], root)
        self.assertEqual((code, out), (0, ""))

    def _sweep(self, changed, page_rc, **kw):
        # page_checks is stubbed: left real, it ran every platform/pages test
        # file inside this unit test (76 of the suite's 93 s, 2026-11-29).
        args = argparse.Namespace(for_changes="origin/main", list=False, workflow_timeout=0,
                                  no_post_check=True, no_browser_sweeps=True,
                                  no_research_tests=True, full=False, only=None, **kw)
        with mock.patch.object(runner, "changed_paths", return_value=changed), \
             mock.patch.object(runner, "pick_workflows",
                               return_value=(DeferHeavyOnProse.SEL, [])), \
             mock.patch.object(runner, "uncommitted_note", return_value=None), \
             mock.patch.object(runner, "_run_selected", return_value=0), \
             mock.patch.object(runner, "page_checks", return_value=page_rc) as wide, \
             mock.patch.object(runner, "deferred_page_checks", return_value=1) as pc, \
             contextlib.redirect_stdout(io.StringIO()):
            code = runner.run_for_changes(args)
        return code, wide, pc

    def test_the_sweep_calls_it_only_when_portfolio_pages_is_deferred(self):
        for changed, expect in ((["ventures/x/index.html"], True),
                                (["platform/pages/build.mjs"], False)):
            code, wide, pc = self._sweep(changed, 0, no_page_checks=True)
            wide.assert_not_called()
            self.assertEqual(pc.called, expect, changed)
            if expect:
                self.assertEqual(code, 1)

    def test_the_wide_page_checks_cover_it(self):
        # page_checks() runs a superset of PAGE_CHECKS; a verdict from it
        # (pass or fail) means the narrow slice would only repeat files.
        for page_rc in (0, 1):
            code, wide, pc = self._sweep(["ventures/x/index.html"], page_rc)
            wide.assert_called_once()
            pc.assert_not_called()
            self.assertEqual(code, runner.NO_VERDICT if page_rc == 0 else 1)
        # A timed-out wide run gave no verdict, so the narrow slice still runs.
        code, wide, pc = self._sweep(["ventures/x/index.html"], runner.NO_VERDICT)
        pc.assert_called_once()
        self.assertEqual(code, 1)

    def test_no_page_checks_file_is_left_out_of_the_wide_run(self):
        # The skip above is sound only while no PAGE_CHECKS file is one
        # page_checks() leaves out.
        from run_venture_tests import PAGE_CHECKS
        self.assertFalse(set(PAGE_CHECKS) & set(runner.PAGE_CHECK_SKIP))


class BrowserSweepPrecheck(unittest.TestCase):
    """A venture page the diff touches is swept in a browser before the workflows."""

    def _sweep(self, result, **kw):
        args = argparse.Namespace(for_changes="origin/main", list=False,
                                  workflow_timeout=0, no_post_check=True, **kw)
        out = io.StringIO()
        with mock.patch.object(runner, "changed_paths", return_value=["ventures/x/index.html"]), \
             mock.patch.object(runner, "browser_sweep_precheck", return_value=result) as pre, \
             mock.patch.object(runner, "pick_workflows", return_value=([], [])) as pick, \
             mock.patch.object(runner, "_run_selected", return_value=0), \
             contextlib.redirect_stdout(out):
            code = runner.run_for_changes(args)
        return code, out.getvalue(), pick, pre

    def test_a_hit_stops_before_selecting_workflows(self):
        code, out, pick, _ = self._sweep((1, "html_injection 1 hit(s)"))
        self.assertEqual(code, 1)
        self.assertIn("html_injection 1 hit", out)
        self.assertIn("--no-browser-sweeps", out)
        pick.assert_not_called()

    def test_no_playwright_notes_and_sweeps_on(self):
        code, out, pick, _ = self._sweep((2, "venture_sweeps: Playwright is not importable"))
        self.assertEqual(code, 0)
        self.assertIn("not importable", out)
        pick.assert_called_once()

    def test_the_flag_skips_it(self):
        code, _, pick, pre = self._sweep((1, "hit"), no_browser_sweeps=True)
        self.assertEqual(code, 0)
        pre.assert_not_called()
        pick.assert_called_once()

    def test_a_diff_without_venture_pages_runs_nothing(self):
        self.assertEqual(runner.browser_sweep_precheck(["docs/posts/p.md", "ventures/x/README.md"]),
                         (0, ""))


class UncommittedNote(unittest.TestCase):
    """--for-changes names uncommitted files a `"$BASE" HEAD` step cannot see."""

    def _repo(self, d):
        run = lambda *a: subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a],
                                        cwd=d, check=True, capture_output=True, text=True)
        os.makedirs(os.path.join(d, "ventures", "a"))
        with open(os.path.join(d, "ventures", "a", "x.mjs"), "w") as f:
            f.write("1\n")
        run("init", "-q")
        run("add", "-A")
        run("commit", "-qm", "base")
        return run

    def test_clean_tree_says_nothing(self):
        with tempfile.TemporaryDirectory() as d:
            self._repo(d)
            self.assertIsNone(runner.uncommitted_note(["ventures/a/x.mjs"], repo=d))

    def test_edited_and_untracked_files_are_named(self):
        with tempfile.TemporaryDirectory() as d:
            self._repo(d)
            with open(os.path.join(d, "ventures", "a", "x.mjs"), "w") as f:
                f.write("2\n")
            os.makedirs(os.path.join(d, "ventures", "b"))
            with open(os.path.join(d, "ventures", "b", "y.mjs"), "w") as f:
                f.write("3\n")
            note = runner.uncommitted_note(["ventures/a/x.mjs", "ventures/b/y.mjs", "docs/z.md"], repo=d)
            self.assertIn("2 changed file(s) are not committed", note)
            self.assertIn("ventures/a/x.mjs", note)
            self.assertIn("ventures/b/y.mjs", note)
            self.assertNotIn("docs/z.md", note)


class RepoRoot(unittest.TestCase):
    """--repo-root runs another checkout's named workflow (private-monorepo)."""

    def setUp(self):
        self.saved = (runner.REPO, runner.WORKFLOWS)
        self.addCleanup(self._restore)
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def _restore(self):
        runner.REPO, runner.WORKFLOWS = self.saved

    def _workflow(self):
        wf = os.path.join(self.tmp, ".github", "workflows")
        os.makedirs(wf)
        os.makedirs(os.path.join(self.tmp, "apps", "x"))
        with open(os.path.join(wf, "x-ci.yml"), "w") as fh:
            fh.write(textwrap.dedent("""\
                name: x-ci
                on: pull_request
                permissions: {contents: read}
                defaults: {run: {working-directory: apps/x}}
                jobs:
                  check:
                    runs-on: ubuntu-latest
                    steps:
                      - uses: actions/checkout@v4
                      - run: pwd > where.txt
            """))

    def test_named_workflow_runs_in_the_other_checkout(self):
        self._workflow()
        with contextlib.redirect_stdout(io.StringIO()):
            code = runner.main(["--repo-root", self.tmp, "x-ci", "--foreground"])
        self.assertEqual(code, 0)
        with open(os.path.join(self.tmp, "apps", "x", "where.txt")) as fh:
            self.assertEqual(os.path.realpath(fh.read().strip()),
                             os.path.realpath(os.path.join(self.tmp, "apps", "x")))

    def test_a_root_without_workflows_is_refused(self):
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            code = runner.main(["--repo-root", self.tmp, "x-ci"])
        self.assertEqual(code, 2)
        self.assertIn("no .github/workflows", err.getvalue())
        self.assertEqual(runner.REPO, self.saved[0])

    def test_sweeps_are_refused(self):
        self._workflow()
        for extra in (["--tree"], ["--for-changes"], ["--list"]):
            err = io.StringIO()
            with contextlib.redirect_stderr(err):
                code = runner.main(["--repo-root", self.tmp, *extra])
            self.assertEqual(code, 2, extra)
            self.assertIn("named workflows only", err.getvalue())


if __name__ == "__main__":
    unittest.main()
