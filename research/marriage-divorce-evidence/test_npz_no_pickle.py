"""Cached .npz files are read without pickle (code-scanning alerts #1572, #1576, #1578,
#1579, #1593, #1596: np.load(allow_pickle=True) runs arbitrary code from a crafted file).
The writers turn object arrays (pandas string columns) into unicode so the readers can load
them with numpy's default allow_pickle=False."""
import ast
import io
import re
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
WRITERS = {'reproducibility/unified_model/validate.py': '_plain_arrays',
           'flexible_models/scripts/export_survival.py': '_plain_array'}


def helper(path, name):
    tree = ast.parse((ROOT / path).read_text())
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == name)
    ns = {'np': np}
    exec(compile(ast.Module([fn], []), path, 'exec'), ns)
    return ns[name]


class NoPickleTests(unittest.TestCase):
    def test_no_reader_allows_pickle(self):
        hits = [f'{p.relative_to(ROOT)}:{i}' for p in ROOT.rglob('*.py') if p.name != Path(__file__).name
                for i, line in enumerate(p.read_text(errors='replace').splitlines(), 1)
                if re.search(r'allow_pickle\s*=\s*True', line)]
        self.assertEqual(hits, [])

    def test_writers_round_trip_without_pickle(self):
        strings = np.array(['nsfg:1', 'gss:2:a'], dtype=object)
        for path, name in WRITERS.items():
            f = helper(path, name)
            out = f({'uid': strings, 'w': np.ones(2)}) if name == '_plain_arrays' else {'group': f(strings), 'w': np.ones(2)}
            buf = io.BytesIO()
            np.savez_compressed(buf, **out)
            buf.seek(0)
            z = np.load(buf)                      # allow_pickle=False: raises on an object array
            key = 'uid' if 'uid' in out else 'group'
            self.assertEqual(list(z[key]), ['nsfg:1', 'gss:2:a'], path)
            self.assertTrue(np.array_equal(z['w'], np.ones(2)), path)

    def test_object_array_alone_needs_pickle(self):
        buf = io.BytesIO()
        np.savez(buf, uid=np.array(['a', 'b'], dtype=object))
        buf.seek(0)
        with self.assertRaises(ValueError):
            np.load(buf)['uid']


if __name__ == '__main__':
    unittest.main()
