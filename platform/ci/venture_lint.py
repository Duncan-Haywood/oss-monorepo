#!/usr/bin/env python3
"""Run the venture's pinned Biome on the files you changed, as its CI does.

Cloud clones have no node_modules, so `pnpm exec biome` fails, bare `npx biome`
fetches an unrelated 0.3.3 package (the block_npx_impostor hook refuses it), and
`biome check .` over a whole app reports findings nobody touched. Twelve run
records 2026-11-26..29 (doc_friction) spent a retry or a scratch install on this.

    python3 platform/ci/venture_lint.py                 # changed files vs origin/main
    python3 platform/ci/venture_lint.py --fix           # apply Biome's safe fixes and formatting
    python3 platform/ci/venture_lint.py --base HEAD~1   # another base
    python3 platform/ci/venture_lint.py --all cmmc      # the whole venture, as `biome ci .`

For every venture with a biome.json that the diff touches (committed since the
merge base, staged, unstaged and untracked), it reads the `@biomejs/biome` version
from that venture's package.json, uses node_modules/.bin/biome when it is
installed, and otherwise installs exactly that version once into
~/.cache/venture-lint/biome-<version> (npm, about 3 s), then runs `biome ci`
(`biome check --write` with --fix) from the venture root so its biome.json
applies. Exit 0 clean, 1 findings, 2 setup error (no npm, install failed).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(os.environ.get("VENTURE_LINT_CACHE", Path.home() / ".cache" / "venture-lint"))
EXTS = {".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx", ".json", ".jsonc", ".css"}
VERSION = re.compile(r"^\d+\.\d+\.\d+$")


def git(*args: str) -> list[str]:
    out = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True)
    if out.returncode != 0:
        return []
    return [line for line in out.stdout.splitlines() if line.strip()]


def changed_files(base: str) -> list[str]:
    """Paths changed since base (merge base when history allows), plus the working tree."""
    mb = git("merge-base", base, "HEAD")
    since = mb[0] if mb else base
    files = set(git("diff", "--name-only", "--diff-filter=ACMR", since))
    files |= set(git("diff", "--name-only", "--diff-filter=ACMR", "--cached"))
    files |= set(git("ls-files", "--others", "--exclude-standard"))
    return sorted(f for f in files if (ROOT / f).is_file())


def is_root_config(d: Path) -> bool:
    """A biome.json here that is not a nested `"root": false` one (those extend a parent)."""
    for name in ("biome.json", "biome.jsonc"):
        f = d / name
        if f.is_file():
            return not re.search(r'"root"\s*:\s*false', f.read_text(errors="replace"))
    return False


def venture_of(path: str) -> Path | None:
    """The nearest ancestor under ventures/ that holds a root biome.json."""
    p = (ROOT / path).parent
    ventures = ROOT / "ventures"
    while ventures in p.parents:
        if is_root_config(p):
            return p
        p = p.parent
    return None


def pinned_version(venture: Path) -> str | None:
    try:
        pkg = json.loads((venture / "package.json").read_text())
    except (OSError, ValueError):
        return None
    for key in ("devDependencies", "dependencies"):
        v = (pkg.get(key) or {}).get("@biomejs/biome")
        if v:
            v = v.lstrip("^~=")
            return v if VERSION.match(v) else None
    return None


def biome_bin(venture: Path) -> tuple[str | None, str]:
    local = venture / "node_modules" / ".bin" / "biome"
    if local.exists():
        return str(local), "the venture's node_modules"
    version = pinned_version(venture)
    if not version:
        return None, f"{venture.relative_to(ROOT)}/package.json pins no exact @biomejs/biome version"
    prefix = CACHE / f"biome-{version}"
    exe = prefix / "node_modules" / ".bin" / "biome"
    if not exe.exists():
        print(f"installing @biomejs/biome@{version} into {prefix} ...", file=sys.stderr)
        r = subprocess.run(
            ["npm", "install", "--prefix", str(prefix), "--no-save", "--no-audit", "--no-fund",
             "--loglevel=error", f"@biomejs/biome@{version}"],
            capture_output=True, text=True)
        if r.returncode != 0 or not exe.exists():
            return None, f"npm install @biomejs/biome@{version} failed:\n{r.stderr.strip()[-800:]}"
    return str(exe), f"@biomejs/biome@{version} (cached)"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--base", default="origin/main", help="diff base (default origin/main)")
    ap.add_argument("--fix", action="store_true", help="biome check --write instead of biome ci")
    ap.add_argument("--all", metavar="VENTURE", help="lint a whole venture (ventures/<name>), as CI's `biome ci .`")
    a = ap.parse_args(argv)

    groups: dict[Path, list[str]] = {}
    if a.all:
        v = ROOT / "ventures" / a.all
        if not is_root_config(v):
            print(f"ventures/{a.all} has no biome.json", file=sys.stderr)
            return 2
        groups[v] = ["."]
    else:
        for f in changed_files(a.base):
            if Path(f).suffix not in EXTS:
                continue
            v = venture_of(f)
            if v:
                groups.setdefault(v, []).append(str((ROOT / f).relative_to(v)))
    if not groups:
        print(f"venture_lint: no Biome-linted venture file changed since {a.base}; nothing to check")
        return 0

    worst = 0
    for v, files in sorted(groups.items()):
        exe, how = biome_bin(v)
        name = v.relative_to(ROOT)
        if not exe:
            if how.endswith("version"):  # unpinned: its CI does not run Biome either
                print(f"venture_lint: {name}: skipped, {how}")
                continue
            print(f"venture_lint: {name}: {how}", file=sys.stderr)
            worst = 2
            continue
        cmd = [exe, "check", "--write"] if a.fix else [exe, "ci"]
        if not sys.stdout.isatty():
            cmd.append("--colors=off")
        cmd += ["--no-errors-on-unmatched", "--files-ignore-unknown=true", *files]
        print(f"== {name}: {len(files) if files != ['.'] else 'all'} file(s), {how}", flush=True)
        r = subprocess.run(cmd, cwd=v)
        if r.returncode != 0:
            worst = max(worst, 1)
    print("venture_lint: clean" if worst == 0 else
          "venture_lint: findings above (rerun with --fix for the safe ones)" if worst == 1 else
          "venture_lint: setup error above")
    return worst


if __name__ == "__main__":
    sys.exit(main())
