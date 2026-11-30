"""No script in this tree loads a .npz with pickle enabled (code-scanning rule
pickles-in-numpy; alerts #1593 and #1596 in unified_model, #1572 to #1579 elsewhere):
np.load(allow_pickle=True) runs arbitrary code from a crafted file. unified_model/validate.py
turns object arrays (pandas string columns) into unicode so its readers can use numpy's
default allow_pickle=False."""
import ast
import io
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
WRITERS = {'reproducibility/unified_model/validate.py': '_plain_arrays'}


def helper(path, name):
    tree = ast.parse((ROOT / path).read_text())
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == name)
    ns = {'np': np}
    exec(compile(ast.Module([fn], []), path, 'exec'), ns)
    return ns[name]


class NoPickleTests(unittest.TestCase):
    def test_no_reader_allows_pickle(self):
        hits = []
        for p in ROOT.rglob('*.py'):
            try:
                tree = ast.parse(p.read_text(errors='replace'))
            except SyntaxError:
                continue
            hits += [f'{p.relative_to(ROOT)}:{n.lineno}' for n in ast.walk(tree) if isinstance(n, ast.Call)
                     for kw in n.keywords if kw.arg == 'allow_pickle'
                     and not (isinstance(kw.value, ast.Constant) and kw.value.value is False)]
        self.assertEqual(hits, [])

    def test_writers_round_trip_without_pickle(self):
        strings = np.array(['nsfg:1', 'gss:2:a'], dtype=object)
        for path, name in WRITERS.items():
            f = helper(path, name)
            out = f({'uid': strings, 'w': np.ones(2)})
            buf = io.BytesIO()
            np.savez_compressed(buf, **out)
            buf.seek(0)
            z = np.load(buf)                      # allow_pickle=False: raises on an object array
            self.assertEqual(list(z['uid']), ['nsfg:1', 'gss:2:a'], path)
            self.assertTrue(np.array_equal(z['w'], np.ones(2)), path)

    def test_object_array_alone_needs_pickle(self):
        buf = io.BytesIO()
        np.savez(buf, uid=np.array(['a', 'b'], dtype=object))
        buf.seek(0)
        with self.assertRaises(ValueError):
            np.load(buf)['uid']


if __name__ == '__main__':
    unittest.main()
