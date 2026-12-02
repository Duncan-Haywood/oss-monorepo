"""a12 refine: Trailing Blossoms -- five blossoms shrinking along a diagonal, calibrated stones
(2.5, 2, 1.8, 1.5, 1.5 mm) in lavender and pink, no leaves (they hid under the petals)."""
from designs import *
import math


def _bl(d, Lp, color, rot):
    layers = [dict(n=5, L=Lp, W=Lp * 0.92, t=0.95, tilt=16, cup=0.22, cross=0.3, shape=dict(a=0.55, b=0.3, notch=0.45), groove=Lp > 3.2, rot=rot)]
    k = 'prong4' if d >= 2 else 'cup'
    return flower3d(layers, dict(d=d, kind=k, color=color, z=0.45 + 0.43 * d + (0.3 if k != 'cup' else 0)))


@design('trailing-blossoms', 'Trailing Blossoms', blurb='Five notched-petal blossoms shrinking along a diagonal trail, '
        'prong-set lavender and pink stones from 2.5 mm down to 1.5 mm.')
def build_trailing_blossoms(size=6.0):
    p = new_ring('trailing-blossoms', size, 'slim')
    L = Layout()
    ds = [2.5, 2.0, 1.8, 1.5, 1.5]
    cols = ['lavender', 'pink', 'lavender', 'pink', 'lavender']
    Ls = [d / 2 + 1.75 for d in ds]
    ang = math.radians(-20)
    ux, uy = math.cos(ang), math.sin(ang)
    pos = [0.0]
    for i in range(4):
        pos.append(pos[-1] + 0.8 * (Ls[i] + Ls[i + 1]))
    mid = (pos[0] + pos[-1]) / 2 - 0.9
    centers = []
    for i, d in enumerate(ds):
        s = pos[i] - mid
        x, y = s * ux, s * uy
        centers.append((x, y))
        m, st = _bl(d, Ls[i], cols[i], 37 * i + 10)
        L.put(m, st, x=x, y=y, z=-0.05 * i)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
