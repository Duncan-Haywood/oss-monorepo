"""Every test module here imports as `prompts.<name>` from the repository root.

Runs say `python3 -m unittest prompts.test_redteam` from the root; that failed
with ModuleNotFoundError for 8 modules until prompts/__init__.py put this
folder on sys.path (five sessions' doc friction, 2026-11-26 to 29).
"""
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent


class DottedImport(unittest.TestCase):
    def test_every_test_module_imports_from_root(self):
        names = sorted(p.stem for p in HERE.glob("test_*.py"))
        code = (
            "import importlib, sys\n"
            "sys.path[:] = [p for p in sys.path if p not in ('', %r)]\n"
            "sys.path.insert(0, %r)\n"
            "bad = []\n"
            "for n in %r:\n"
            "    try: importlib.import_module('prompts.' + n)\n"
            "    except Exception as e: bad.append(f'{n}: {e!r}')\n"
            "print('\\n'.join(bad)); sys.exit(1 if bad else 0)\n"
        ) % (str(HERE), str(ROOT), names)
        r = subprocess.run([sys.executable, "-c", code], cwd=ROOT,
                           capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
