"""A sparse checkout must contain every repo file its own job's steps read.

PR #21211 (2026-12-02) narrowed the security gate's verdict job to
`.github` and `platform/ci`, but the job's next step installs from
`platform/security/locks/pyyaml.txt`. Every PR's `adversarial-gate` check
failed for the next day and nothing merged. Since the gate runs main's copy
(pull_request_target), the bug also blocked the PR that fixed it.

For each job whose first checkout is sparse (no `path:`), this collects the
repo paths its `run:` steps name in a form that is easy to read without
guessing (`-r <file>`, `python3 [-I] <file>.py`, `node <file>.mjs|.js`,
`bash <file>.sh`) and checks each falls under a sparse-checkout entry. A
path built from a variable or outside the repo is skipped.
"""
from __future__ import annotations

import re
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github" / "workflows"

PATTERNS = [
    re.compile(r"(?:^|\s)-r\s+([\w./-]+)"),
    re.compile(r"(?:^|\s)python3?\s+(?:-[A-Za-z]+\s+)*([\w./-]+\.py)\b"),
    re.compile(r"(?:^|\s)node\s+(?:--?[\w-]+(?:=\S+)?\s+)*([\w./-]+\.(?:mjs|cjs|js))\b"),
    re.compile(r"(?:^|\s)bash\s+([\w./-]+\.sh)\b"),
]


def referenced_paths(script: str) -> set[str]:
    out = set()
    for pat in PATTERNS:
        for m in pat.finditer(script):
            p = m.group(1)
            if p.startswith(("/", "~", "-")) or "$" in p:
                continue
            out.add(p[2:] if p.startswith("./") else p)
    return out


def covered(path: str, entries: list[str]) -> bool:
    for e in entries:
        e = e.strip().strip("/")
        if not e or e.startswith("!"):
            continue
        if path == e or path.startswith(e + "/"):
            return True
    # Cone-mode sparse checkout always includes top-level files.
    return "/" not in path


def problems_in(doc: dict, name: str) -> list[str]:
    found = []
    for job_id, job in (doc.get("jobs") or {}).items():
        steps = (job or {}).get("steps") or []
        sparse = None
        for i, step in enumerate(steps):
            uses = str(step.get("uses", ""))
            if uses.startswith("actions/checkout@"):
                w = step.get("with") or {}
                if w.get("path"):
                    continue
                if w.get("sparse-checkout"):
                    sparse = str(w["sparse-checkout"]).split()
                    if str(w.get("sparse-checkout-cone-mode", "true")).lower() == "false":
                        sparse = None  # pattern mode: too loose to judge here
                break
        if sparse is None:
            continue
        cwd_steps = [s for s in steps if "run" in s and not s.get("working-directory")]
        if (job.get("defaults") or {}).get("run", {}).get("working-directory"):
            continue
        for step in cwd_steps:
            for p in sorted(referenced_paths(str(step["run"]))):
                if (ROOT / p).exists() and not covered(p, sparse):
                    found.append(f"{name} job {job_id}: step reads {p}, outside sparse-checkout {sparse}")
    return found


class SparseCheckoutCoversJob(unittest.TestCase):
    def test_every_workflow(self):
        found = []
        for wf in sorted(WORKFLOWS.glob("*.y*ml")):
            doc = yaml.safe_load(wf.read_text(encoding="utf-8"))
            if isinstance(doc, dict):
                found += problems_in(doc, wf.name)
        self.assertEqual(found, [], "\n".join(found))

    def test_catches_the_2026_12_02_gate_break(self):
        doc = yaml.safe_load(
            """
jobs:
  adversarial-gate:
    steps:
      - uses: actions/checkout@abc
        with:
          sparse-checkout: |
            .github
            platform/ci
      - run: python3 -m pip install --require-hashes -r platform/security/locks/pyyaml.txt
      - run: python3 -I platform/ci/adversarial_gate/gate.py finalize
"""
        )
        found = problems_in(doc, "gate.yml")
        self.assertEqual(len(found), 1, found)
        self.assertIn("platform/security/locks/pyyaml.txt", found[0])

    def test_path_checkout_and_variables_are_skipped(self):
        doc = yaml.safe_load(
            """
jobs:
  j:
    steps:
      - uses: actions/checkout@abc
        with:
          path: other
          sparse-checkout: x
      - run: python3 "$X/y.py" && node /opt/a.mjs
"""
        )
        self.assertEqual(problems_in(doc, "w.yml"), [])


if __name__ == "__main__":
    unittest.main()
