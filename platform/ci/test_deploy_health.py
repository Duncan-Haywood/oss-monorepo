"""Tests for deploy_health.py: which workflows count, and how a red streak is read."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import deploy_health as dh  # noqa: E402

PUSH = """name: x-deploy
on:
  push:
    branches: [main]
    paths:
      - "ventures/payapps/**"
  workflow_dispatch:
jobs: {}
"""
DISPATCH = """name: y-deploy
on:
  workflow_dispatch:
jobs: {}
"""
PLATFORM = """name: edge-deploy
on:
  push:
    branches: [main]
    paths:
      - 'platform/edge/**'
jobs: {}
"""


def run(conclusion, at="2026-11-28T00:00:00Z"):
    return {"conclusion": conclusion, "created_at": at}


class DeployHealthTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        wf = self.root / ".github" / "workflows"
        wf.mkdir(parents=True)
        (wf / "priv-payapps-deploy.yml").write_text(PUSH)
        (wf / "priv-einvoice-deploy.yml").write_text(DISPATCH)
        (wf / "priv-edge-deploy.yml").write_text(PLATFORM)
        (wf / "deploy-iac-check.yml").write_text(PUSH)  # a check, not a deploy
        (wf / "priv-portfolio-pages.yml").write_text(PLATFORM)  # the catalogue deploy

    def tearDown(self):
        self.tmp.cleanup()

    def test_only_push_to_main_deploys_count_with_their_venture(self):
        self.assertEqual(dh.deploy_workflows(self.root),
                         {"priv-edge-deploy.yml": None, "priv-payapps-deploy.yml": "payapps",
                          "priv-portfolio-pages.yml": None})

    def test_streak_counts_reds_from_the_newest_and_skips_cancelled(self):
        runs = [run("failure", "t3"), run("cancelled", "t2"), run("failure", "t1"), run("success", "t0")]
        self.assertEqual(dh.streak(runs), ("failure", 2, "t1"))
        self.assertEqual(dh.streak([run("success"), run("failure")]), ("success", 0, ""))
        self.assertEqual(dh.streak([]), ("none", 0, ""))

    def test_red_ventures_names_only_red_venture_deploys(self):
        def fetch(wf):
            return [run("failure", "t1")] if wf else []
        self.assertEqual(dh.red_ventures(self.root, fetch, cause=None),
                         {"payapps": ("priv-payapps-deploy.yml", 1, "t1", "")})

    def test_a_revoked_cloudflare_token_reads_as_an_owner_step(self):
        log = ("##[error]A request to the Cloudflare API (/accounts) failed.\n"
               "  Invalid access token [code: 9109]\n")
        self.assertIn("Owner step", dh.classify(log))
        self.assertIn("Owner step", dh.classify("Cloudflare answered: Invalid access token [code: 9109]"))
        self.assertEqual(dh.classify("No workers.dev subdomain"), "")
        seen = []

        def fetch(wf):
            return [{"id": 7, "conclusion": "failure", "created_at": "t1"}]

        def cause(run_id):
            seen.append(run_id)
            return "owner"
        self.assertEqual(dh.red_ventures(self.root, fetch, cause)["payapps"],
                         ("priv-payapps-deploy.yml", 1, "t1", "owner"))
        self.assertEqual(set(seen), {7})

    def test_newest_red_skips_cancelled_and_ignores_green(self):
        runs = [{"id": 3, "conclusion": "cancelled"}, {"id": 2, "conclusion": "failure"}]
        self.assertEqual(dh.newest_red(runs), 2)
        self.assertIsNone(dh.newest_red([{"id": 1, "conclusion": "success"}]))

    def test_fetch_cause_without_a_token_reads_nothing(self):
        import os
        from unittest import mock
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertEqual(dh.fetch_cause(5, opener=lambda *a, **k: 1 / 0), "")

    def test_an_unreadable_api_is_not_red(self):
        def fetch(wf):
            raise OSError("403 from proxy")
        rows, errors = dh.health(self.root, fetch)
        self.assertEqual(rows, [])
        self.assertEqual(len(errors), 3)
        self.assertEqual(dh.red_ventures(self.root, fetch), {})


if __name__ == "__main__":
    unittest.main()
