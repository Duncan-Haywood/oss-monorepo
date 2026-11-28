#!/usr/bin/env python3
"""PreToolUse hook: refuse `npx biome` / `npx tsc` when no local binary would answer.

npx falls back to the npm package with that exact name, and these names belong to
other packages: `biome` is an unrelated 0.3.3 package (Biome ships as
@biomejs/biome), `tsc` is a stub (TypeScript ships as typescript). Four sessions
2026-11-26..28 ran `biome@0.3.3` this way, one after a prose warning in a
CLAUDE.md, and read its output as a lint result (run records, doc_friction).
Running an unvetted package is also code nobody chose to execute.

Allowed when node_modules/.bin/<name> exists in the directory the command runs in
(the hook's cwd, or the last `cd DIR` before the npx) or any parent, since npx
then runs that binary. Only a real invocation counts: an echo, commit message or
heredoc line that quotes it is left alone. Reads no network and no files but
the existence of that binary.
"""
import json, os, re, sys

REAL = {"biome": "@biomejs/biome", "tsc": "typescript"}

try:
    data = json.load(sys.stdin)
    cmd = data.get("tool_input", {}).get("command", "") or ""
    cwd = data.get("cwd") or os.getcwd()
except Exception:
    sys.exit(0)

START = r"(?:^|[;&|(\n]|\b(?:then|do|else|sudo|nohup|timeout\s+\S+)\b|!)\s*"
NPX = re.compile(START + r"(?:npx|npm\s+exec|pnpm\s+dlx)((?:\s+-{1,2}[\w-]+)*)\s+(biome|tsc)(?=\s|$|[;&|)])")
CD = re.compile(START + r"cd\s+(\"[^\"]*\"|'[^']*'|[^\s;&|)]+)")


def has_bin(start: str, name: str) -> bool:
    d = os.path.abspath(start)
    while True:
        if os.path.exists(os.path.join(d, "node_modules", ".bin", name)):
            return True
        parent = os.path.dirname(d)
        if parent == d:
            return False
        d = parent


for m in NPX.finditer(cmd):
    name = m.group(2)
    where = cwd
    for c in CD.finditer(cmd[: m.start(2)]):
        target = os.path.expanduser(c.group(1).strip("'\""))
        where = os.path.join(where, target)
    if "dlx" not in m.group(0) and has_bin(where, name):
        continue
    pkg = REAL[name]
    print(f"Blocked: `npx {name}` here has no node_modules/.bin/{name}, so npm would fetch "
          f"and run the unrelated package named `{name}`, not {pkg}. Install the project's "
          f"deps first (`pnpm install --frozen-lockfile`) and use `pnpm exec {name}`, or run "
          f"the pinned version from package.json: `npx -y -p {pkg}@<version> {name} ...`.",
          file=sys.stderr)
    sys.exit(2)
