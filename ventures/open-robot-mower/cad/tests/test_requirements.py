"""Security floors in requirements.txt (code-scanning alert #1554, GHSA-6q48-6c7w-9gw2).

build123d pulls certifi and Pillow in transitively. pip resolves fixed versions, but
resolvers that pick old ones (osv-scanner via deps.dev) flag the file unless it sets a
floor, so the floors must stay.
"""

import re
import unittest
from pathlib import Path

REQUIREMENTS = Path(__file__).resolve().parent.parent / "requirements.txt"
FLOORS = {"certifi": (2026, 10, 18), "pillow": (13, 0, 0)}


def _floors(text):
    found = {}
    for line in text.splitlines():
        m = re.match(r"^\s*([A-Za-z0-9_.-]+)\s*>=\s*([0-9][0-9.]*)\s*(?:#.*)?$", line)
        if m:
            found[m.group(1).lower()] = tuple(int(p) for p in m.group(2).split("."))
    return found


class RequirementsFloorTest(unittest.TestCase):
    def test_transitive_security_floors(self):
        found = _floors(REQUIREMENTS.read_text())
        for name, minimum in FLOORS.items():
            self.assertIn(name, found, f"{name} needs a >= floor in requirements.txt")
            self.assertGreaterEqual(found[name], minimum, f"{name} floor below the fixed version")

    def test_build123d_stays_pinned(self):
        self.assertRegex(REQUIREMENTS.read_text(), r"(?m)^build123d==\d")


if __name__ == "__main__":
    unittest.main()
