"""The cross-validation caches load without pickle (code-scanning alerts #1578, #1579).

np.load(..., allow_pickle=True) runs arbitrary code from a crafted .npz. These caches
hold only numeric arrays (and one JSON string), so the default allow_pickle=False reads
them; this test writes each cache the way its script does and reads it back that way.
"""
import json
import re
import tempfile
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent / 'reproducibility'
SCRIPTS = [ROOT / 'gss_panel/train_models.py', ROOT / 'newlywed_la_karney/train_models.py']


class NpzCacheTests(unittest.TestCase):
    def test_scripts_do_not_enable_pickle(self):
        for p in SCRIPTS:
            self.assertIsNone(re.search(r'allow_pickle\s*=\s*True', p.read_text()), p)

    def test_gss_panel_cache_round_trips_without_pickle(self):
        P = {'constant': np.random.rand(3, 5), 'logistic_additive': np.random.rand(3, 5)}
        chosen = [0.1, 0.3, 1.0]
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / 'c.npz'
            np.savez(path, _chosen=np.array(chosen), **P)  # as in crossval()
            z = np.load(path)
            self.assertEqual(list(z['_chosen']), chosen)
            np.testing.assert_array_equal(z['logistic_additive'], P['logistic_additive'])

    def test_newlywed_cache_round_trips_without_pickle(self):
        chosen = {'cox': [[0.1, 2], 0.5], 'tree': [3]}
        Hcv = {'cox': np.random.rand(2, 4, 3)}
        with tempfile.TemporaryDirectory() as d:
            cache = Path(d) / 'c.npz'
            np.savez(cache, const=np.zeros((2, 4)), chosen=json.dumps(chosen),
                     **{f'H_{k}': Hcv[k] for k in Hcv})
            z = np.load(cache)
            self.assertEqual(json.loads(str(z['chosen'])), chosen)
            np.testing.assert_array_equal(z['H_cox'], Hcv['cox'])

    def test_object_arrays_are_refused(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / 'bad.npz'
            np.savez(path, x=np.array([{'a': 1}], dtype=object))
            with self.assertRaises(ValueError):
                np.load(path)['x']


if __name__ == '__main__':
    unittest.main()
