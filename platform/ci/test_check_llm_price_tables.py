"""Tests for check_llm_price_tables.py (stdlib unittest)."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_llm_price_tables as chk  # noqa: E402

HAIKU_LONG = """export const MODEL_PRICES: Record<string, ModelPrice> = {
  "claude-haiku-5-5": {
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
    cacheReadPerMTok: 0.01,
    cacheWritePerMTok: 0.125,
    longPrompt: {
      aboveTokens: 100_000,
      rates: { inputPerMTok: 0.5, outputPerMTok: 2.5, cacheReadPerMTok: 0.05, cacheWritePerMTok: 0.625 },
    },
  },
  "claude-opus-5-5": {
    inputPerMTok: 4,
    outputPerMTok: 20,
    cacheReadPerMTok: 0.2,
    cacheWritePerMTok: 5,
  },
};
"""
# The 2026-12-05 bug: the same table without Haiku's long-prompt card.
HAIKU_SHORT_ONLY = HAIKU_LONG.replace(
    """    longPrompt: {
      aboveTokens: 100_000,
      rates: { inputPerMTok: 0.5, outputPerMTok: 2.5, cacheReadPerMTok: 0.05, cacheWritePerMTok: 0.625 },
    },
""",
    "",
)


class Parse(unittest.TestCase):
    def test_reads_both_cards(self):
        got = chk.parse(HAIKU_LONG)
        self.assertEqual(got["claude-opus-5-5"], ((4.0, 20.0, 0.2, 5.0), None))
        self.assertEqual(
            got["claude-haiku-5-5"],
            ((0.1, 0.5, 0.01, 0.125), (100_000.0, (0.5, 2.5, 0.05, 0.625))),
        )


class Disagreements(unittest.TestCase):
    def _run(self, *texts: str) -> list[str]:
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            files = []
            for i, t in enumerate(texts):
                p = root / "ventures" / f"v{i}" / "cost-model.ts"
                p.parent.mkdir(parents=True)
                p.write_text(t)
                files.append(p)
            self.assertEqual(len(chk.tables(root)), len(texts))
            return chk.disagreements(files, root)

    def test_agreeing_tables_pass(self):
        self.assertEqual(self._run(HAIKU_LONG, HAIKU_LONG), [])

    def test_missing_long_prompt_card_fails(self):
        errors = self._run(HAIKU_LONG, HAIKU_SHORT_ONLY)
        self.assertEqual(len(errors), 1)
        self.assertIn("claude-haiku-5-5", errors[0])

    def test_one_changed_price_fails(self):
        errors = self._run(HAIKU_LONG, HAIKU_LONG.replace("outputPerMTok: 20,", "outputPerMTok: 25,"))
        self.assertEqual(len(errors), 1)
        self.assertIn("claude-opus-5-5", errors[0])

    def test_repository_tables_agree(self):
        files = chk.tables()
        self.assertGreaterEqual(len(files), 2)
        self.assertEqual(chk.disagreements(files), [])


if __name__ == "__main__":
    unittest.main()
