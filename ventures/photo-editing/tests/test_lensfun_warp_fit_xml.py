"""tools/lensfun_warp_fit.py reads lensfun XML without expanding DTD entities (code-scanning alert #1641)."""

from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))

try:
    import numpy as np  # noqa: F401

    HAS_NUMPY = True
except ImportError:  # pragma: no cover
    HAS_NUMPY = False

LENS = """<lensdatabase>
  <lens>
    <model>Test 50mm</model>
    <aspect-ratio>3:2</aspect-ratio>
    <calibration>
      <distortion model="ptlens" focal="50" a="0.01" b="-0.02" c="0.005"/>
    </calibration>
  </lens>
</lensdatabase>
"""

BOMB = """<?xml version="1.0"?>
<!DOCTYPE lensdatabase [
  <!ENTITY a "aaaaaaaaaa">
  <!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">
]>
<lensdatabase><lens><model>&b;</model></lens></lensdatabase>
"""


@unittest.skipUnless(HAS_NUMPY, "numpy")
class LensfunWarpFitXmlTest(unittest.TestCase):
    def write(self, d, name, text):
        with open(os.path.join(d, name), "w", encoding="utf-8") as f:
            f.write(text)

    def test_reads_plain_lensfun_xml(self):
        import lensfun_warp_fit as w

        with tempfile.TemporaryDirectory() as d:
            self.write(d, "lenses.xml", LENS)
            got = list(w.entries(d))
        self.assertEqual(len(got), 1)
        fname, model, kind, focal, aspect, a, b, c = got[0]
        self.assertEqual((fname, model, kind, focal), ("lenses.xml", "Test 50mm", "rectilinear", 50.0))
        self.assertAlmostEqual(aspect, 1.5)
        self.assertEqual((a, b, c), (0.01, -0.02, 0.005))

    def test_refuses_entity_declarations(self):
        import lensfun_warp_fit as w

        with tempfile.TemporaryDirectory() as d:
            self.write(d, "bomb.xml", BOMB)
            with self.assertRaises(w.ForbiddenDTD):
                list(w.entries(d))


if __name__ == "__main__":
    unittest.main()
