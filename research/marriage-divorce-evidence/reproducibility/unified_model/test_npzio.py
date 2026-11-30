"""npzio stores string columns without pickle and refuses pickled object arrays."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import npzio  # noqa: E402


def test_round_trip_object_strings(tmp_path):
    p = tmp_path / 'cv_0.npz'
    npzio.save_npz(p, uid=np.array(['a1', 'b2'], dtype=object), survey=np.array(['nsfg', 'nlsy79'], dtype=object),
                   weight=np.array([1.0, 2.5]), R=np.ones((2, 3)))
    z = npzio.load_npz(p)
    assert z['uid'].dtype.kind == 'U' and list(z['uid']) == ['a1', 'b2']
    assert list(z['survey']) == ['nsfg', 'nlsy79']
    assert z['weight'].tolist() == [1.0, 2.5] and z['R'].shape == (2, 3)


def test_numeric_object_array_stays_numeric(tmp_path):
    p = tmp_path / 'x.npz'
    npzio.save_npz(p, cluster=np.array([1, 2, 3], dtype=object))
    assert npzio.load_npz(p)['cluster'].dtype.kind == 'i'


def test_pickled_file_is_refused(tmp_path):
    p = tmp_path / 'evil.npz'
    np.savez(p, obj=np.array([{'x': 1}], dtype=object))
    with pytest.raises(ValueError):
        npzio.load_npz(p)['obj']
