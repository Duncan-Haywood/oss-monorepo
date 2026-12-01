"""a09 refine: leaves now lie along the vine (they used to stick out sideways like fins), palm side kept bare,
bigger layered blossoms on top with a prong-set centre stone."""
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


@design('ivy-vine-trio', 'Ivy Vine Trio', blurb='Woven vine with trailing leaves and three blossoms on top, pink centre.')
def build_ivy_vine_trio(size=6.0):
    return a09_vine('ivy-vine-trio', size,
                    [(-4.3, 0.7, 2.7, 1.8, dict(color='blush')),
                     (0, -0.3, 3.5, 3.0, dict(layers2=True)),
                     (4.3, 0.7, 2.7, 1.8, dict(color='blush'))])
