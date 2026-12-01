"""a12 refine: Heart Clover Trio -- three four-leaf clovers of heart-shaped petals, the middle one
largest, prong-set mint stones, on a two-wire rope shank."""
from designs import *
import math


def _clover(d, Lp, color, rot, tilt=14):
    layers = [dict(n=4, L=Lp, W=Lp * 0.84, t=0.95, tilt=tilt, cup=0.2, cross=0.28, shape=dict(a=0.6, b=0.28, notch=1.0), groove=Lp > 3.2, rot=rot)]
    k = 'prong4' if d >= 2 else 'cup'
    return flower3d(layers, dict(d=d, kind=k, color=color, z=0.45 + 0.43 * d + (0.3 if k != 'cup' else 0)))


@design('heart-clover-trio', 'Heart Clover Trio', blurb='Three four-leaf clovers with heart-shaped petals, '
        'the middle one largest, prong-set mint stones, rope shank.')
def build_heart_clover_trio(size=6.0):
    p = new_ring('heart-clover-trio', size, 'rope')
    L = Layout()
    for sgn in (-1, 1):
        m, s = _clover(2.0, 3.2, 'mint', 45 + sgn * 12)
        L.put(m, s, x=sgn * 6.7, y=-sgn * 0.5, z=-0.15)
    m, s = _clover(3.0, 4.4, 'mint', 45, tilt=16)
    L.put(m, s, z=0.25)
    L.put(M.cylinder(0.8, 2.0, 2.0, 32), z=-0.3)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
