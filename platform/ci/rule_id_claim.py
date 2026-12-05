#!/usr/bin/env python3
"""Claim the next free checker rule id (INV-079, XR-017) before writing the rule.

Parallel einvoice-preflight runs each grep main for the highest INV-0NN and take the next
one, so open PRs collide: on 2026-12-02 four open PRs each added an INV-076 (and several an
INV-073 or INV-074) for different rules, and one run took INV-078 only after grepping open
PR diffs by hand (run record 2026-12-02-session_01E5sJKkMM1wXTXQairirE1q). No test catches
two rules sharing an id, because the ids are plain strings spread over ubl.mjs, cii.mjs,
tax.mjs and the Python CLI; a duplicate merges silently and a customer's report then means
two things by one code.

    python3 platform/ci/rule_id_claim.py INV            # next free id, and what is taken
    python3 platform/ci/rule_id_claim.py INV --claim    # claim it (prints the id; exit 0)
    python3 platform/ci/rule_id_claim.py XR --claim --note "BG-15 deliver-to gaps"

An id counts as taken when it appears on origin/main under --dir (default: both einvoice
editions), in an open PR's title or body (one GitHub search), or as a claim branch
`claim/rule-ids/<prefix>-<NNN>` (create-only, the same mechanism roadmap_claim.py uses, so
the second run's push fails and it moves to the next number). Only ids of exactly three
digits count: INV-1001 and INV-2026 are invoice numbers in fixtures, not rules. The
sequence ends at the first gap wider than GAP numbers, so a stray far-off id does not drag
the next pick up. Holes below the top (an id a closed PR never landed) are listed but never
handed out, since an abandoned branch may still use them. Claims do not expire: a claimed
id that never lands is a harmless hole. Re-running --claim in the same session prints the
id you already hold. Exit codes: 0 ok, 2 git or usage error, 3 GitHub unreadable (the pick
would ignore open PRs; pass --no-github to accept that).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import roadmap_claim as rc  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DIRS = ("ventures/einvoice-preflight", "ventures/einvoice-pro")
CLAIM_PREFIX = "claim/rule-ids/"
GAP = 10  # a jump wider than this ends the rule sequence (XR-016 then XR-4419)


def id_re(prefix: str) -> re.Pattern:
    return re.compile(rf"(?<![A-Za-z0-9-]){re.escape(prefix)}-(\d{{3}})(?!\d)")


def ids_in(text: str, prefix: str) -> set[int]:
    return {int(m) for m in id_re(prefix).findall(text)}


def sequence_top(used: set[int], gap: int = GAP) -> int:
    """Highest id of the run that starts near 1 and has no gap wider than `gap`."""
    top = 0
    for n in sorted(x for x in used if x > 0):
        if n - top > gap:
            break
        top = n
    return top


def holes(used: set[int], top: int) -> list[int]:
    return [n for n in range(1, top) if n not in used]


def parse_claims(ls_remote: str, prefix: str) -> dict[int, str]:
    """{id number: sha} for claim branches of this prefix."""
    lead = f"refs/heads/{CLAIM_PREFIX}{prefix.lower()}-"
    out: dict[int, str] = {}
    for line in ls_remote.splitlines():
        parts = line.split()
        if len(parts) == 2 and parts[1].startswith(lead):
            num = parts[1][len(lead):]
            if num.isdigit():
                out[int(num)] = parts[0]
    return out


def ref_for(prefix: str, n: int) -> str:
    return f"refs/heads/{CLAIM_PREFIX}{prefix.lower()}-{n:03d}"


def main_ids(repo: Path, prefix: str, dirs: list[str]) -> set[int] | None:
    base = "origin/main" if rc.git(str(repo), "rev-parse", "-q", "--verify", "origin/main").returncode == 0 else "HEAD"
    r = rc.git(str(repo), "grep", "-hoE", rf"\b{prefix}-[0-9]{{3}}\b", base, "--", *dirs)
    if r.returncode not in (0, 1):
        return None
    return ids_in(r.stdout.replace(f"{base}:", " "), prefix)


def open_pr_ids(repo: Path, prefix: str) -> dict[int, list[int]] | None:
    """{id: [PR numbers]} for ids named in open PRs' titles or bodies; None if unreadable."""
    url = rc.git(str(repo), "remote", "get-url", "origin").stdout.strip()
    m = re.search(r"(?:github\.com[:/]|/git/)([^/\s]+)/([^/\s]+?)(?:\.git)?/?$", url)
    if not m:
        return None
    q = f"repo:{m.group(1)}/{m.group(2)} is:pr is:open {prefix} in:title,body"
    out: dict[int, list[int]] = {}
    for page in (1, 2, 3):
        try:
            r = subprocess.run(["gh", "api", "-X", "GET", "search/issues", "-f", f"q={q}",
                                "-f", "per_page=100", "-f", f"page={page}"],
                               capture_output=True, text=True, timeout=30)
        except (OSError, subprocess.TimeoutExpired):
            return None
        if r.returncode != 0:
            return None
        try:
            items = json.loads(r.stdout).get("items", [])
        except ValueError:
            return None
        for it in items:
            for n in ids_in(f"{it.get('title') or ''}\n{it.get('body') or ''}", prefix):
                out.setdefault(n, []).append(it["number"])
        if len(items) < 100:
            break
    return out


def remote_claims(repo: Path, prefix: str) -> dict[int, str] | None:
    r = rc.git(str(repo), "ls-remote", "origin", f"refs/heads/{CLAIM_PREFIX}{prefix.lower()}-*")
    return parse_claims(r.stdout, prefix) if r.returncode == 0 else None


def my_claim(repo: Path, prefix: str, claims: dict[int, str], used: set[int],
             tag: str | None) -> int | None:
    """An id this session already claimed that main does not use yet."""
    if not tag:
        return None
    for n in sorted(claims):
        if n in used:
            continue
        ref = ref_for(prefix, n)
        rc.git(str(repo), "fetch", "-q", "--no-tags", "--depth=1", "origin",
               f"+{ref}:refs/rule-id-claims/{ref.rsplit('/', 1)[1]}")
        msg = rc.git(str(repo), "log", "-1", "--format=%B", claims[n]).stdout
        if rc.is_mine(msg, tag):
            return n
    return None


def run(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("prefix", help="rule id prefix, e.g. INV or XR")
    ap.add_argument("--dir", action="append", help="directory whose ids count (repeatable); "
                    f"default {' and '.join(DEFAULT_DIRS)}")
    ap.add_argument("--claim", action="store_true", help="claim the next free id")
    ap.add_argument("--note", default="", help="what the rule checks (goes in the claim)")
    ap.add_argument("--no-github", action="store_true", help="skip the open-PR search")
    ap.add_argument("--repo", type=Path, default=ROOT)
    a = ap.parse_args(argv)
    prefix = a.prefix.upper()
    if not re.fullmatch(r"[A-Z]{1,8}", prefix):
        print(f"prefix must be letters, got {a.prefix!r}", file=sys.stderr)
        return 2
    dirs = a.dir or list(DEFAULT_DIRS)

    on_main = main_ids(a.repo, prefix, dirs)
    if on_main is None:
        print("could not read origin/main (git grep failed)", file=sys.stderr)
        return 2
    in_prs: dict[int, list[int]] = {}
    if not a.no_github:
        got = open_pr_ids(a.repo, prefix)
        if got is None:
            print("GitHub search failed, so open PRs' ids are unknown; rerun with --no-github to "
                  "pick from main and claims alone.", file=sys.stderr)
            return 3
        in_prs = got
    claims = remote_claims(a.repo, prefix)
    if claims is None:
        print("could not list claim branches (git ls-remote failed)", file=sys.stderr)
        return 2

    tag = rc.run_tag()
    if a.claim:
        mine = my_claim(a.repo, prefix, claims, on_main, tag)
        if mine is not None:
            print(f"YOURS {prefix}-{mine:03d} (claimed earlier in this session)")
            return 0

    used = on_main | set(in_prs) | set(claims)
    main_top = sequence_top(on_main)
    top = sequence_top(used)
    nxt = top + 1
    print(f"{prefix} on main: up to {prefix}-{main_top:03d}"
          + (f"; holes {', '.join(f'{prefix}-{n:03d}' for n in holes(on_main, main_top))} (not handed out)"
             if holes(on_main, main_top) else ""))
    for n in sorted(x for x in in_prs if x > main_top):
        print(f"  {prefix}-{n:03d} named in open PR " + ", ".join(f"#{p}" for p in sorted(set(in_prs[n]))))
    for n in sorted(x for x in claims if x > main_top and x not in in_prs):
        print(f"  {prefix}-{n:03d} claimed (no open PR names it yet)")
    if not a.claim:
        print(f"Next free: {prefix}-{nxt:03d}. Claim it: python3 platform/ci/rule_id_claim.py {prefix} --claim")
        return 0

    for n in range(nxt, nxt + 20):
        if n in used:
            continue
        msg = f"claim {prefix}-{n:03d}" + (f": {a.note}" if a.note else "") + (f" {{run {tag}}}" if tag else "")
        if rc.push_claim(str(a.repo), ref_for(prefix, n), msg):
            print(f"CLAIMED {prefix}-{n:03d}")
            return 0
        if n in (remote_claims(a.repo, prefix) or {}):
            print(f"  {prefix}-{n:03d} TAKEN by another run just now; trying the next")
            continue
        print(f"PUSH FAILED for {prefix}-{n:03d}: {rc.LAST_PUSH_ERR[:200]}", file=sys.stderr)
        return 2
    print("20 ids in a row were taken while claiming; something is wrong", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(run())
