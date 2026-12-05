"""a13 refine: violet -> a true viola shape: two broad upper petals behind, two side petals, one wide lower
petal with nectar-guide grooves, a lavender stone in the throat, a heart-ish leaf lying along each shoulder."""
from designs import *
import math
import numpy as np


@design('violet', 'Violet',
        blurb='Five-petal viola (two upper, two side, a wide lower lip) around a lavender stone, leaves on the shoulders.')
def build_violet(size=6.0):
    p = new_ring('violet', size, 'slim', w_top=2.4)
    parts = []
    # (angle deg, L, W, tilt, z, shape)  -- +y is "up" on the flower
    spec = [(62, 4.6, 4.0, 14, 0.0, ROUND), (118, 4.6, 4.0, 14, 0.0, ROUND),
            (8, 4.2, 3.4, 10, 0.35, dict(a=0.55, b=0.3, ruffle=0.05, ruffle_n=3)),
            (172, 4.2, 3.4, 10, 0.35, dict(a=0.55, b=0.3, ruffle=0.05, ruffle_n=3)),
            (270, 4.8, 4.8, 8, 0.7, dict(a=0.5, b=0.3, ruffle=0.06, ruffle_n=3))]
    for ang, Lp, Wp, tilt, z, shp in spec:
        pt = petal3d(Lp, Wp, 0.95, shp, tilt, 0.18, 0.28, True)
        parts.append(pt.translate([0, 0, z]).rotate([0, 0, ang]))
    d = 3.0
    zc = 0.7 + 0.43 * d + 0.25
    parts.append(M.cylinder(zc, 0.36 * d + 0.4, 0.36 * d + 0.4, 32))
    L = Layout().put(union(parts), [dict(kind='prong4', d=d, pos=(0, 0, zc), color='lavender')])
    for sgn in (-1, 1):
        L.put(leaf(4.0, 2.4), x=sgn * 4.2, y=-0.9, rot=0 if sgn > 0 else 180)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
