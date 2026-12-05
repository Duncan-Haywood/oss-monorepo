"""a12 refine: Little Bouquet -- a stone flower of six pear petals (blush/pink) with a white centre,
flanked by two heart-petal metal blossoms set with lavender and aqua stones, on a split shank."""
from designs import *
import math


def a12_flower(n, L, W, shape, d, kind, color, tilt=16, rot=0.0):
    layers = [dict(n=n, L=L, W=W, t=0.95, tilt=tilt, cup=0.22, cross=0.3, shape=shape, groove=W > 2.6, rot=rot)]
    z = 0.45 + 0.43 * d + (0.0 if kind == 'cup' else 0.3)
    return flower3d(layers, dict(d=d, kind=kind, color=color, z=z))


@design('bouquet', 'Little Bouquet', blurb='Six pear-cut petals in blush and pink around a white centre stone, '
        'flanked by two heart-petal blossoms with lavender and aqua stones.')
def build_bouquet(size=6.0):
    p = new_ring('bouquet', size, 'split', gap_top=4.4, t_top=1.7)
    L = Layout()
    C = Layout()
    stone_flower(C, 'pear', 6, 5, 3, 3.8, ['blush', 'pink'], 2.5, 'white')
    L.put(union(C.parts), C.seats, rot=30)
    for sgn, c, r in ((-1, 'lavender', 18), (1, 'aqua', 54)):
        m, s = a12_flower(5, 3.2, 3.0, HEART, 2.0, 'cup', c, tilt=18, rot=r)
        L.put(m, s, x=sgn * 7.3, y=0.0, z=0.0)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
