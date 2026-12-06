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

    def test_the_catalogue_deploy_counts_as_a_platform_deploy(self):
        # Its file name lacks "deploy"; it failed 25 runs in a row from 2026-12-02 unlisted.
        (self.root / ".github" / "workflows" / "priv-portfolio-pages.yml").write_text(PUSH)
        self.assertEqual(dh.deploy_workflows(self.root),
                         {"priv-edge-deploy.yml": None, "priv-payapps-deploy.yml": "payapps",
                          "priv-portfolio-pages.yml": None})
        self.assertIn("priv-portfolio-pages.yml", dh.deploy_workflows())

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


class OwnerCauseTest(unittest.TestCase):
    def runs(self, wf):
        return [{"id": 7, "conclusion": "failure"}, {"id": 6, "conclusion": "success"}]

    def api(self, annotations):
        def get(url):
            if url.endswith("/actions/runs/7/jobs"):
                return {"jobs": [{"id": 1, "conclusion": "success"}, {"id": 2, "conclusion": "failure"}]}
            if url.endswith("/check-runs/2/annotations"):
                return annotations
            raise AssertionError(url)
        return get

    def test_a_rejected_token_annotation_is_the_cause(self):
        ann = [{"annotation_level": "warning", "title": "Cloudflare token check"},
               {"annotation_level": "failure", "title": "Cloudflare token rejected"}]
        self.assertEqual(dh.owner_cause("w.yml", fetch=self.runs, get=self.api(ann)),
                         "Cloudflare token rejected")

    def test_an_ordinary_failure_or_unreadable_api_has_no_owner_cause(self):
        ann = [{"annotation_level": "failure", "title": None, "message": "exit code 1"}]
        self.assertIsNone(dh.owner_cause("w.yml", fetch=self.runs, get=self.api(ann),
                                         get_log=lambda url: "npm ERR! exit code 1\n"))

        def boom(url):
            raise OSError("proxy")
        self.assertIsNone(dh.owner_cause("w.yml", fetch=self.runs, get=boom))
        self.assertIsNone(dh.owner_cause("w.yml", fetch=lambda wf: [{"id": 1, "conclusion": "success"}],
                                         get=boom))

    def test_a_rejected_token_in_the_log_is_the_cause_without_an_annotation(self):
        # The site deploy runs wrangler with no token check step, so only its log says it.
        logs = {}

        def get_log(url):
            logs[url] = True
            return "\u2718 [ERROR] A request to the Cloudflare API failed.\n  Invalid access token [code: 9109]\n"
        self.assertEqual(dh.owner_cause("priv-portfolio-pages.yml", fetch=self.runs, get=self.api([]),
                                        get_log=get_log), "Cloudflare token rejected")
        self.assertEqual(list(logs), [f"https://api.github.com/repos/{dh.REPO}/actions/jobs/2/logs"])

    def test_an_unreadable_log_has_no_owner_cause(self):
        def boom(url):
            raise OSError("no token")
        self.assertIsNone(dh.owner_cause("w.yml", fetch=self.runs, get=self.api([]), get_log=boom))


if __name__ == "__main__":
    unittest.main()
