#!/usr/bin/env python3
"""Check the Form 2210 penalty engines' IRS underpayment rates against irs.gov.

Why this exists
---------------
seller-books (`src/shared/penalty-2210.ts`) and ai-bookkeeper (`penalty2210.mjs`)
each carry a table of the IRS underpayment rate per calendar quarter. The IRS
sets a new rate every quarter (IRC 6621(a)(2): the federal short-term rate plus
3 points) and announces it about five weeks ahead. A quarter missing from a
table falls back to the last one on file, so the penalty is quietly wrong by
the difference until a run notices: on 2026-11-30 both tables still used 7% for
January to April 2027 a week after IR-2026-144 set it at 8%. Reading the rate
is a chore a script does as well as an agent ("software for the routine").

What it checks
--------------
1. Every quarter printed on irs.gov/payments/quarterly-interest-rates
   ("Underpayment (corporate and non-corporate)" rows) for a year a table
   covers must equal the table's rate.
2. Every quarter the page prints, from the first year a table covers on, must
   be in the table.
3. The newsroom: a release titled "Interest rates ... for the <n> quarter of
   <year>" names a quarter the page may not show yet; when the table lacks it,
   the script says so (the release's own text gives the rate; add it by hand
   with the release number as the source).

Exit 0 when every table agrees and nothing is missing, 1 on a mismatch or a
missing quarter, 2 when irs.gov cannot be read (the proxy often refuses it;
nothing is concluded then). `--page FILE` and `--newsroom FILE` read saved
copies instead of fetching (the tests use them).

    python3 platform/ci/check_irs_underpayment_rates.py
"""

from __future__ import annotations

import argparse
import html
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TABLES = [
    ROOT / "ventures/seller-books/apps/seller-books/src/shared/penalty-2210.ts",
    ROOT / "ventures/ai-bookkeeper/penalty2210.mjs",
]
RATES_URL = "https://www.irs.gov/payments/quarterly-interest-rates"
NEWSROOM_URL = "https://www.irs.gov/newsroom/news-releases-for-current-month"
ORDINAL = {"first": 1, "second": 2, "third": 3, "fourth": 4}


def text_of(raw: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", raw)))


def page_rates(raw: str) -> dict[str, float]:
    """{"YYYY-Q": rate} from the quarterly-interest-rates page (columns run 4th quarter to 1st)."""
    t = text_of(raw)
    out: dict[str, float] = {}
    for m in re.finditer(r"(\d{4}) interest rates by category", t):
        year = int(m.group(1))
        seg = t[m.end() : m.end() + 1500]
        u = re.search(
            r"Underpayment \([^)]*\)\s+([\d.]+)\s?%\s+([\d.]+)\s?%\s+([\d.]+)\s?%\s+([\d.]+)\s?%",
            seg,
        )
        if not u:
            continue
        for q, pct in zip((4, 3, 2, 1), u.groups()):
            out.setdefault(f"{year}-{q}", round(float(pct) / 100, 6))
    return out


def announced_quarters(raw: str) -> set[str]:
    """Quarters named by newsroom release titles ("... for the first quarter of 2027")."""
    t = text_of(raw)
    found = set()
    for m in re.finditer(
        r"Interest rates [a-z ]*? for the (first|second|third|fourth) quarter of (\d{4})", t, re.I
    ):
        found.add(f"{m.group(2)}-{ORDINAL[m.group(1).lower()]}")
    return found


def table_rates(source: str) -> dict[str, float]:
    """The UNDERPAYMENT_RATES object literal of a .ts or .mjs file."""
    m = re.search(r"UNDERPAYMENT_RATES[^=]*=\s*\{(.*?)\n\};", source, re.S)
    if not m:
        raise ValueError("no UNDERPAYMENT_RATES table")
    return {k: float(v) for k, v in re.findall(r'"(\d{4}-[1-4])"\s*:\s*([\d.]+)', m.group(1))}


def compare(name: str, table: dict[str, float], page: dict[str, float], announced: set[str]) -> list[str]:
    problems = []
    first_year = min(int(k[:4]) for k in table)
    for key, rate in sorted(page.items()):
        if int(key[:4]) < first_year:
            continue
        if key not in table:
            problems.append(f"{name}: {key} is {rate:.0%} on irs.gov and missing from the table")
        elif abs(table[key] - rate) > 1e-9:
            problems.append(f"{name}: {key} is {table[key]:.2%} in the table, {rate:.2%} on irs.gov")
    for key in sorted(announced - set(table)):
        if int(key[:4]) >= first_year:
            problems.append(
                f"{name}: {key} has an IRS newsroom announcement and is missing from the table "
                f"(read the release for the rate; {NEWSROOM_URL})"
            )
    return problems


def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "rate-check/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--page", type=Path, help="a saved copy of the quarterly-interest-rates page")
    ap.add_argument("--newsroom", type=Path, help="a saved copy of the newsroom's current-month list")
    ap.add_argument("--table", type=Path, action="append", help="a table file (default: both engines)")
    a = ap.parse_args(argv)
    try:
        page_raw = a.page.read_text() if a.page else fetch(RATES_URL)
        news_raw = a.newsroom.read_text() if a.newsroom else (fetch(NEWSROOM_URL) if not a.page else "")
    except OSError as e:
        print(f"irs.gov not read ({e}); nothing concluded", file=sys.stderr)
        return 2
    page = page_rates(page_raw)
    if not page:
        print("no underpayment rates found on the page (its layout changed?); nothing concluded", file=sys.stderr)
        return 2
    announced = announced_quarters(news_raw)
    problems: list[str] = []
    for path in a.table or TABLES:
        problems += compare(path.relative_to(ROOT).as_posix() if path.is_relative_to(ROOT) else str(path),
                            table_rates(path.read_text()), page, announced)
    latest = max(page)
    print(f"irs.gov prints quarters up to {latest}; newsroom announces {sorted(announced) or 'none'}")
    for p in problems:
        print(p)
    if not problems:
        print("ok: every table matches irs.gov")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
