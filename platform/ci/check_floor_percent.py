#!/usr/bin/env python3
"""Flag `Math.floor((a / b) * 100)`: a floored percent that drops a point to float error.

`(29 / 50) * 100` is 57.99999999999999 in floating point, so `Math.floor` of it
shows 57% for 29 of 50. Multiplying first, `Math.floor((a * 100) / b)`, is
exact for whole-number counts: the division of two integers is correctly
rounded, and an exact share is never rounded below its whole value. The
red-team run of 2026-12-01 found the divide-first form in four paid-product
summaries: PayApps' schedule percent complete (one activity at 29% read 28%),
closeout delivered share (29 of 50 read 57%), punch-list accepted share (57 of
100 read 56%) and CMMC's ISO 9001 readiness (4 in place and 21 partial of 25
read 57%, not 58%).

The check reads every non-test .ts/.tsx/.js/.mjs under ventures/ and
platform/, takes each `Math.floor(...)` argument (balanced parentheses), and
flags it when the argument is `<something with a division> * 100` or
`... * 100 / ...` where the division comes first. `Math.round` and `Math.ceil`
are left alone: ceil has the mirror problem but no repository copy, and
round only moves on a .5 boundary that float error rarely reaches.

Usage: python3 platform/ci/check_floor_percent.py [root ...]   (exit 1 lists each hit)
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SUFFIXES = {".ts", ".tsx", ".js", ".mjs"}
SKIP_PARTS = {"node_modules", ".next", "dist", "build", "vendor", ".wrangler", "coverage"}
CALL = "Math.floor("
TIMES_100 = re.compile(r"\*\s*100\s*$")


def floor_args(text):
    """(offset, argument) for each Math.floor( ... ) call, the argument with balanced parentheses."""
    start = 0
    while True:
        i = text.find(CALL, start)
        if i < 0:
            return
        j = i + len(CALL)
        depth = 1
        k = j
        while k < len(text) and depth:
            if text[k] == "(":
                depth += 1
            elif text[k] == ")":
                depth -= 1
            k += 1
        if depth == 0:
            yield i, text[j:k - 1]
        start = j


def strip_comments_and_strings(expr):
    # A `/` inside a string or a regex literal is not a division; the arguments this check
    # cares about are arithmetic, so dropping quoted text is enough.
    return re.sub(r"'(?:[^'\\\n]|\\.)*'|\"(?:[^\"\\\n]|\\.)*\"|`(?:[^`\\]|\\.)*`", "''", expr)


def divides_then_scales(arg):
    """True for `(a / b) * 100` and `a / b * 100`: a division, then the whole times 100."""
    a = strip_comments_and_strings(arg).strip()
    m = TIMES_100.search(a)
    if not m:
        return False
    left = a[: m.start()]
    if "/" not in left:
        return False
    # `(x * 100) / y * 100`-like forms would be odd; any division left of the final `* 100`
    # means the ratio is rounded before it is scaled.
    return True


def hits_in(path):
    try:
        text = path.read_text(encoding="utf-8")
    except (UnicodeDecodeError, OSError):
        return []
    if CALL not in text:
        return []
    out = []
    for off, arg in floor_args(text):
        if divides_then_scales(arg):
            line = text.count("\n", 0, off) + 1
            out.append((line, f"Math.floor({' '.join(arg.split())})"))
    return out


def scan(roots):
    found = []
    for root in roots:
        root = pathlib.Path(root)
        files = [root] if root.is_file() else sorted(root.rglob("*"))
        for p in files:
            if p.suffix not in SUFFIXES or not p.is_file():
                continue
            if SKIP_PARTS & set(p.parts) or ".test." in p.name or ".spec." in p.name:
                continue
            for line, expr in hits_in(p):
                found.append((p, line, expr))
    return found


def main(argv):
    roots = argv or [str(ROOT / "ventures"), str(ROOT / "platform")]
    found = scan(roots)
    for p, line, expr in found:
        try:
            shown = p.resolve().relative_to(ROOT)
        except ValueError:
            shown = p
        print(f"{shown}:{line}: {expr} floors a float ratio; write Math.floor((a * 100) / b)")
    if found:
        print(f"{len(found)} floored percent(s) divide before scaling "
              "((29 / 50) * 100 is 57.99999999999999, so 29 of 50 shows 57%)")
        return 1
    print("check_floor_percent: no Math.floor((a / b) * 100) in ventures/ or platform/")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
