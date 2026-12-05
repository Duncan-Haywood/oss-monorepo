#!/usr/bin/env python3
"""Flag money parsers where a second minus sign cancels the first.

The pattern is `if (s.startsWith("-")) { neg = !neg; ... }` after an
accounting-parentheses check has already set `neg = true`. It reads "(-5.00)"
or "-5.00-" as +5.00: a refund, credit or deduct line imported as a sale,
charge or add, with no error. A doubled sign is malformed; the fix refuses
it (`if (neg) return null; neg = true;`).

On 2026-12-05 (red-team run) it was in payapps (parseDollarsToCents,
readMoney, readFixed), seller-books (parseMoney, every marketplace importer)
and about 35 free tools. Those in the two for-profit products and three free
tools were fixed that day; the rest are listed in KNOWN below as a ratchet:

- a file not in KNOWN that toggles a sign on a minus fails this check;
- a file in KNOWN that no longer does fails too, so the entry is removed and
  the list only shrinks.

A line is flagged when it assigns `neg = !neg` (or `negative`, `isNeg`) and
it or the line before tests for a "-" (startsWith/endsWith "-", /^-/, /-$/).
Toggles on "DR" suffixes (a debit marker, not a sign) and on "!" (sudoers
negation) are not.

    python3 platform/ci/check_sign_toggle.py      # exit 1 on a new or stale hit

No arguments: platform/ci/unwired_checks.py runs it on every venture PR.
"""
import re
import sys
from pathlib import Path
from repo_files import ls_files

ROOT = Path(__file__).resolve().parents[2]
TOGGLE = re.compile(r"\b(neg|negative|isNeg|isNegative)\s*=\s*!\s*\1\b")
MINUS_TEST = re.compile(r"""startsWith\(\s*["']-["']\s*\)|endsWith\(\s*["']-["']\s*\)|/\^-/|/-\$/""")
EXTS = (".mjs", ".js", ".ts", ".tsx")

# Free tools that still cancel a doubled sign (2026-12-05). Fix one, add a
# test for "(-5)", and delete its line here.
KNOWN = frozenset({
    "ventures/3pl-invoice-audit-checker/calc.mjs",
    "ventures/ai-bookkeeper/eval/oklahoma-pcard.mjs",
    "ventures/appointment-no-show-analyzer/calc.mjs",
    "ventures/auto-repair-effective-labor-rate/ro-import.mjs",
    "ventures/aws-bill-change-explainer/engine.mjs",
    "ventures/bank-csv-to-qbo-converter/calc.mjs",
    "ventures/benford-audit/benford.mjs",
    "ventures/ca-crypto-acb-calculator/calc.mjs",
    "ventures/donor-acknowledgment-letter-generator/calc.mjs",
    "ventures/ebay-payout-to-journal/calc.mjs",
    "ventures/ebay-promoted-listings-roi-analyzer/calc.mjs",
    "ventures/etsy-ads-roi-analyzer/calc.mjs",
    "ventures/exemption-certificate-audit-check/calc.mjs",
    "ventures/insurance-commission-reconciler/calc.mjs",
    "ventures/medical-bill-error-checker/calc.mjs",
    "ventures/mortgage-escrow-analysis-checker/calc.mjs",
    "ventures/parcel-late-delivery-refund-finder/calc.mjs",
    "ventures/pay-app-guides/colog.mjs",
    "ventures/pay-application-generator/calc.mjs",
    "ventures/pay-application-generator/sheet.mjs",
    "ventures/qif-file-check/calc.mjs",
    "ventures/quickbooks-iif-file-check/calc.mjs",
    "ventures/sales-export-to-journal/engines/ebay.mjs",
    "ventures/service-hourly-yield-analyzer/calc.mjs",
    "ventures/uk-crypto-cgt-calculator/calc.mjs",
    "ventures/wage-garnishment-limit-calculator/calc.mjs",
    "ventures/xero-bank-statement-csv-check/calc.mjs",
})


def hits_in(text):
    """1-based line numbers where a minus test toggles a sign flag."""
    lines = text.splitlines()
    out = []
    for i, line in enumerate(lines):
        if not TOGGLE.search(line):
            continue
        near = line if i == 0 else lines[i - 1] + "\n" + line
        if MINUS_TEST.search(near):
            out.append(i + 1)
    return out


def candidates():
    for rel in ls_files(ROOT, "ventures"):
        if (rel.endswith(EXTS) and ".test." not in rel and "/node_modules/" not in rel
                and "/dist/" not in rel and "/vendor/" not in rel):
            yield rel


def scan():
    found = {}
    for rel in candidates():
        try:
            text = (ROOT / rel).read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        lines = hits_in(text)
        if lines:
            found[rel] = lines
    return found


def main():
    found = scan()
    new = sorted(set(found) - KNOWN)
    stale = sorted(KNOWN - set(found))
    for rel in new:
        print(f"{rel}:{found[rel][0]}: a second minus sign flips the sign back, so \"(-5)\" reads as +5; "
              "refuse it instead (if (neg) return null; neg = true;)")
    for rel in stale:
        print(f"{rel}: no longer toggles a sign; delete it from KNOWN in platform/ci/check_sign_toggle.py")
    if new or stale:
        return 1
    print(f"check_sign_toggle: ok ({len(KNOWN)} known free-tool parser(s) left to fix)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
