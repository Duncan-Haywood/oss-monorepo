#!/usr/bin/env python3
"""Run `biome ci` over the files this branch changed, where a venture workflow lints them.

    python3 platform/ci/venture_lint.py               # changed vs merge base with origin/main
    python3 platform/ci/venture_lint.py --fix         # `biome check --write`: formatting and safe fixes
    python3 platform/ci/venture_lint.py --list        # print the commands, run nothing
    python3 platform/ci/venture_lint.py FILE ...      # these files instead
    python3 platform/ci/venture_lint.py --all cmmc    # every linted path of one venture, as CI does

Why: payapps, jobshop-quote, cmmc and seller-books lint with `pnpm exec biome ci`
in their workflows, and no local check ran it. `venture-preflight.mjs` and
`run_venture_tests.py` said clean, the lint failed first in CI, and runs
learned the working command by trial: `npx biome` fetches an unrelated
package (the block_npx_impostor hook refuses it), a fresh clone has no
node_modules, and a whole-app check prints old findings (about twenty run
records, 2026-11-26..30). `run_venture_tests.py --changed` calls lint() too.

What it does: reads every `biome ci <paths>` step in .github/workflows
(working directory included, via run_workflow_locally.collect), keeps the
changed files under those paths, and runs the Biome version pinned in the
nearest package.json (`node_modules/.bin/biome` when installed, else that exact
version installed once into ~/.cache/venture-lint/biome-<version>, npm, about
3 s) from the directory holding the nearest biome.json, so the venture's own
config and ignores apply. Exit 0 clean or nothing to lint, 1 a lint finding,
2 Biome could not run.

This file merges biome_changed.py and the first venture_lint.py, which two
runs built in parallel on 2026-11-29 (#20512, #20509); only the
workflow-driven file choice survives, so a venture CI does not lint is not
linted here either.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shlex
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github" / "workflows"
CACHE = Path(os.environ.get("VENTURE_LINT_CACHE", Path.home() / ".cache" / "venture-lint"))
BIOME_CI = re.compile(r"(?:^|[;&|]\s*|\n\s*)(?:pnpm\s+exec\s+|npx\s+)?biome\s+ci\b([^\n;&|]*)")
VERSION = re.compile(r"^\d+\.\d+\.\d+$")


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


def biome_bin(cfg: Path, version, install=True):
    """(executable, how) for the Biome that lints under cfg, or (None, why not).

    The installed node_modules/.bin/biome when there is one, else the pinned version
    from a per-version cache. Not `npx -y -p ...`: the auto-mode classifier refused
    that form after the npx hook suggested it (run records 2026-11-29), and the
    cache makes the second run instant."""
    local = next((d / "node_modules" / ".bin" / "biome" for d in [cfg, *cfg.parents]
                  if d.is_relative_to(ROOT) and (d / "node_modules" / ".bin" / "biome").exists()),
                 None)
    if local:
        return str(local), "node_modules"
    if not version or not VERSION.match(version):
        return None, f"no exact @biomejs/biome version pinned for {cfg.relative_to(ROOT)} ({version!r})"
    prefix = CACHE / f"biome-{version}"
    exe = prefix / "node_modules" / ".bin" / "biome"
    if not exe.exists() and install:
        try:
            r = subprocess.run(
                ["npm", "install", "--prefix", str(prefix), "--no-save", "--no-audit", "--no-fund",
                 "--loglevel=error", f"@biomejs/biome@{version}"],
                capture_output=True, text=True, timeout=300)
            err = r.stderr.strip()[-800:]
        except (OSError, subprocess.TimeoutExpired) as exc:
            err = f"{type(exc).__name__}: {exc}"
        if not exe.exists():
            return None, f"npm install @biomejs/biome@{version} failed (registry refused?):\n{err}"
    return str(exe), f"@biomejs/biome@{version}, cached"


def command(exe: str, files, fix=False):
    head = [exe, "check", "--write"] if fix else [exe, "ci"]
    return head + ["--colors=off", "--no-errors-on-unmatched", "--files-ignore-unknown=true", *files]


def changed_paths(base_ref="origin/main"):
    found = subprocess.run(["git", "merge-base", base_ref, "HEAD"], cwd=ROOT,
                           capture_output=True, text=True)
    base = found.stdout.strip()
    if found.returncode != 0 or not base:
        raise SystemExit(f"venture_lint: no merge base with {base_ref} "
                         "(python3 platform/ci/fetch_ref.py main), or name the files")
    run = lambda *a: subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True,
                                    check=True).stdout.splitlines()
    return run("diff", "--name-only", "--diff-filter=d", base, "--", "ventures") + \
        run("ls-files", "--others", "--exclude-standard", "--", "ventures")


def venture_paths(slug: str, roots) -> list[str]:
    """Every tracked file under the venture's linted roots (--all)."""
    mine = [r for r in roots if r == f"ventures/{slug}" or r.startswith(f"ventures/{slug}/")]
    if not mine:
        return []
    return subprocess.run(["git", "ls-files", "--", *mine], cwd=ROOT, capture_output=True,
                          text=True).stdout.splitlines()


def lint(paths, list_only=False, out=print, fix=False):
    """Lint `paths` (repo-relative); returns 0 clean or nothing to lint, 1 a
    finding, 2 Biome could not run (no npm registry, say)."""
    work = groups(paths, lint_roots())
    if not work:
        out("biome: no changed file is under a workflow's `biome ci` paths; nothing to lint")
        return 0
    worst = 0
    verb = "biome check --write" if fix else "biome ci"
    for (cfg, version), files in sorted(work.items()):
        where = cfg.relative_to(ROOT)
        if list_only:
            exe, _ = biome_bin(cfg, version, install=False)
            out(f"(cd {where} && {shlex.quote(exe or f'<@biomejs/biome@{version}>')} "
                f"{verb.split(' ', 1)[1]} ... ({len(files)} file(s)))")
            continue
        exe, how = biome_bin(cfg, version)
        if exe is None:
            out(f"NOT RUN {verb} in {where}: {how}")
            worst = max(worst, 2)
            continue
        try:
            res = subprocess.run(command(exe, files, fix), cwd=cfg, capture_output=True,
                                 text=True, timeout=300)
            text, rc = res.stdout + res.stderr, res.returncode
        except (OSError, subprocess.TimeoutExpired) as exc:
            text, rc = f"{type(exc).__name__}: {exc}", 2
        text = text.strip()
        if rc == 0:
            out(f"ok   {verb} in {where} ({len(files)} file(s), {how})")
            continue
        if re.search(r"^Checked \d+ file", text, re.M):
            hint = "" if fix else "; `python3 platform/ci/venture_lint.py --fix` applies formatting and safe fixes"
            out(f"FAIL {verb} in {where} ({len(files)} file(s){hint}):\n{text[-4000:]}")
            worst = max(worst, 1)
        else:
            out(f"NOT RUN {verb} in {where}: Biome did not start:\n{text[-1500:]}")
            worst = max(worst, 2)
    return worst


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("files", nargs="*", help="repo-relative files (default: changed vs origin/main)")
    ap.add_argument("--base", default="origin/main")
    ap.add_argument("--fix", action="store_true", help="biome check --write instead of biome ci")
    ap.add_argument("--all", metavar="VENTURE", help="every file under the venture's linted paths")
    ap.add_argument("--list", action="store_true", help="print the commands and run nothing")
    args = ap.parse_args(argv)
    if args.all:
        paths = venture_paths(args.all, lint_roots())
        if not paths:
            print(f"venture_lint: no workflow runs `biome ci` under ventures/{args.all}", file=sys.stderr)
            return 2
    else:
        paths = args.files or changed_paths(args.base)
    return lint(paths, args.list, fix=args.fix)


if __name__ == "__main__":
    sys.exit(main())
