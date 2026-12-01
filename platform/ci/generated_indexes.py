#!/usr/bin/env python3
"""Keep the generated portfolio indexes current before a pull request opens.

Why: a new or moved venture must regenerate portfolio/monetization's
`verticals.json` and `transition.json`. Forgetting costs a full CI round:
`portfolio-validate` fails ~5-40 min later (runner queue included), the
session regenerates, pushes, and every check (CodeQL and the security gate
too) starts again. Locally, `run_workflow_locally.py --for-changes` leaves
portfolio-validate to CI on a venture-only diff, so nothing caught it before
the push (2026-12-01, petal-and-wing; jobshop-quote's move, 2026-11-27).
Both generators take under a second, so `land_pr.py open` runs this first.

    python3 platform/ci/generated_indexes.py            # exit 1 and name the stale ones
    python3 platform/ci/generated_indexes.py --write    # regenerate the stale ones

A bot that regenerates and pushes on the PR would also work, but an
unattended workflow that pushes commits needs the owner's approval
(CLAUDE.md, "Small things that bite"); this keeps it in the session.
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# (generated file, generator) -- each generator takes --check and --write.
GENERATORS = (
    ("portfolio/monetization/verticals.json", "portfolio/monetization/verticals.py"),
    ("portfolio/monetization/transition.json", "portfolio/monetization/transition.py"),
)


def _run(root, script, flag):
    return subprocess.run([sys.executable, os.path.join(root, script), flag], cwd=root,
                          capture_output=True, text=True)


def stale(root=ROOT, run=_run) -> list[str]:
    """Generated files whose generator's --check fails. Missing generators are skipped."""
    out = []
    for target, script in GENERATORS:
        if os.path.isfile(os.path.join(root, script)) and run(root, script, "--check").returncode != 0:
            out.append(target)
    return out


def regenerate(targets, root=ROOT, run=_run) -> list[str]:
    """Run --write for each stale target; returns the ones that failed to write."""
    failed = []
    for target, script in GENERATORS:
        if target in targets:
            r = run(root, script, "--write")
            if r.returncode != 0:
                failed.append(target)
                sys.stderr.write(r.stderr)
    return failed


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--write", action="store_true", help="regenerate what is stale")
    a = ap.parse_args(argv)
    todo = stale()
    if not todo:
        print("generated indexes are current")
        return 0
    if not a.write:
        print("stale: " + ", ".join(todo) + "\nrun: python3 platform/ci/generated_indexes.py --write")
        return 1
    failed = regenerate(todo)
    print("regenerated: " + ", ".join(t for t in todo if t not in failed))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
