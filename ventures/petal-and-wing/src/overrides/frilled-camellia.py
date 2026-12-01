from designs import *
import math

# a02: camellia in three clear tiers - broad gently frilled outer petals, an offset middle row,
# a small upright inner row - so each tier reads; blush six-prong centre; beaded band.


@design('frilled-camellia', 'Frilled Camellia', 'ring',
        'Three-tier frilled camellia round a 3.5 mm blush six-prong stone on a beaded band.')
def build_frilled_camellia(size=6.0):
    p = new_ring('frilled-camellia', size, 'beaded')
    d = 3.5
    fr = dict(a=0.5, b=0.3, ruffle=0.09, ruffle_n=5)
    layers = [dict(n=7, L=5.4, W=4.0, tilt=3, cup=0.22, cross=0.3, shape=fr),
              dict(n=7, L=4.2, W=3.3, tilt=16, rot=360 / 14, z=0.6, cup=0.25, cross=0.4, shape=fr, groove=False),
              dict(n=6, L=2.5, W=2.3, tilt=32, rot=15, z=1.15, cup=0.25, cross=0.45, shape=fr, groove=False, r0=1.0)]
    zc = 1.15 + 0.43 * d + 0.7
    m, seats = flower3d(layers, dict(d=d, kind='prong6', color='blush', z=zc))
    L = Layout().put(m, seats)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
