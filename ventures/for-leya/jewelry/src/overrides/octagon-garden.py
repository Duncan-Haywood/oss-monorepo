"""a20: Octagon Garden, refined. Lavender 8x6 octagon in four prongs, with a pink-centred blossom,
a blush bud and a pair of leaves on each shoulder. No-gems: a domed metal octagon sits in the same prongs
(jlib's default bead was a deep solid block)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _a20_lib import *


def octagon_garden_layout(L, color='lavender'):
    L.put(M.cylinder(0.9, 2.8, 2.6, 32))
    L.seats.append(dict(kind='prong', shape='octagon', d=(8, 6), pos=(0, 0, 0.9 + fz(6) - 0.2), rot=90, color=color))
    for sgn in (-1, 1):
        b, bs = blossom(1.8, 'bezel', 'pink', 5, 2.7, 2.4, ROUND, 12)
        L.put(b, bs, x=sgn * 5.5, y=1.3, rot=sgn * 18)
        L.put(leaf(3.2, 1.7), x=sgn * 5.2, y=-1.9, rot=-90 + sgn * 30)
        L.put(leaf(2.8, 1.5), x=sgn * 7.6, y=-0.4, rot=sgn * 10 + (0 if sgn > 0 else 180))
        L.put(M.cylinder(1.1, 1.25, 1.25, 24).translate([sgn * 8.4, 1.6, 0]))
        L.seat('bezel', 1.5, sgn * 8.4, 1.6, 0.9 + 0.43 * 1.5 + 0.45, 'blush')
    return L


@design('octagon-garden', 'Octagon Garden', 'ring',
        'Lavender octagon (8x6) solitaire with a pink-centred blossom, a blush bud and leaves on each shoulder.')
def build_octagon_garden(size=6.0):
    p = nice(new_ring('octagon-garden', size, 'taper', w_top=3.2))
    L = Layout()
    octagon_garden_layout(L)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
