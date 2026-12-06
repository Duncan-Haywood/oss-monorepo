#!/usr/bin/env python3
"""Does every file a sparse-checkout job reads lie inside its sparse set?

    python3 platform/ci/sparse_paths_lint.py [<workflow.yml> ...]   # default: every .github/workflows/*.yml

For each job whose `actions/checkout` step sets `sparse-checkout:`, it reads the
job's `run:` steps, picks out every token that names a file or directory in
this repository (`platform/security/locks/pyyaml.txt`, `platform/ci/x.py`), and
fails when one is outside every sparse entry. Root-level files are allowed:
cone mode always keeps them.

Why (2026-12-02): PR #21211 made the required `adversarial-gate` job a sparse
checkout of `.github` and `platform/ci`, but its next step installs
`platform/security/locks/pyyaml.txt`. The job runs main's copy
(`pull_request_target`), so from then on every PR failed that required check,
the one-line fix (PR #21267) included, and main took no merges until an admin
stepped in. A static check on the PR that made the job sparse would have
caught it before it merged.

The check is conservative: a path built at runtime (`$dir/x.py`, `${{ }}`)
is not seen, and a token that is not an existing path is ignored. Exit 0 when
every seen path is covered, 1 otherwise.
"""
import fnmatch
import glob
import os
import re
import sys

import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
# A repo-relative path with at least one slash; stops at shell punctuation and quotes.
TOKEN = re.compile(r"(?<![\w./$-])((?:[A-Za-z0-9_.-]+/)+[A-Za-z0-9_.-]+)")


def sparse_entries(job):
    """(entries, cone) for the job's sparse checkout step, or None if it has none."""
    for st in job.get("steps") or []:
        uses = str(st.get("uses") or "")
        if uses.startswith("actions/checkout@"):
            with_ = st.get("with") or {}
            raw = with_.get("sparse-checkout")
            if raw and "${{" not in str(with_.get("path") or ""):
                if with_.get("path"):
                    return None  # checked out into a subdirectory: paths in run: are relative to something else
                cone = str(with_.get("sparse-checkout-cone-mode", True)).lower() != "false"
                lines = [line.strip() for line in str(raw).splitlines()
                         if line.strip() and not line.strip().startswith("#")]
                return [ln.strip("/") for ln in lines] if cone else lines, cone
    return None


def _pattern_hits(pat, path):
    """gitignore-style match of one non-cone pattern against path or any of its parent directories."""
    pat = pat.rstrip("/")
    anchored = pat.startswith("/") or "/" in pat.lstrip("/")
    pat = pat.lstrip("/")
    parts = path.split("/")
    for i in range(1, len(parts) + 1):
        prefix = "/".join(parts[:i])
        if fnmatch.fnmatchcase(prefix if anchored else parts[i - 1], pat):
            return True
    return False


def covered(path, entries, cone=True):
    if cone:
        if "/" not in path:
            return True  # root files: cone mode keeps them
        return any(path == e or path.startswith(e + "/") for e in entries)
    included = False  # non-cone: gitignore rules, the last matching pattern wins
    for pat in entries:
        neg = pat.startswith("!")
        if _pattern_hits(pat[1:] if neg else pat, path):
            included = not neg
    return included


def candidate_paths(run, workdir):
    for m in TOKEN.finditer(run):
        tok = m.group(1).rstrip(".")
        if "${{" in tok or tok.startswith(("http", "/")):
            continue
        rel = os.path.normpath(os.path.join(workdir, tok)) if workdir not in ("", ".") else os.path.normpath(tok)
        if rel.startswith(".."):
            continue
        if os.path.exists(os.path.join(ROOT, rel)):
            yield rel


def check_workflow(path):
    with open(path, encoding="utf-8") as fh:
        doc = yaml.safe_load(fh) or {}
    problems = []
    wf_wd = ((doc.get("defaults") or {}).get("run") or {}).get("working-directory") or ""
    for jname, job in (doc.get("jobs") or {}).items():
        if not isinstance(job, dict):
            continue
        found = sparse_entries(job)
        if found is None:
            continue
        entries, cone = found
        job_wd = ((job.get("defaults") or {}).get("run") or {}).get("working-directory") or wf_wd
        seen = set()
        for st in job.get("steps") or []:
            run = st.get("run")
            if not run:
                continue
            wd = st.get("working-directory") or job_wd
            if "${{" in str(wd):
                continue
            for rel in candidate_paths(str(run), str(wd)):
                if rel not in seen and not covered(rel, entries, cone):
                    seen.add(rel)
                    problems.append((jname, rel, entries))
    return problems


def main(argv):
    files = argv or sorted(glob.glob(os.path.join(ROOT, ".github", "workflows", "*.yml")))
    bad = 0
    for f in files:
        for jname, rel, entries in check_workflow(f):
            bad += 1
            print(f"{os.path.relpath(f, ROOT)}: job {jname} reads {rel}, outside its sparse checkout "
                  f"({', '.join(entries)}): add it to sparse-checkout or stop reading it")
    if not bad:
        print(f"sparse_paths_lint: {len(files)} workflow(s), every path a sparse job reads is checked out")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
