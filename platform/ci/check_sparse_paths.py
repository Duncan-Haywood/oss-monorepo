#!/usr/bin/env python3
"""Fail if a sparse-checkout job runs a repository file its checkout leaves out.

On 2026-12-02, PR #21211 made the `adversarial-gate` verdict job in
priv-security-gate.yml a sparse checkout of `.github` and `platform/ci`, while
the next step still ran
`pip install -r platform/security/locks/pyyaml.txt`. That job is a required
check and runs main's copy of the workflow (pull_request_target), so from
03:26 UTC every pull request failed it with "No such file", including the
one-line fix (PR #21267), and nothing merged for hours. Running the workflow
would have caught it. So would a static read, which is cheap enough to run on
every pull request.

For each job whose single `actions/checkout` step has a `sparse-checkout`
list, this reads every later `run:` step (and local `uses: ./...` action)
and collects the tokens that name a file or directory that exists in the
repository, resolved against the step's `working-directory`. A path that the
sparse list does not cover is reported. Cone mode keeps the listed
directories and every file at the repository root; with
`sparse-checkout-cone-mode: false` the entries are gitignore-style patterns,
read here as path prefixes (a leading `/` is dropped, `*` globbed, and a
pattern with no slash matched at any depth, as git does).

Only existing paths count, so files a step creates (build output, temp files)
are never reported. A job that checks out more than once, or into a `path:`,
is skipped: the paths it runs are relative to a tree this check cannot pin.

    python3 platform/ci/check_sparse_paths.py [--root DIR]   # exit 1 if any found, 2 if no workflows
"""
import argparse
import fnmatch
import os
import re
import shlex
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
# A token worth checking: relative, no shell expansion, holds a slash or a
# file extension, so `echo`, `--quiet` and `true` are never looked up.
TOKEN = re.compile(r"^(?:\./)?[A-Za-z0-9_.@+-][A-Za-z0-9_./@+-]*$")


def _is_checkout(step):
    return str(step.get("uses", "")).startswith("actions/checkout@")


def _sparse_entries(step):
    w = step.get("with") or {}
    raw = w.get("sparse-checkout")
    if not raw:
        return None, True
    entries = [ln.strip() for ln in str(raw).splitlines() if ln.strip() and not ln.strip().startswith("#")]
    cone = str(w.get("sparse-checkout-cone-mode", "true")).lower() != "false"
    return entries, cone


def covered(rel, entries, cone, root=ROOT):
    """Is the repository path `rel` (posix, no leading ./) in the sparse tree?"""
    rel = rel.strip("/")
    if cone:
        if "/" not in rel and (Path(root) / rel).is_file():
            return True  # cone mode always keeps the root's files
        for e in entries:
            e = e.strip("/")
            if rel == e or rel.startswith(e + "/") or e.startswith(rel + "/"):
                return True
        return False
    for e in entries:
        if e.startswith("!"):
            continue
        pat = e.lstrip("/").rstrip("/")
        if not pat:
            continue
        if fnmatch.fnmatch(rel, pat) or rel.startswith(pat + "/") or pat.startswith(rel + "/"):
            return True
        if "/" not in pat:
            # gitignore: a pattern with no slash matches a name at any depth,
            # so the directories holding a match are checked out too.
            if fnmatch.fnmatch(rel.rsplit("/", 1)[-1], pat) or (Path(root) / rel).is_dir():
                return True
        if any(ch in pat for ch in "*?[") and fnmatch.fnmatch(rel, pat + "/*"):
            return True
    return False


def _tokens(script):
    for line in script.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "${{" in line:
            continue
        try:
            parts = shlex.split(line, comments=True)
        except ValueError:
            parts = line.split()
        for p in parts:
            # `--flag=path` and `VAR=path` carry a path after the `=`.
            if "=" in p:
                p = p.split("=", 1)[1]
            p = p.rstrip(";,)")
            if p and TOKEN.match(p) and ("/" in p or "." in p.lstrip(".")) and ".." not in p:
                yield p


def _resolve(wd, tok):
    tok = tok[2:] if tok.startswith("./") else tok
    rel = os.path.normpath(os.path.join(wd, tok)) if wd not in ("", ".") else os.path.normpath(tok)
    if rel.startswith("..") or os.path.isabs(rel):
        return None
    return rel.replace(os.sep, "/")


def check_workflow(path, root=ROOT):
    try:
        doc = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    except (yaml.YAMLError, OSError):
        return []
    if not isinstance(doc, dict):
        return []
    wf_wd = ((doc.get("defaults") or {}).get("run") or {}).get("working-directory") or "."
    out = []
    for jname, job in (doc.get("jobs") or {}).items():
        if not isinstance(job, dict):
            continue
        steps = job.get("steps") or []
        checkouts = [i for i, s in enumerate(steps) if isinstance(s, dict) and _is_checkout(s)]
        if len(checkouts) != 1:
            continue
        co = steps[checkouts[0]]
        if (co.get("with") or {}).get("path"):
            continue
        entries, cone = _sparse_entries(co)
        if not entries:
            continue
        job_wd = ((job.get("defaults") or {}).get("run") or {}).get("working-directory") or wf_wd
        seen = set()
        for i, st in enumerate(steps[checkouts[0] + 1:], checkouts[0] + 1):
            if not isinstance(st, dict):
                continue
            wd = st.get("working-directory") or job_wd
            if "${{" in str(wd):
                continue
            toks = []  # (directory the token is relative to, token)
            uses = str(st.get("uses", ""))
            if uses.startswith("./"):
                toks.append((".", uses))
            if st.get("run"):
                toks.extend((wd, t) for t in _tokens(str(st["run"])))
                toks.append((".", wd))
            for base, tok in toks:
                rel = _resolve(base, tok)
                if not rel or rel == "." or rel in seen:
                    continue
                if not (Path(root) / rel).exists():
                    continue
                seen.add(rel)
                if not covered(rel, entries, cone, root):
                    name = st.get("name") or (st.get("run") or uses).strip().splitlines()[0][:60]
                    out.append((str(path), jname, name, rel))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=str(ROOT))
    args = ap.parse_args(argv)
    root = Path(args.root)
    found = []
    workflows = sorted((root / ".github" / "workflows").glob("*.y*ml"))
    if not workflows:
        # A wrong --root must not pass while it reads nothing
        # (test_checks_refuse_empty_root.py).
        print(f"check_sparse_paths: no workflows under {root / '.github' / 'workflows'}: wrong --root?")
        return 2
    for wf in workflows:
        found.extend(check_workflow(wf, root))
    for wf, job, step, rel in found:
        print(f"{Path(wf).relative_to(root)}: job `{job}`, step `{step}` uses {rel}, "
              f"which its sparse checkout leaves out")
    if found:
        print(f"\n{len(found)} path(s) missing from sparse checkouts: add each to the job's "
              "`sparse-checkout` list (or drop the reference).")
        return 1
    print("check_sparse_paths: every sparse-checkout job has the files its steps name")
    return 0


if __name__ == "__main__":
    sys.exit(main())
