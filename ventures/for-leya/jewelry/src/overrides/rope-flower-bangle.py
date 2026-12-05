from designs import *
import math


@design('rope-flower-bangle', 'Rope Bangle with Flower', 'bracelet',
        'Three-strand twisted rope bangle with a ruffled double flower, two side blooms, buds and leaves.')
def build_rope_flower_bangle(size=None):
    Ri = 32.0
    p = Piece('rope-flower-bangle', 'bracelet', None)
    p.add(shank_wires(Ri, 0.85, 3, 30, 0.9, n=2880))
    L = Layout()
    m, seats = flower3d([dict(n=6, L=7.0, W=5.6, tilt=8, cup=0.22, cross=0.35, shape=RUFFLE),
                         dict(n=6, L=5.2, W=4.2, tilt=28, rot=30, z=0.7, cup=0.25, cross=0.45, shape=RUFFLE)],
                        dict(d=6.0, kind='prong6', color='blush', z=0.7 + 0.5 + 0.43 * 6))
    L.put(m, seats)
    for sgn in (-1, 1):
        b, bs = blossom(3.5, 'prong6', 'pink', 5, 4.4, 4.0, RUFFLE, 14, layers2=True)
        L.put(b, bs, x=sgn * 11.5, rot=sgn * 17)
        L.put(leaf(5.0, 2.6), x=sgn * 6.6, y=sgn * 3.2, rot=(60 if sgn > 0 else 240))
        L.put(leaf(4.6, 2.4), x=sgn * 17.0, y=-sgn * 1.6, rot=(-20 if sgn > 0 else 160))
        b2, bs2 = blossom(2.0, 'cup', 'white', 5, 2.8, 2.5, ROUND, 12)
        L.put(b2, bs2, x=sgn * 20.5, y=sgn * 0.6, rot=sgn * 30)
    L.apply(p, Wrap(34.6))
    return p
