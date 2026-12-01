from designs import *
import math

# a02: open tulip seen from above - three broad outer petals and three inner petals, cupped but open
# enough that the pink stone shows like a dew drop at the heart; two long tulip leaves sweep along the band.


@design('tulip-cup', 'Tulip Cup', 'ring',
        'Open six-petal tulip cradling a 4 mm pink stone, with a long leaf sweeping down each shoulder.')
def build_tulip_cup(size=6.0):
    p = new_ring('tulip-cup', size, 'slim', w_top=2.4)
    d = 4.0
    tul = dict(a=0.8, b=0.42)
    layers = [dict(n=3, L=4.8, W=4.4, tilt=26, cup=0.18, cross=0.45, shape=tul),
              dict(n=3, L=4.2, W=3.8, tilt=38, rot=60, z=0.35, cup=0.18, cross=0.45, shape=tul, groove=False)]
    zc = 0.35 + 0.43 * d + 1.1
    m, seats = flower3d(layers, dict(d=d, kind='prong4', color='pink', z=zc))
    L = Layout().put(m, seats, rot=90)
    for sgn in (-1, 1):
        L.put(leaf3d(5.6, 2.2, 0.95, 0.0, 4, 0.3), x=sgn * 3.6, y=-0.6 * sgn, z=-0.05,
              rot=(-10 if sgn > 0 else 170))
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
