"""a11 refine: Blossom Trio -- a big two-layer heart-petal blossom with a prong-set pink centre, two smaller
two-layer blossoms (blush, lavender) nestled diagonally against it, and two veined leaves."""
from designs import *
import math


@design('trio-cluster', 'Blossom Trio', blurb='One big heart-petal blossom (3.5 mm pink) with two little blush and '
        'lavender blossoms nestled on the diagonal and two leaves.')
def build_trio_cluster(size=6.0):
    p = new_ring('trio-cluster', size, 'taper', w_top=3.0, t_top=1.8)
    L = Layout()
    b, bs = blossom(3.5, 'prong4', 'pink', 5, 4.2, 4.0, HEART, 14, layers2=True)
    L.put(b, bs, x=0.0, y=0.4, rot=18)
    for x, y, c, r in [(-4.9, -1.3, 'blush', 0), (4.9, 1.5, 'lavender', 30)]:
        b, bs = blossom(2.0, 'prong4', c, 5, 2.8, 2.7, ROUND, 12, layers2=True)
        L.put(b, bs, x=x, y=y, rot=r, z=-0.1)
    for x, y, r in [(-5.4, 1.1, 160), (5.4, -1.1, -20)]:
        L.put(leaf(3.1, 1.8, tilt=6), x=x, y=y, rot=r, z=0.1)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
