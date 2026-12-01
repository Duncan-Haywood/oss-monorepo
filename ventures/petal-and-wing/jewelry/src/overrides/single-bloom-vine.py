"""a09 refine: one big single-layer bloom (inner tier was hidden under the stone and left slivers) with a 4 mm prong-set stone; leaves trail along the vine
(previously they stuck out sideways like fins); palm side kept bare."""
from designs import *
import math
import numpy as np


def a09_vine(name, size, blossoms, color='pink', serrate=0.0, leaf_L=3.0, leaf_W=1.7, reach=19.0, buds=True,
             waves=7, amp=0.9, wire_r=0.62, keep_top=6.0):
    p = new_ring(name, size, 'vine', wire_r=wire_r, amp=amp, waves=waves)
    R = p.Rtop - 0.5
    circ = 2 * math.pi * R
    L = Layout()
    n = waves * 2
    for i in range(n):
        th = np.pi / 2 + (i + 0.25) * 2 * np.pi / n
        x = (np.pi / 2 - th) * R
        x = (x + circ / 2) % circ - circ / 2
        if abs(x) < keep_top or abs(x) > reach:
            continue
        sgn = 1 if x > 0 else -1
        y = amp * np.sin(waves * th)
        side = 1 if y >= 0 else -1  # leaf grows on the outside of the wave crest
        ang = side * 32 * sgn
        rot = ang if sgn > 0 else 180 + ang
        L.put(leaf(leaf_L, leaf_W, serrate, 3), x=x, y=y, rot=rot, z=-0.25)
        if buds:
            L.put(M.sphere(0.55, 14), x=x - sgn * 0.9, y=-y * 0.9, z=0.15)
    for b in blossoms:
        x, y, sz, stone = b[:4]
        extra = b[4] if len(b) > 4 else {}
        col = extra.get('color', color)
        if stone:
            kind = 'cup' if stone < 2.5 else 'prong4'
            m, s = blossom(stone, kind, col, extra.get('petals', 5), sz, sz * 0.9, extra.get('shape', ROUND), 12,
                           layers2=extra.get('layers2', False))
        else:
            m, s = blossom(None, petals=5, L=sz, W=sz * 0.9, shape=extra.get('shape', HEART), stam=True,
                           layers2=extra.get('layers2', False))
        L.put(m, s, x=x, y=y, rot=extra.get('rot', x * 13))
    L.apply(p, Wrap(R))
    return p


@design('single-bloom-vine', 'Single Bloom Vine', blurb='Vine of trailing leaves leading to one big five-petal bloom with a 4 mm stone.')
def build_single_bloom_vine(size=6.0):
    return a09_vine('single-bloom-vine', size, [(0, 0, 5.0, 4.0, dict(rot=0))], color='lavender',
                    keep_top=6.8)
