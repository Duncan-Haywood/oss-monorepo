"""Every Dockerfile whose shipped stage is an Alpine image upgrades its packages.

Base images on Docker Hub lag Alpine's security fixes by days to weeks, and a
digest pin or a reused build cache freezes the old packages. trivy-image scans
only the FROM ref, so it keeps reporting the base; what ships is the stage after
`RUN apk upgrade --no-cache`. Code-scanning alerts #1904-#1906 (busybox
1.37.0-r31, CVE-2026-140044, fixed in -r32) were filed under the one
node:22-alpine Dockerfile that already upgraded, while 42 others on the same tag
shipped the vulnerable busybox with no step at all. This test keeps the step in
the shipped stage of every tracked Dockerfile, so a new venture cannot ship a
stale base unnoticed.
"""
import re
import subprocess
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
FROM = re.compile(r"^FROM\s+(?:--platform=\S+\s+)?(\S+)", re.I | re.M)
UPGRADE = re.compile(r"^RUN\s+apk\s+upgrade\b", re.M)


def shipped_stage(text: str) -> tuple[str, str] | None:
    """(image, body) of the last FROM stage, the one `docker build` ships."""
    starts = list(FROM.finditer(text))
    if not starts:
        return None
    last = starts[-1]
    return last.group(1), text[last.end():]


def needs_upgrade(text: str) -> bool:
    stage = shipped_stage(text)
    if not stage:
        return False
    image, body = stage
    return "alpine" in image.lower() and not UPGRADE.search(body)


def tracked_dockerfiles() -> list[str]:
    out = subprocess.run(["git", "ls-files", "*Dockerfile*", "*Containerfile*"], cwd=REPO,
                         capture_output=True, text=True, check=True).stdout
    return [p for p in out.split() if (REPO / p).is_file()]


class AlpineUpgradeTest(unittest.TestCase):
    def test_shipped_alpine_stages_upgrade(self):
        files = tracked_dockerfiles()
        self.assertGreater(len(files), 50, "git ls-files found too few Dockerfiles to mean anything")
        missing = [p for p in files if needs_upgrade((REPO / p).read_text(encoding="utf-8", errors="replace"))]
        self.assertEqual(missing, [], "Alpine-based shipped stages without RUN apk upgrade --no-cache")

    def test_only_the_shipped_stage_counts(self):
        build_only = "FROM node:22-alpine AS build\nRUN apk upgrade --no-cache\nFROM node:22-alpine\nCMD [\"node\"]\n"
        self.assertTrue(needs_upgrade(build_only))
        fixed = build_only.replace('FROM node:22-alpine\nCMD', 'FROM node:22-alpine\nRUN apk upgrade --no-cache\nCMD')
        self.assertFalse(needs_upgrade(fixed))

    def test_non_alpine_and_empty_files_pass(self):
        self.assertFalse(needs_upgrade("FROM gcr.io/distroless/nodejs22-debian12\nCMD [\"x\"]\n"))
        self.assertFalse(needs_upgrade("# no stages\n"))
        self.assertTrue(needs_upgrade("FROM --platform=linux/amd64 alpine:3.24@sha256:abc\nRUN echo\n"))


if __name__ == "__main__":
    unittest.main()
