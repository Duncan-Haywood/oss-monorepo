"""The milestone-1 step-A cache round-trips without pickle (code-scanning alerts #1570, #1571)."""
import importlib.util
import sys
from pathlib import Path
import numpy as np
import pandas as pd
import pytest

pytest.importorskip('sklearn')

HERE = Path(__file__).resolve().parent
_sp = importlib.util.spec_from_file_location('m1_imputation', HERE / 'experiments' / 'm1_imputation' / 'run.py')
m1 = importlib.util.module_from_spec(_sp); sys.modules['m1_imputation'] = m1; _sp.loader.exec_module(m1)


def _data():
    return pd.DataFrame(dict(tradition=['Catholic'] * 4 + ['Orthodox'] * 3,
                             attend_weekly=[1, 0, np.nan, 1, 0, 1, 1]))


def test_round_trip(tmp_path):
    d = _data()
    store = {}
    for t in ['Catholic', 'Orthodox']:
        df = d[(d.tradition == t) & d.attend_weekly.notna()].reset_index(drop=True)
        store[(t, 'attend_weekly')] = (df, {'prior': np.linspace(.1, .9, len(df)), 'logit': np.full(len(df), .5)})
    rows = [dict(tradition='Catholic', target='attend_weekly', n=3, prior_auc=np.float64(.7), note=float('nan'))]
    m1.save_oof_cache(tmp_path / 'c', store, rows)
    z = np.load(tmp_path / 'c.npz', allow_pickle=False)  # raises if anything pickled went in
    assert all(z[k].dtype == float for k in z.files)
    got, got_rows = m1.load_oof_cache(tmp_path / 'c', d)
    assert set(got) == set(store)
    for key, (df, P) in store.items():
        pd.testing.assert_frame_equal(got[key][0], df)
        for k in P:
            np.testing.assert_array_equal(got[key][1][k], P[k])
    assert got_rows[0]['prior_auc'] == .7 and np.isnan(got_rows[0]['note'])


def test_stale_cache_refused(tmp_path):
    d = _data()
    df = d[d.tradition == 'Catholic'].reset_index(drop=True)  # 4 rows, but 3 have the target
    m1.save_oof_cache(tmp_path / 'c', {('Catholic', 'attend_weekly'): (df, {'prior': np.zeros(4)})}, [])
    with pytest.raises(ValueError, match='stale'):
        m1.load_oof_cache(tmp_path / 'c', d)
