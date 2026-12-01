from designs import *
import math

# a01: double rose refined into a real rose: broad cupped outer petals, a tilted middle tier, and an
# inner ring of upright petals wrapping the pink bezel like a half-open bud; a leaf on each shoulder.


@design('double-rose', 'Double Rose', 'ring',
        'A three-tier rose whose inner petals wrap a bezel-set 4 mm pink stone like a bud, a leaf on each shoulder.')
def build_double_rose(size=6.0):
    p = new_ring('double-rose', size, 'taper', w_top=3.2)
    d = 4.0
    layers = [dict(n=5, L=5.0, W=4.6, tilt=10, cup=0.25, cross=0.3, shape=ROUND, groove=False, t=1.0),
              dict(n=5, L=3.9, W=3.8, tilt=36, rot=36, z=0.7, r0=0.9, cup=0.3, cross=0.35, shape=ROUND, groove=False, t=1.0),
              dict(n=4, L=2.6, W=3.2, tilt=64, rot=18, z=1.3, r0=2.35, cup=0.2, cross=0.3, shape=ROUND, groove=False, t=1.0)]
    zc = 2.95
    m, seats = flower3d(layers, dict(d=d, kind='bezel', color='pink', z=zc))
    L = Layout().put(m, seats)
    for sgn in (-1, 1):
        L.put(leaf(4.0, 2.3), x=sgn * 5.0, y=0.5 * sgn, rot=(-8 if sgn > 0 else 172))
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
