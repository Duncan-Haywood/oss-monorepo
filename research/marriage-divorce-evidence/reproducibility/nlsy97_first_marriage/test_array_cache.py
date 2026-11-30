"""python3 -m pytest test_array_cache.py (numpy only)."""
import pickle

import numpy as np
import pytest

import array_cache


def test_round_trip_nested(tmp_path):
    preds = {0: {'constant': np.arange(3.0), 'additive_spline': np.ones(3)}, 1: {'constant': np.zeros(3)}}
    hs = {0: {'tree_depth3': np.eye(2)}}
    folds = {0: np.array([0, 1, 4])}
    p = tmp_path / 'cv_cache.npz'
    array_cache.save(p, {'preds': preds, 'Hs': hs, 'folds': folds})
    back = array_cache.load(p)
    assert set(back['preds']) == {0, 1} and set(back['preds'][0]) == {'constant', 'additive_spline'}
    np.testing.assert_array_equal(back['preds'][0]['constant'], np.arange(3.0))
    np.testing.assert_array_equal(back['Hs'][0]['tree_depth3'], np.eye(2))
    np.testing.assert_array_equal(back['folds'][0], [0, 1, 4])


def test_round_trip_bare_array_and_odd_keys(tmp_path):
    p = tmp_path / 'rr.npz'
    array_cache.save(p, np.arange(6.0).reshape(2, 3))
    np.testing.assert_array_equal(array_cache.load(p), np.arange(6.0).reshape(2, 3))
    q = tmp_path / 'abl.npz'
    array_cache.save(q, {'pred': {'all blocks minus cognitive (AFQT)': np.ones(2), 'a/b': np.zeros(1)}})
    assert set(array_cache.load(q)['pred']) == {'all blocks minus cognitive (AFQT)', 'a/b'}


def test_object_arrays_refused(tmp_path):
    with pytest.raises(TypeError):
        array_cache.save(tmp_path / 'x.npz', {'a': np.array([object()], dtype=object)})


def test_pickled_payload_is_not_loaded(tmp_path):
    p = tmp_path / 'evil.npz'
    np.savez(p, __keys__=np.array('[[]]'), a0=np.array([object()], dtype=object))
    with pytest.raises(ValueError):
        array_cache.load(p)
    (tmp_path / 'evil.pkl').write_bytes(pickle.dumps(1))
    with pytest.raises(Exception):
        array_cache.load(tmp_path / 'evil.pkl')
