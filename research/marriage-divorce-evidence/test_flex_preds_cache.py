"""The flexible-models preds cache is a plain .npz read without pickle (code-scanning #1572-#1577)."""
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

SCRIPTS = Path(__file__).resolve().parent / 'flexible_models' / 'scripts'
sys.path.insert(0, str(SCRIPTS))
import flex  # noqa: E402


class PredsCacheTests(unittest.TestCase):
    def test_round_trip_without_pickle(self):
        bench = {'preds': [{'constant': np.arange(4.0), 'lightgbm_tuned': np.ones(4),
                            '__scores__': {'lightgbm_tuned': np.zeros(2)}},
                           {'constant': np.zeros(4), 'lightgbm_tuned': np.full(4, 2.0)}]}
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / 'x_preds.npz'
            flex.save_preds(path, bench)
            with np.load(path, allow_pickle=False) as z:
                self.assertTrue(all(z[k].dtype != object for k in z.files))
            got = flex.load_preds(path)
        self.assertEqual(len(got), 2)
        self.assertEqual(set(got[0]), {'constant', 'lightgbm_tuned'})
        np.testing.assert_array_equal(got[0]['constant'], np.arange(4.0))
        np.testing.assert_array_equal(got[1]['lightgbm_tuned'], np.full(4, 2.0))

    def test_object_arrays_are_refused(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / 'evil_preds.npz'
            np.savez(path, r0__constant=np.array([{'a': 1}], dtype=object))
            with self.assertRaises(ValueError):
                flex.load_preds(path)

    def test_no_pickle_loads_left(self):
        for f in ('cure_competing.py', 'survival_native.py', 'tabpfn_eval.py'):
            s = (SCRIPTS / f).read_text()
            self.assertNotIn('allow_pickle=True', s, f)
            self.assertNotIn('read_pickle', s, f)

    def test_benchmark_cache_is_not_pickled(self):
        # code-scanning #1575: run_lens.py wrote <lens>_main.pkl that nothing reads any more.
        s = (SCRIPTS / 'run_lens.py').read_text()
        self.assertNotIn('to_pickle', s)
        self.assertNotIn('_main.pkl', s)
        self.assertIn('flex.save_preds(', s)


if __name__ == '__main__':
    unittest.main()
