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
then runs that binary. Only a real invocation counts: quoted strings and heredoc
bodies are blanked before matching (a run record written by heredoc quoted the
trap and was blocked, 2026-11-28), so an echo, commit message or JSON line that
mentions it passes, and so does `bash -c "npx biome"`; the direct form is the one
runs typed. Reads no network and no files but the existence of that binary.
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
HEREDOC = re.compile(r"<<-?\s*(['\"]?)(\w+)\1[^\n]*\n(.*?)(?:\n[ \t]*\2[ \t]*(?=\n|$)|\Z)", re.S)
QUOTED = re.compile(r"'[^']*'|\"(?:[^\"\\]|\\.)*\"")


def blank(text: str) -> str:
    """Spaces for every character but newlines, so offsets and lines stay put."""
    return re.sub(r"[^\n]", " ", text)


def heredoc(m: re.Match) -> str:
    a, b = m.start(3) - m.start(), m.end(3) - m.start()
    whole = m.group(0)
    return whole[:a] + blank(whole[a:b]) + whole[b:]


scan = HEREDOC.sub(heredoc, cmd)
scan = QUOTED.sub(lambda m: m.group(0)[0] + blank(m.group(0)[1:-1]) + m.group(0)[-1], scan)


def has_bin(start: str, name: str) -> bool:
    d = os.path.abspath(start)
    while True:
        if os.path.exists(os.path.join(d, "node_modules", ".bin", name)):
            return True
        parent = os.path.dirname(d)
        if parent == d:
            return False
        d = parent


for m in NPX.finditer(scan):
    name = m.group(2)
    where = cwd
    for c in CD.finditer(scan[: m.start(2)]):
        target = os.path.expanduser(cmd[c.start(1):c.end(1)].strip("'\""))
        where = os.path.join(where, target)
    if "dlx" not in m.group(0) and has_bin(where, name):
        continue
    pkg = REAL[name]
    print(f"Blocked: `npx {name}` here has no node_modules/.bin/{name}, so npm would fetch "
          f"and run the unrelated package named `{name}`, not {pkg}. Install the project's "
          f"deps first (`pnpm install --frozen-lockfile`) and use `pnpm exec {name}`, or run "
          f"the pinned version from package.json: `npx -y -p {pkg}@<version> {name} ...`."
          + (" For Biome on a venture's changed files: `python3 platform/ci/venture_lint.py`."
             if name == "biome" else ""),
          file=sys.stderr)
    sys.exit(2)
