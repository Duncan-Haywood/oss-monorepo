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

    def tearDown(self):
        self.tmp.cleanup()

    def test_only_push_to_main_deploys_count_with_their_venture(self):
        self.assertEqual(dh.deploy_workflows(self.root),
                         {"priv-edge-deploy.yml": None, "priv-payapps-deploy.yml": "payapps"})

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
        self.assertEqual(len(errors), 2)
        self.assertEqual(dh.red_ventures(self.root, fetch), {})


    def test_the_site_deploy_counts_though_its_name_lacks_deploy(self):
        (self.root / ".github" / "workflows" / "priv-portfolio-pages.yml").write_text(PUSH.replace(
            '      - "ventures/payapps/**"\n', ""))
        self.assertIn("priv-portfolio-pages.yml", dh.deploy_workflows(self.root))
        self.assertIsNone(dh.deploy_workflows(self.root)["priv-portfolio-pages.yml"])


class CauseTest(unittest.TestCase):
    # Lines from the 2026-12-04 failed runs (site deploy and cmmc deploy).
    WRANGLER = ("2026-12-04T15:51:16Z  Authentication error [code: 10000]\n"
                "2026-12-04T15:51:16Z  Invalid access token [code: 9109]\n")
    CMMC = ("2026-12-04T12:09:59Z [36;1m    echo \"::error title=No workers.dev subdomain::Open "
            "Workers & Pages once ...\"[0m\n"
            "2026-12-04T12:09:59Z ##[warning]Zone marisstella.app is not reachable with this token "
            "(needs Zone Read, DNS Edit, Workers Routes Edit). Deploying on workers.dev.\n"
            "2026-12-04T12:09:59Z ##[error]Open Workers & Pages once in the Cloudflare dashboard "
            "(or set CMMC_DOMAIN), then re-run. Nothing was deployed.\n")

    def test_a_rejected_token_is_named(self):
        self.assertIn("CLOUDFLARE_API_TOKEN is rejected", dh.classify(self.WRANGLER))
        self.assertIn("both Cloudflare lookups", dh.classify(self.CMMC))

    def test_the_script_echo_alone_is_not_a_cause(self):
        # The step's own source is echoed into the log; only the ##[...] lines count.
        echo = self.CMMC.splitlines()[0]
        self.assertIsNone(dh.classify(echo))
        self.assertIsNone(dh.classify("##[error]Process completed with exit code 1."))
        # A custom domain that was never reachable, with a subdomain that works, is no cause.
        self.assertIsNone(dh.classify(self.CMMC.splitlines()[1]))

    def test_cause_reads_the_newest_failed_job_log(self):
        calls = []

        def get(path):
            calls.append(path)
            if "/workflows/" in path:
                return b'{"workflow_runs": [{"id": 7}]}'
            if path.endswith("/jobs?per_page=50"):
                return b'{"jobs": [{"id": 1, "conclusion": "success"}, {"id": 2, "conclusion": "failure"}]}'
            return self.WRANGLER.encode()
        self.assertIn("rejected", dh.cause("priv-x-deploy.yml", get=get))
        self.assertTrue(calls[-1].endswith("/jobs/2/logs"))

    def test_cause_is_best_effort(self):
        def get(path):
            raise OSError("403")
        self.assertIsNone(dh.cause("priv-x-deploy.yml", get=get))
        self.assertIsNone(dh.cause("priv-x-deploy.yml", get=lambda p: b'{"workflow_runs": []}'))

if __name__ == "__main__":
    unittest.main()
