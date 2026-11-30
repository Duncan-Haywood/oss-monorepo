"""Pickle-free .npz I/O for the validation outputs.

`np.load(..., allow_pickle=True)` unpickles object arrays, so a tampered or
untrusted `.npz` in the work directory could run arbitrary code when report.py
or export.py reads it. The only object arrays these files ever held were
string columns taken from pandas (uid, survey, cluster), so `save_npz` stores
those as fixed-width unicode and `load_npz` reads with pickling disabled.
"""
import numpy as np


def _plain(a):
    a = np.asarray(a)
    if a.dtype != object:
        return a
    b = np.array(a.tolist())          # infer the natural dtype: ints stay ints, strings become unicode
    return b if b.dtype != object else b.astype(str)


def save_npz(path, **arrays):
    """np.savez_compressed with object arrays converted to plain dtypes (never pickled)."""
    np.savez_compressed(path, **{k: _plain(v) for k, v in arrays.items()})


def load_npz(path):
    """np.load with allow_pickle=False. A file written before save_npz existed (with object
    arrays) raises ValueError: rerun validate.py for that task to regenerate it."""
    return np.load(path, allow_pickle=False)
