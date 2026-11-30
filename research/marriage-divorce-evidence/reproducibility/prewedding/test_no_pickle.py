"""The pre-wedding builders must not load pickles: a pickle in a work directory runs arbitrary
code when read (code-scanning #1590-1592, trailofbits pickles-in-pandas). Stdlib only."""
import ast
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
BANNED = {'read_pickle', 'to_pickle', 'load', 'loads'}


def pickle_calls(path):
    tree = ast.parse(path.read_text(), filename=str(path))
    found = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            owner = node.func.value
            name = node.func.attr
            if name in ('read_pickle', 'to_pickle'):
                found.append((node.lineno, name))
            elif name in BANNED and isinstance(owner, ast.Name) and owner.id == 'pickle':
                found.append((node.lineno, f'pickle.{name}'))
    return found


class NoPickle(unittest.TestCase):
    def test_build_nlsy97_has_no_pickle_io(self):
        self.assertEqual(pickle_calls(HERE / 'build_nlsy97.py'), [])

    def test_build_returns_raw_for_refit(self):
        # --refit reuses the frame build() returns instead of re-reading a cache.
        src = (HERE / 'build_nlsy97.py').read_text()
        self.assertIn('return out, m, audit, raw', src)
        self.assertIn('out, m, audit, raw = build(work)', src)


if __name__ == '__main__':
    unittest.main()
