#!/usr/bin/env python3
"""Bring back the audio and video the ventures under test need (P063).

ventures-tests.yml checks the tree out without its .mp3 and .mp4 files: on
2026-11-30 they were 587 of the 1,225 MB of compressed blobs a checkout
downloads, and checkout took ~48 s of the job. Three ventures' suites assert
their media exist (hearth-and-horizon, saints-by-candlelight, catholic-shorts),
so this adds `/ventures/<slug>/**` for each venture the next step tests
(run_venture_tests.since_slugs: the changed ones and their dependents), or
turns the sparse checkout off when there is no base (every venture runs).

    python3 platform/ci/sparse_media.py BASE

It does nothing unless the checkout is already sparse, so a local run never
narrows a contributor's tree. When the ventures cannot be worked out, it
turns the sparse checkout off: a full tree is slower, never wrong.

A pattern needs the trailing `**` to win over `!*.mp3`: git's non-cone
matching gives the last pattern that names the file itself, and a bare
`/ventures/<slug>/` names only the directory (tested in test_sparse_media.py).
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ZERO = "0" * 40


def git(root, *args):
    return subprocess.run(["git", *args], cwd=root, capture_output=True,
                          text=True, check=True).stdout


def is_sparse(root):
    found = subprocess.run(["git", "config", "--bool", "core.sparseCheckout"], cwd=root,
                           capture_output=True, text=True)
    return found.stdout.strip() == "true"


def patterns(slugs):
    return [f"/ventures/{s}/**" for s in slugs]


def restore(base, root=ROOT, slugs_since=None):
    """What it did, as one line: 'not sparse', 'disabled (...)' or 'added N'."""
    if not is_sparse(root):
        return "not sparse: nothing to do"
    if not base or base == ZERO:
        git(root, "sparse-checkout", "disable")
        return "disabled (no base: every venture runs)"
    try:
        if slugs_since is None:
            sys.path.insert(0, str(Path(__file__).resolve().parent))
            import run_venture_tests
            slugs_since = run_venture_tests.since_slugs
        slugs = slugs_since(base)
    except Exception as exc:  # a full tree is slower, never wrong
        git(root, "sparse-checkout", "disable")
        return f"disabled (could not list the ventures: {type(exc).__name__}: {exc})"
    if slugs:
        git(root, "sparse-checkout", "add", *patterns(slugs))
    return f"added {len(slugs)} venture(s): {' '.join(slugs) or '-'}"


def main(argv):
    base = argv[1] if len(argv) > 1 else ""
    print(f"sparse_media: {restore(base)}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
