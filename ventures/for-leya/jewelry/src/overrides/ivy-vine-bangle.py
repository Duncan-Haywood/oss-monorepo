from designs import *
import math
import numpy as np


@design('ivy-vine-bangle', 'Ivy Vine Bangle', 'bracelet',
        'Woven two-wire vine bangle (64 mm inside) with leaves swept along the stem and a spray of five pastel '
        'blossoms on top.')
def build_ivy_vine_bangle(size=None):
    Ri = 32.0
    p = Piece('ivy-vine-bangle', 'bracelet', None)
    p.add(shank_vine(Ri, 0.85, 1.6, 15, n=1440))
    R = Ri + 1.7 + 0.1
    circ = 2 * math.pi * R
    L = Layout()
    n = 30
    for i in range(n):
        th = np.pi / 2 + (i + 0.25) * 2 * np.pi / n
        x = (np.pi / 2 - th) * R
        x = (x + circ / 2) % circ - circ / 2
        if abs(x) < 16.0:
            continue
        y = 1.6 * np.sin(15 * th)
        side = 1 if i % 2 else -1
        # leaves swept along the stem (about 35 deg off it), all pointing away from the top spray
        base = 0 if x > 0 else 180
        L.put(leaf(4.6, 2.4, 0.0, 4), x=x, y=y, rot=base + side * 35, z=-0.2)
    spray = [(-13.6, 0.5, 2.0, 'cup', 'mint', 2.9, 0.0),
             (-7.6, -0.5, 2.5, 'cup', 'lavender', 3.5, 0.0),
             (0.0, 0.0, 3.0, 'prong4', 'pink', 4.3, 0.0),
             (7.6, -0.5, 2.5, 'cup', 'peach', 3.5, 0.0),
             (13.6, 0.5, 2.0, 'cup', 'aqua', 2.9, 0.0)]
    for x, y, st, kind, col, sz, _ in spray:
        b, bs = blossom(st, kind, col, 5, sz, sz * 0.88, ROUND, 12, layers2=(st >= 3.0))
        L.put(b, bs, x=x, y=y, rot=x * 13)
    L.apply(p, Wrap(R - 0.5))
    return p
