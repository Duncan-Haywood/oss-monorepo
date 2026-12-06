#!/usr/bin/env python3
"""Alpine-based images must upgrade their OS packages at build time.

Docker Hub rebuilds base tags days after Alpine ships a fix, and trivy-image
scans only the FROM ref, filing a shared base's findings under one Dockerfile
(scan.py, `first_source`). On 2026-12-02 busybox CVE-2026-140044 was reported
against four Dockerfiles while 42 others shipped the same package unfixed.
So every tracked Dockerfile whose shipped stage is Alpine runs `apk upgrade`.

A trivy-image baseline entry that accepts a base-image CVE because the
Dockerfile runs `apk upgrade` is only true while that step is there. trivy-image
scans the FROM ref, not the built image, so removing the step would ship the
vulnerable package with no new finding. This keeps the reason honest: every
Dockerfile such an entry names must exist and must upgrade in its shipped
(last) stage before switching to an unprivileged user.

    python3 -m unittest discover -s platform/security -p 'test_*.py'
"""

from __future__ import annotations

import importlib.util
import re
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
_spec = importlib.util.spec_from_file_location("security_scan_for_baseline_test", HERE / "scan.py")
scan = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = scan
_spec.loader.exec_module(scan)

FROM = re.compile(r"^\s*FROM\s", re.I | re.M)
UPGRADE = re.compile(r"^\s*RUN\s+apk\s+upgrade\b", re.I | re.M)
USER = re.compile(r"^\s*USER\s", re.I | re.M)


def tracked_files() -> list[str]:
    out = subprocess.run(["git", "ls-files"], cwd=REPO, capture_output=True, text=True, check=True).stdout
    return out.splitlines()


def last_stage(text: str) -> str:
    starts = [m.start() for m in FROM.finditer(text)]
    return text[starts[-1]:] if starts else ""


def final_image(text: str) -> str:
    refs = re.findall(r"^\s*FROM\s+(?:--platform=\S+\s+)?(\S+)", text, re.I | re.M)
    return refs[-1] if refs else ""


def alpine_dockerfiles() -> list[str]:
    return [f for f in tracked_files()
            if f.rsplit("/", 1)[-1].startswith("Dockerfile") and "/fixtures/" not in f
            and "alpine" in final_image((REPO / f).read_text(encoding="utf-8"))]


def upgrades_before_user(stage: str) -> bool:
    up = UPGRADE.search(stage)
    if not up:
        return False
    user = USER.search(stage)
    return user is None or up.start() < user.start()


class ApkUpgradeEntries(unittest.TestCase):
    def test_last_stage_helpers(self):
        two = "FROM a AS b\nRUN apk upgrade\nFROM c\nUSER x\n"
        self.assertFalse(upgrades_before_user(last_stage(two)))
        self.assertTrue(upgrades_before_user(last_stage("FROM c\nRUN apk upgrade --no-cache \\\n && x\nUSER u\n")))
        self.assertFalse(upgrades_before_user(last_stage("FROM c\nUSER u\nRUN apk upgrade\n")))

    def test_every_alpine_dockerfile_upgrades_in_its_shipped_stage(self):
        files = alpine_dockerfiles()
        self.assertGreater(len(files), 10)
        missing = [f for f in files if not upgrades_before_user(last_stage((REPO / f).read_text(encoding="utf-8")))]
        self.assertEqual(missing, [], "Alpine Dockerfiles whose shipped stage has no RUN apk upgrade before USER")

    def test_every_apk_upgrade_entry_names_dockerfiles_that_upgrade(self):
        entries = [e for e in scan.load_baseline()
                   if e.get("tool") == "trivy-image" and "apk upgrade" in str(e.get("reason", ""))]
        # Only Alpine-based shipped stages: a glob such as ventures/*/Dockerfile also
        # matches Debian images, which cannot have an Alpine package finding.
        self.assertTrue(entries, "expected at least one apk-upgrade trivy-image entry")
        files = tracked_files()
        problems = []
        for e in entries:
            pattern = str(e.get("path", ""))
            matched = [f for f in files if scan.glob_match(f, pattern) and "Dockerfile" in f.rsplit("/", 1)[-1]]
            if not matched:
                problems.append(f"{e.get('rule')} {pattern}: matches no tracked Dockerfile")
            for f in matched:
                if "alpine" not in final_image((REPO / f).read_text(encoding="utf-8")):
                    continue
                if not upgrades_before_user(last_stage((REPO / f).read_text(encoding="utf-8"))):
                    problems.append(f"{e.get('rule')} {f}: shipped stage has no RUN apk upgrade before USER")
        self.assertEqual(problems, [])


if __name__ == "__main__":
    unittest.main()
