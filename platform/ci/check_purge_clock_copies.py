#!/usr/bin/env python3
"""Fail when the landing sites' copies of the sign-up purge clock drift apart.

Four paid products' landing sites (seller-books-site, cmmc-site, einvoice-site,
payapps-site) each carry a copy of `purge-clock` (a Durable Object alarm that
deletes never-confirmed early-access sign-ups every day, which is what keeps
each privacy page's "deleted after 30 days" promise). Each file says "keep them
alike", and nothing checked it. On 2026-11-29 the red team found the same test
gaps in every copy (the daily period and first purge had only lower bounds, so
an alarm 1000x too short or a day 2% long passed), and patched them in all four
test files; a later fix that reaches one copy and not its siblings would leave
the others open with no signal.

So this check holds:
  * every `purge-clock.mjs` byte-identical;
  * every `purge-clock.ts` to export the same constants, with the same values,
    as the `.mjs` copies;
  * every copy's test file to carry the same test titles as the other copies'
    tests in the same language (the `.mjs` tests among themselves; payapps's
    vitest file words its cases its own way), so a guard added beside one copy
    is added beside all.

    python3 platform/ci/check_purge_clock_copies.py      # exit 1 on drift
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
CONST = re.compile(r"^export const (\w+)(?:: \w+)? = (.+?);\s*$", re.M)
# node:test `test("...")` and vitest `it("...")`; titles are compared without case or punctuation.
TITLE = re.compile(r"""^\s*(?:test|it)\(\s*(["'`])(.+?)\1""", re.M)


def sources(repo: Path = REPO) -> list[Path]:
    out = []
    for p in (repo / "ventures").rglob("purge-clock.*"):
        if "node_modules" in p.parts or ".test." in p.name or p.suffix not in (".mjs", ".ts"):
            continue
        out.append(p)
    return sorted(out)


def test_for(src: Path) -> Path | None:
    stem = "purge-clock.test" + src.suffix
    for d in (src.parent, src.parent / "test", src.parent.parent / "test",
              src.parent.parent.parent / "test" / "unit", src.parent.parent / "test" / "unit"):
        if (d / stem).is_file():
            return d / stem
    return None


def consts(text: str) -> dict[str, str]:
    return {m[1]: m[2].strip() for m in CONST.finditer(text)}


def titles(text: str) -> set[str]:
    return {re.sub(r"[^a-z0-9]+", " ", m[2].lower()).strip() for m in TITLE.finditer(text)}


def drift(srcs: list[Path], repo: Path = REPO) -> list[str]:
    errors: list[str] = []
    rel = lambda p: str(p.relative_to(repo))  # noqa: E731
    mjs = [p for p in srcs if p.suffix == ".mjs"]
    variants: dict[bytes, list[Path]] = {}
    for p in mjs:
        variants.setdefault(p.read_bytes(), []).append(p)
    if len(variants) > 1:
        groups = "; ".join(", ".join(rel(p) for p in ps) for ps in variants.values())
        errors.append(f"purge-clock.mjs copies differ ({groups}); port the change to every copy")
    if mjs:
        want = consts(mjs[0].read_text())
        for p in srcs:
            if p.suffix == ".ts" and consts(p.read_text()) != want:
                errors.append(f"{rel(p)}: exported constants {consts(p.read_text())} differ from "
                              f"{rel(mjs[0])} {want}")
    tests = {}
    for p in srcs:
        t = test_for(p)
        if t is None:
            errors.append(f"{rel(p)}: no purge-clock.test{p.suffix} beside it")
        else:
            tests[t] = titles(t.read_text())
    for suffix in sorted({t.suffix for t in tests}):
        same = {t: v for t, v in tests.items() if t.suffix == suffix}
        every = set().union(*same.values())
        for t, have in sorted(same.items()):
            for title in sorted(every - have):
                errors.append(f"{rel(t)}: lacks the test {title!r} that a sibling copy's test has")
    return errors


def main() -> int:
    srcs = sources()
    if len(srcs) < 2:
        print(f"check_purge_clock_copies: {len(srcs)} copy found, nothing to compare")
        return 0
    errors = drift(srcs)
    for e in errors:
        print(f"error: {e}")
    print(f"check_purge_clock_copies: {len(srcs)} copies, {len(errors)} problem(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
