"""Resume caches for train_models.py: nested dicts of numpy arrays in an .npz, never a pickle.

pd.read_pickle / np.load(allow_pickle=True) run code embedded in the file, so a cache file someone
else dropped in the work dir could execute on resume (code-scanning alerts #1583 to #1589). An .npz
read with allow_pickle=False holds only numeric arrays; the nested keys go in a JSON string array.
"""
import json
from pathlib import Path

import numpy as np


def save(path, tree):
    """Write a nested dict (str or int keys) of numeric arrays, or one bare array, to `path` (.npz)."""
    keys, arrays = [], {}

    def walk(node, trail):
        if isinstance(node, dict):
            for k, v in node.items():
                walk(v, trail + [[type(k).__name__, k]])
            return
        a = np.asarray(node)
        if a.dtype == object:
            raise TypeError(f'array_cache stores numeric arrays only, got object array at {trail}')
        arrays[f'a{len(keys)}'] = a
        keys.append(trail)

    walk(tree, [])
    path = Path(path)
    tmp = path.with_name(path.name + '.tmp.npz')
    np.savez(tmp, __keys__=np.array(json.dumps(keys)), **arrays)
    tmp.replace(path)


def load(path):
    """Read what save() wrote, with allow_pickle=False."""
    with np.load(path, allow_pickle=False) as z:
        keys = json.loads(str(z['__keys__']))
        if keys == [[]]:
            return z['a0']
        out = {}
        for i, trail in enumerate(keys):
            node = out
            for j, (kind, k) in enumerate(trail):
                k = int(k) if kind == 'int' else str(k)
                if j == len(trail) - 1:
                    node[k] = z[f'a{i}']
                else:
                    node = node.setdefault(k, {})
        return out
