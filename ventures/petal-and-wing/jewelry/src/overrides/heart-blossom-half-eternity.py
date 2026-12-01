"""a08 refine: Heart Blossom Half Eternity -- seven graduated heart-petal blossoms, 2.5 mm centre to 1.5 mm ends."""
from designs import *
import math


def a08_hblossom(d, Lp, Wp, color, rot=0.0):
    layers = [dict(n=5, L=Lp, W=Wp, t=1.05, tilt=12, cup=0.2, cross=0.28, shape=HEART, groove=Wp > 2.8, rot=rot)]
    return flower3d(layers, dict(d=d, kind='bezel', color=color, z=0.45 + 0.43 * d))


@design('heart-blossom-half-eternity', 'Heart Blossom Half Eternity',
        blurb='Seven graduated heart-petal blossoms across the top, pink centre fading to blush.')
def build_heart_blossom_half_eternity(size=6.0):
    p = new_ring('heart-blossom-half-eternity', size, 'slim', w_bot=1.8, w_top=2.4)
    L = Layout()
    # (stone, petal L, petal W, colour)
    spec = [(2.5, 3.4, 3.0, 'pink'), (2.0, 2.95, 2.65, 'blush'), (1.8, 2.6, 2.35, 'pink'), (1.5, 2.25, 2.05, 'blush')]
    x = 0.0
    xs = [0.0]
    for a, b in zip(spec[:-1], spec[1:]):
        x += a[1] + b[1] - 0.55
        xs.append(x)
    for k, (d, Lp, Wp, c) in enumerate(spec):
        for sgn in ((1,) if k == 0 else (1, -1)):
            m, s = a08_hblossom(d, Lp, Wp, c, rot=90 + sgn * 10 * k)
            L.put(m, s, x=sgn * xs[k])
    # a leaf tucked at each end
    for sgn in (1, -1):
        L.put(leaf(2.8, 1.5), x=sgn * (xs[-1] + 2.0), z=-0.1, rot=0 if sgn > 0 else 180)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
