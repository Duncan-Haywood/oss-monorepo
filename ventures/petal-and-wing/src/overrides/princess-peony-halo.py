"""a04 refine: princess-peony-halo -> 5 mm blush round in six prongs, a true halo of eleven 1.5 mm white
rounds on a raised collar, a bowl of ruffled peony petals cupping it, a leaf on each shoulder.
Petal outlines are morphologically opened (no feature under ~0.9 mm) so tips cast cleanly."""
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


@design('princess-peony-halo', 'Princess Peony Halo', 'ring',
        'Statement peony: a 5 mm blush stone in six prongs, ringed by a halo of eleven tiny white stones flush-set in a beaded collar '
        'and cupped by two tiers of softly ruffled petals, a leaf on each shoulder.')
def build_princess_peony_halo(size=6.0):
    p = new_ring('princess-peony-halo', size, 'taper', w_top=3.4, t_top=1.9)
    L = Layout()
    soft = dict(a=0.55, b=0.3, ruffle=0.07, ruffle_n=5)
    outer = _a04_petal(4.4, 4.6, shape=soft, tilt=14, cup=0.3, cross=0.28)
    inner = _a04_petal(3.3, 3.8, shape=soft, tilt=24, cup=0.3, cross=0.3, groove=False)
    L.put(_a04_ring_of(outer, 8, r0=2.9))
    L.put(_a04_ring_of(inner, 8, rot=22.5, z=0.45, r0=3.1))
    L.put(M.cylinder(1.2, 3.6, 3.6, 48))
    # halo collar: a 1.4 mm thick ring the eleven 1.5 mm stones are flush (gypsy) set into, with a
    # milgrain bead between each pair; >= 0.7 mm of metal round every seat
    pz0, pt = 1.6, 1.4
    rh, nh, dh = 4.05, 11, 1.5
    collar = sg.Point(0, 0).buffer(rh + 1.45, 64).difference(sg.Point(0, 0).buffer(2.4, 48))
    L.put(plate(collar, pt, pz0, refine=None))
    L.put(M.cylinder(pz0 + 0.5, 2.9, 2.9, 48))
    for i in range(nh):
        a = 2 * math.pi * (i + 0.5) / nh
        L.seat('flush', dh, rh * math.cos(a), rh * math.sin(a), pz0 + pt - 0.08, 'white')
        b = 2 * math.pi * i / nh
        L.put(M.sphere(0.42, 12).translate([(rh + 0.85) * math.cos(b), (rh + 0.85) * math.sin(b), pz0 + pt]))
    L.seat('prong6', 5.0, 0, 0, 4.25, 'blush')
    for sgn in (-1, 1):
        L.put(leaf(4.0, 2.3), x=sgn * 6.4, y=-1.2 * sgn, rot=(-10 if sgn > 0 else 170))
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
