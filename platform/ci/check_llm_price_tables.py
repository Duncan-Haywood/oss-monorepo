#!/usr/bin/env python3
"""Fail when two copies of the Claude price table price the same model differently.

Paid products meter their AI spend from a `MODEL_PRICES` table: each copy of
`packages/billing/src/cost-model.ts` (plan cost checks) and the app-level
`src/worker/ports/llm-pricing.ts` in cmmc and jobshop-quote (the live spend
meter behind daily caps). On 2026-12-05 the red team found every copy priced a
Claude Haiku 5.5 prompt over 100K tokens on the short rate card, a fifth of
its list price. A price fix that reaches one table and not the others leaves a
product metering at the wrong rate with nothing failing, so this check holds
every model a table names to the same rates in every table that names it,
long-prompt card included. A model only one table lists is fine.

    python3 platform/ci/check_llm_price_tables.py      # exit 1 on disagreement
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
FIELDS = ("inputPerMTok", "outputPerMTok", "cacheReadPerMTok", "cacheWritePerMTok")
_MODEL = re.compile(r'^  "(claude-[\w.-]+)":\s*\{\s*$(.*?)^  \},?\s*$', re.M | re.S)
_FIELD = re.compile(r"\b(\w+PerMTok|aboveTokens):\s*([\d_.]+)")


def tables(repo: Path = REPO) -> list[Path]:
    out = []
    for p in sorted((repo / "ventures").rglob("*.ts")):
        if "node_modules" in p.parts or p.name.endswith(".test.ts"):
            continue
        text = p.read_text(encoding="utf-8", errors="replace")
        if "MODEL_PRICES" in text and "cacheWritePerMTok:" in text:
            out.append(p)
    return out


def parse(text: str) -> dict[str, tuple]:
    """model -> (short card, (aboveTokens, long card) or None), each card a tuple of FIELDS."""
    out: dict[str, tuple] = {}
    for m in _MODEL.finditer(text):
        body = m.group(2)
        head, _, tail = body.partition("longPrompt")
        vals = {k: float(v.replace("_", "")) for k, v in _FIELD.findall(head)}
        card = tuple(vals.get(f) for f in FIELDS)
        long = None
        if tail:
            lv = {k: float(v.replace("_", "")) for k, v in _FIELD.findall(tail)}
            long = (lv.get("aboveTokens"), tuple(lv.get(f) for f in FIELDS))
        out[m.group(1)] = (card, long)
    return out


def disagreements(files: list[Path], repo: Path = REPO) -> list[str]:
    seen: dict[str, dict[tuple, list[str]]] = {}
    for f in files:
        rel = f.relative_to(repo).as_posix()
        for model, sig in parse(f.read_text(encoding="utf-8")).items():
            seen.setdefault(model, {}).setdefault(sig, []).append(rel)
    errors = []
    for model, variants in sorted(seen.items()):
        if len(variants) > 1:
            lines = [f"  {sig}: {', '.join(paths)}" for sig, paths in variants.items()]
            errors.append(f"{model} is priced {len(variants)} ways:\n" + "\n".join(lines))
    return errors


def main() -> int:
    files = tables()
    errors = disagreements(files)
    for e in errors:
        print(f"ERROR: {e}")
    print(f"check_llm_price_tables: {len(files)} table(s), {len(errors)} model(s) disagree")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
