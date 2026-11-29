#!/usr/bin/env python3
"""Run `biome ci` over the files this branch changed, where a venture workflow lints them.

    python3 platform/ci/biome_changed.py            # changed vs merge base with origin/main
    python3 platform/ci/biome_changed.py --list     # print the commands, run nothing
    python3 platform/ci/biome_changed.py FILE ...   # these files instead

Why: payapps, jobshop-quote, cmmc and seller-books lint with `pnpm exec biome ci`
in their workflows, and no local check ran it. `venture-preflight.mjs` and
`run_venture_tests.py` said clean, the lint failed first in CI, and runs
learned the working command by trial: `npx biome` fetches an unrelated
package (the block_npx_impostor hook refuses it), a fresh clone has no
node_modules, and a whole-app check prints old findings (three run records,
2026-11-29).

What it does: reads every `biome ci <paths>` step in .github/workflows
(working directory included, via run_workflow_locally.collect), keeps the
changed files under those paths, and runs the Biome version pinned in the
nearest package.json (`node_modules/.bin/biome` when installed, else
`npx -y -p @biomejs/biome@<version>`, about 3 s) from the directory holding
the nearest biome.json, so the venture's own config and ignores apply.
Exit 0 clean or nothing to lint, 1 a lint finding, 2 Biome could not run.
"""
from __future__ import annotations

import argparse
import json
import re
import shlex
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github" / "workflows"
BIOME_CI = re.compile(r"(?:^|[;&|]\s*|\n\s*)(?:pnpm\s+exec\s+|npx\s+)?biome\s+ci\b([^\n;&|]*)")


def lint_roots(workflows=WORKFLOWS):
    """Repo-relative paths that some workflow step runs `biome ci` over."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import run_workflow_locally as rwl
    roots = set()
    for wf in sorted(workflows.glob("*.yml")):
        text = wf.read_text(encoding="utf-8", errors="replace")
        if "biome ci" not in text:
            continue
        try:
            steps, _ = rwl.collect(rwl.load_workflow(str(wf)))
        except Exception:
            continue
        for step in steps:
            for m in BIOME_CI.finditer(step.run):
                args = [a for a in shlex.split(m.group(1)) if not a.startswith("-")] or ["."]
                for a in args:
                    roots.add(_norm(Path(step.workdir or ".") / a))
    return sorted(roots)


def _norm(p: Path) -> str:
    parts = []
    for part in p.parts:
        if part in ("", "."):
            continue
        if part == "..":
            parts and parts.pop()
        else:
            parts.append(part)
    return "/".join(parts)


def under(path: str, roots) -> bool:
    return any(r == "" or path == r or path.startswith(r + "/") for r in roots)


def nearest(path: str, name: str, root=ROOT, stop="ventures"):
    """The closest `name` file in path's directory or above, inside ventures/."""
    d = (root / path).parent
    while d != root and d.name != stop:
        if (d / name).is_file():
            return d
        d = d.parent
    return None


def pinned_version(path: str, root=ROOT):
    """The @biomejs/biome version in the nearest package.json that names it."""
    d = (root / path).parent
    while d != root and d.name != "ventures":
        pkg = d / "package.json"
        if pkg.is_file():
            try:
                data = json.loads(pkg.read_text())
            except ValueError:
                data = {}
            for key in ("devDependencies", "dependencies"):
                v = (data.get(key) or {}).get("@biomejs/biome")
                if v:
                    return v.lstrip("^~=")
        d = d.parent
    return None


def groups(paths, roots, root=ROOT):
    """{(config dir, version): [paths relative to it]} for the files to lint."""
    out = {}
    for p in sorted(set(paths)):
        if not under(p, roots) or not (root / p).is_file():
            continue
        cfg = nearest(p, "biome.json", root) or nearest(p, "biome.jsonc", root)
        if cfg is None:
            continue
        key = (cfg, pinned_version(p, root))
        out.setdefault(key, []).append(str((root / p).relative_to(cfg)))
    return out


def command(cfg: Path, version, files):
    local = next((d / "node_modules" / ".bin" / "biome" for d in [cfg, *cfg.parents]
                  if d.is_relative_to(ROOT) and (d / "node_modules" / ".bin" / "biome").exists()),
                 None)
    head = [str(local)] if local else ["npx", "-y", "-p", f"@biomejs/biome@{version or 'latest'}", "biome"]
    return head + ["ci", "--colors=off", "--no-errors-on-unmatched", "--files-ignore-unknown=true", *files]


def changed_paths(base_ref="origin/main"):
    found = subprocess.run(["git", "merge-base", base_ref, "HEAD"], cwd=ROOT,
                           capture_output=True, text=True)
    base = found.stdout.strip()
    if found.returncode != 0 or not base:
        raise SystemExit(f"biome_changed: no merge base with {base_ref} "
                         "(python3 platform/ci/fetch_ref.py main), or name the files")
    run = lambda *a: subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True,
                                    check=True).stdout.splitlines()
    return run("diff", "--name-only", "--diff-filter=d", base, "--", "ventures") + \
        run("ls-files", "--others", "--exclude-standard", "--", "ventures")


def lint(paths, list_only=False, out=print):
    """Lint `paths` (repo-relative); returns 0 clean or nothing to lint, 1 a
    finding, 2 Biome could not run (no npm registry, say)."""
    work = groups(paths, lint_roots())
    if not work:
        out("biome: no changed file is under a workflow's `biome ci` paths; nothing to lint")
        return 0
    worst = 0
    for (cfg, version), files in sorted(work.items()):
        cmd = command(cfg, version, files)
        where = cfg.relative_to(ROOT)
        if list_only:
            out(f"(cd {where} && {' '.join(shlex.quote(c) for c in cmd[:7])} ... "
                f"({len(files)} file(s)))")
            continue
        try:
            res = subprocess.run(cmd, cwd=cfg, capture_output=True, text=True, timeout=300)
            text, rc = res.stdout + res.stderr, res.returncode
        except (OSError, subprocess.TimeoutExpired) as exc:
            text, rc = f"{type(exc).__name__}: {exc}", 2
        text = "\n".join(l for l in text.strip().splitlines() if not l.startswith("npm notice"))
        if rc == 0:
            out(f"ok   biome ci in {where} ({len(files)} file(s))")
            continue
        if re.search(r"^Checked \d+ file", text, re.M):
            out(f"FAIL biome ci in {where} ({len(files)} file(s); `biome check --write <file>` "
                f"there fixes formatting and safe fixes):\n{text[-4000:]}")
            worst = 1
        else:
            out(f"NOT RUN biome ci in {where}: Biome did not start (npm registry refused?):\n"
                f"{text[-1500:]}")
            worst = max(worst, 2)
    return worst


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("files", nargs="*", help="repo-relative files (default: changed vs origin/main)")
    ap.add_argument("--base", default="origin/main")
    ap.add_argument("--list", action="store_true", help="print the commands and run nothing")
    args = ap.parse_args(argv)
    return lint(args.files or changed_paths(args.base), args.list)


if __name__ == "__main__":
    sys.exit(main())
