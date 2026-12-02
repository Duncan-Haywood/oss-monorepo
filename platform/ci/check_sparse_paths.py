#!/usr/bin/env python3
"""Fail when a sparse-checkout job reads a repository file its checkout leaves out.

A job that checks out only some directories (`sparse-checkout:` on
`actions/checkout`) and then runs `pip install -r platform/security/locks/pyyaml.txt`
fails with "No such file" when that path is outside the list. On 2026-12-02
that broke the required `adversarial-gate` on every PR for hours: PR #21211
narrowed the job to `.github` and `platform/ci`, and the install step two lines
later reads `platform/security/locks/`. Because the gate runs main's copy of
the workflow, the fix (PR #21267) could not pass the gate it fixed. This
check reads the workflow files, so it catches the mistake in the PR that
makes it, before it reaches main.

    python3 platform/ci/check_sparse_paths.py [--root DIR] [workflow.yml ...]

For every job with exactly one `actions/checkout` step that sets
`sparse-checkout` (and no `path:`), it collects the repository paths named in
the `run:` scripts and `with:` values of the steps after that checkout:
any token that begins with one of the repository's top-level directories and
exists in the tree. A step's `working-directory` is tried first. A path is
covered when it equals a sparse entry, sits under one, or is a parent of
one. Root files are always covered, since cone mode always keeps them.
Paths inside `${{ }}` are skipped. Non-cone mode with glob or negated
patterns is skipped rather than guessed at.

It cannot see paths a script builds at run time or reads from inside another
file; `sparse_checkout_verify.py` runs a workflow both ways for that. Exit 1
when any job reads an uncovered path, 0 otherwise.
"""
import argparse
import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
EXPR = re.compile(r"\$\{\{.*?\}\}", re.S)


def is_checkout(step):
    return isinstance(step, dict) and str(step.get("uses", "")).startswith("actions/checkout@")


def sparse_entries(step):
    """The sparse list of a checkout step, or None when it is not sparse or cannot be judged."""
    w = step.get("with") or {}
    raw = w.get("sparse-checkout")
    if not raw or w.get("path"):
        return None
    entries = [ln.strip().strip("/") for ln in str(raw).splitlines() if ln.strip() and not ln.strip().startswith("#")]
    cone = str(w.get("sparse-checkout-cone-mode", "true")).lower() != "false"
    if not cone and any(ch in e for e in entries for ch in "*?[!"):
        return None
    if any("${{" in e for e in entries):
        return None
    return [e.lstrip("/") for e in entries]


def covered(rel, entries):
    return any(rel == e or rel.startswith(e + "/") or e.startswith(rel + "/") for e in entries)


def token_re(root):
    tops = sorted((p.name for p in root.iterdir() if p.is_dir() and not p.name.startswith(".git") or p.name == ".github"),
                  key=len, reverse=True)
    alt = "|".join(re.escape(t) for t in tops)
    return re.compile(r"(?<![\w./$-])(?:\./)?((?:" + alt + r"|[\w.-]+)/[\w./@+-]*[\w@+-])")


def step_texts(step):
    if step.get("run"):
        yield str(step["run"])
    uses = str(step.get("uses", ""))
    if uses.startswith("./"):
        yield uses
    for v in (step.get("with") or {}).values():
        if isinstance(v, str):
            yield v


def resolve(token, wd, root, tops):
    """The repository path a token names, or None when it names nothing in the tree."""
    token = token.rstrip("/.")
    cands = []
    if wd:
        cands.append((Path(wd) / token).as_posix())
    if token.split("/", 1)[0] in tops:
        cands.append(token)
    for c in cands:
        norm = Path(c).as_posix()
        if ".." in norm.split("/"):
            continue
        if (root / norm).exists():
            return norm
    return None


def check_workflow(path, root=ROOT):
    """Yield (job, step label, path, sparse entries) for each uncovered read."""
    try:
        doc = yaml.safe_load(Path(path).read_text(encoding="utf-8")) or {}
    except (OSError, yaml.YAMLError):
        return
    if not isinstance(doc, dict):
        return
    tops = {p.name for p in root.iterdir() if p.is_dir()}
    rx = token_re(root)
    wf_wd = ((doc.get("defaults") or {}).get("run") or {}).get("working-directory")
    for jname, job in (doc.get("jobs") or {}).items():
        if not isinstance(job, dict):
            continue
        steps = [s for s in (job.get("steps") or []) if isinstance(s, dict)]
        checkouts = [i for i, s in enumerate(steps) if is_checkout(s)]
        if len(checkouts) != 1:
            continue
        entries = sparse_entries(steps[checkouts[0]])
        if entries is None:
            continue
        job_wd = ((job.get("defaults") or {}).get("run") or {}).get("working-directory") or wf_wd
        seen = set()
        for i, st in enumerate(steps[checkouts[0] + 1:], start=checkouts[0] + 1):
            wd = st.get("working-directory") or job_wd
            if wd and "${{" in str(wd):
                continue
            label = st.get("name") or st.get("uses") or f"step {i + 1}"
            for text in step_texts(st):
                for m in rx.finditer(EXPR.sub(" ", text)):
                    rel = resolve(m.group(1), wd, root, tops)
                    if rel and not covered(rel, entries) and (jname, rel) not in seen:
                        seen.add((jname, rel))
                        yield jname, label, rel, entries


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    ap.add_argument("--root", type=Path, default=ROOT)
    ap.add_argument("workflows", nargs="*", type=Path)
    a = ap.parse_args(argv)
    root = a.root.resolve()
    files = a.workflows or sorted((root / ".github" / "workflows").glob("*.y*ml"))
    if not files:
        print(f"check_sparse_paths: no workflow files under {root}/.github/workflows: wrong --root?", file=sys.stderr)
        return 2
    bad = 0
    for wf in files:
        for job, label, rel, entries in check_workflow(wf, root):
            bad += 1
            name = wf.relative_to(root) if wf.is_absolute() and wf.is_relative_to(root) else wf
            print(f"{name}: job {job!r}, step {label!r} reads {rel}, outside its sparse checkout "
                  f"({', '.join(entries)}). Add it to sparse-checkout or drop the read.")
    print(f"check_sparse_paths: {len(files)} workflow(s), {bad} uncovered read(s)", file=sys.stderr)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
