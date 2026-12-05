"""Pickle-free cache for one cross-validation repeat of train_first_marriage.py.

A repeat is dict(fold=ndarray, rates={key: ndarray}, paths={key: ndarray}). It is stored as a
numpy .npz of plain arrays and read back with allow_pickle=False, so a planted or tampered cache
file cannot run code when loaded (pickle and pd.read_pickle can).
"""
from pathlib import Path
import numpy as np


def save_repeat(path, rep):
    arrays = {'fold': np.asarray(rep['fold'])}
    for part in ('rates', 'paths'):
        for k, v in rep[part].items():
            arrays[f'{part}__{k}'] = np.asarray(v)
    tmp = Path(path).with_suffix('.tmp.npz')
    np.savez(tmp, **arrays)
    tmp.replace(path)  # atomic: an interrupted write never leaves a half cache file


def load_repeat(path):
    with np.load(path, allow_pickle=False) as z:
        rep = dict(fold=z['fold'], rates={}, paths={})
        for name in z.files:
            part, sep, k = name.partition('__')
            if sep and part in ('rates', 'paths'):
                rep[part][k] = z[name]
    return rep
