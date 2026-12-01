"""a04 refine: dahlia -> ball dahlia: four tiers of rolled, round-tipped petals (outlines opened so no tip is
thinner than ~0.9 mm), a 3.5 mm peach centre in a bezel, small leaves on a split shank."""
from designs import *
import math
import numpy as np


def _a04_petal(L, W, t=0.95, shape=None, tilt=20, cup=0.25, cross=0.25, groove=True, open_r=0.45):
    outline = petal_outline(L, W, **(shape or {}))
    outline = outline.buffer(-open_r, join_style=1).buffer(open_r, join_style=1)
    m = plate(outline, t, 0.0, refine=None)
    if groove:
        m = m - capsule_chain([[0.2 * L, 0, t + 0.05], [0.7 * L, 0, t + 0.05]], 0.22, 10)
    m = m.refine_to_length(0.4)
    tr = math.radians(tilt)

    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        xc = np.clip(x, 0, None)
        u = np.clip(x / L, 0, 1)
        # offset along the surface normal (as jlib.petal3d now does): true thickness on cupped/rolled petals
        gx = 2 * cup * xc / L + cross * W * (y / (W / 2)) ** 2 * 0.7 / L * ((x > 0) & (x < L))
        gy = cross * W * 2 * y / (W / 2) ** 2 * (0.3 + 0.7 * u)
        nn = np.sqrt(1 + gx ** 2 + gy ** 2)
        h = cup * L * (xc / L) ** 2 + cross * W * (y / (W / 2)) ** 2 * (0.3 + 0.7 * u)
        x = x - z * gx / nn
        y = y - z * gy / nn
        z2 = h + z / nn
        return np.stack([x * np.cos(tr) - z2 * np.sin(tr), y, x * np.sin(tr) + z2 * np.cos(tr)], 1)
    return m.warp_batch(f)


def _a04_ring_of(petal, n, rot=0.0, z=0.0, r0=0.0):
    return union([petal.translate([r0, 0, z]).rotate([0, 0, rot + 360.0 * i / n]) for i in range(n)])


@design('dahlia', 'Dahlia', 'ring',
        'Ball dahlia: four tiers of rolled, round-tipped petals rising to a 3.5 mm peach stone, '
        'a small leaf on each shoulder of a split shank.')
def build_dahlia(size=6.0):
    p = new_ring('dahlia', size, 'split', gap_top=5.0)
    L = Layout()
    tip = dict(a=0.5, b=0.2)
    tiers = [(12, 5.4, 2.4, 4, 0.0, 0.0), (11, 4.5, 2.3, 22, 15, 0.45), (9, 3.6, 2.2, 42, 6, 0.9),
             (7, 2.7, 2.0, 62, 22.5, 1.35)]
    for n, pl, pw, tilt, rot, z in tiers:
        # t 1.15 with modest roll: the z-shear warp keeps normal thickness >= ~0.75 mm at the rolled edges
        L.put(_a04_ring_of(_a04_petal(pl, pw, t=1.15, shape=tip, tilt=tilt, cup=0.25, cross=0.28, groove=False),
                           n, rot, z))
    L.put(M.cylinder(2.2, 1.6, 1.4, 32))
    d = 3.5
    L.put(M.cylinder(2.4, 1.7, 1.7, 32))
    L.seat('bezel', d, 0, 0, 2.4 + 0.43 * d * 0.3 + 0.5, 'peach')
    for sgn in (-1, 1):
        L.put(leaf(3.4, 1.9), x=sgn * 6.7, y=-0.9 * sgn, rot=(-12 if sgn > 0 else 168))
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
