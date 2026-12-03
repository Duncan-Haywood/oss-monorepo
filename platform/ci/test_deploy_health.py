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
        (wf / "priv-portfolio-pages.yml").write_text(PLATFORM)  # the site deploy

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
        self.assertEqual(dh.red_ventures(self.root, fetch),
                         {"payapps": ("priv-payapps-deploy.yml", 1, "t1")})

    def test_an_unreadable_api_is_not_red(self):
        def fetch(wf):
            raise OSError("403 from proxy")
        rows, errors = dh.health(self.root, fetch)
        self.assertEqual(rows, [])
        self.assertEqual(len(errors), 3)
        self.assertEqual(dh.red_ventures(self.root, fetch), {})


    def test_classify_names_a_rejected_cloudflare_token(self):
        # Lines from the 2026-12-03 site deploy and the 2026-12-02 cmmc deploy logs.
        site = "  Authentication error [code: 10000]\n  Invalid access token [code: 9109]\n"
        cmmc = ("##[warning]Zone marisstella.app is not reachable with this token (needs Zone Read)\n"
                "##[error]Open Workers & Pages once ... ::error title=No workers.dev subdomain::\n")
        self.assertIn("CLOUDFLARE_API_TOKEN", dh.classify(site))
        self.assertIn("both the zone", dh.classify(cmmc))
        # One empty lookup alone is not the token (a zone the token was never scoped to).
        self.assertIsNone(dh.classify("##[warning]Zone x.app is not reachable with this token\n"))
        self.assertIsNone(dh.classify("npm ERR! test failed"))

    def test_red_cause_reads_the_newest_red_runs_failed_job(self):
        calls = []

        def get(path):
            calls.append(path)
            if path.endswith("/jobs?per_page=100"):
                return b'{"jobs": [{"id": 1, "conclusion": "success"}, {"id": 2, "conclusion": "failure"}]}'
            return b"Invalid access token [code: 9109]"
        runs = [{"id": 9, "conclusion": "cancelled"}, {"id": 8, "conclusion": "failure"}]
        self.assertIn("CLOUDFLARE_API_TOKEN", dh.red_cause(runs, repo="o/r", get=get))
        self.assertEqual(calls, ["repos/o/r/actions/runs/8/jobs?per_page=100", "repos/o/r/actions/jobs/2/logs"])

    def test_red_cause_is_best_effort(self):
        def get(path):
            raise OSError("403")
        self.assertIsNone(dh.red_cause([{"id": 8, "conclusion": "failure"}], get=get))
        self.assertIsNone(dh.red_cause([{"id": 8, "conclusion": "success"}], get=get))


if __name__ == "__main__":
    unittest.main()
