"""b11: asymmetric garden cocktail rings.

Organic, deliberately lopsided clusters: a stone-petal flower, metal blossoms with stone hearts, leaves,
a little butterfly and scattered bezel-set rounds of different sizes and heights, all on one hidden
backing plate that hugs the band. Pastel multicolour.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

PT = 0.9  # backing plate thickness


class _Garden:
    """collects motifs plus their footprints so one backing plate can join them."""

    def __init__(self):
        self.L = Layout()
        self.feet = []

    def foot(self, geom, grow=0.0):
        self.feet.append(geom.buffer(grow) if grow else geom)

    def stone_flower(self, x, y, rot, shape, n, pl, pw, r, colors, center_d, center_color):
        sub = Layout()
        stone_flower(sub, shape, n, pl, pw, r, colors, center_d, center_color, plate_t=PT)
        self.L.put(union(sub.parts), sub.seats, x=x, y=y, rot=rot)
        self.foot(sg.Point(x, y).buffer(r * 0.9))

    def blossom(self, x, y, rot, d, color, petals=5, L=2.5, W=2.3, shape=ROUND, tilt=12, layers2=False, z=0.7):
        m, s = blossom(d, 'bezel', color, petals, L, W, shape, tilt, layers2=layers2) if d else \
            blossom(None, 'bezel', color, petals, L, W, shape, tilt, stam=True, layers2=layers2)
        self.L.put(m, s, x=x, y=y, z=z, rot=rot)
        self.foot(sg.Point(x, y).buffer(L * 0.45))

    def leaf(self, x, y, rot, L=3.8, W=2.0, serrate=0.0, z=0.45):
        self.L.put(leaf(L, W, serrate, 8), x=x, y=y, z=z, rot=rot)
        a = math.radians(rot)
        self.foot(sg.LineString([(x, y), (x + 0.45 * L * math.cos(a), y + 0.45 * L * math.sin(a))]).buffer(0.7))

    def butterfly(self, x, y, rot, span=9.0, style='round', pattern='spots', spot_d=1.5, colors=('lavender',), z=0.5,
                  body_stones=0):
        m, s, info = butterfly3d(span, style, pattern, 1.0, body_stones, 1.5, spot_d, antennae=True)
        seats = []
        for i, q in enumerate(s):
            q = dict(q); q['kind'] = 'bezel'; q['color'] = colors[i % len(colors)]
            px, py, pz = q['pos']; q['pos'] = (px, py, pz + 0.43 * q['d'] + 0.2)
            seats.append(q)
        self.L.put(m, seats, x=x, y=y, z=z, rot=rot)
        self.foot(sg.Point(x, y).buffer(span * 0.18))

    def rnd(self, x, y, d, color, lift=0.0):
        """scattered accent: bezel-set round on a little post, girdle `lift` mm higher than flush."""
        zg = PT + 0.43 * d + 0.2 + lift
        if lift > 0:
            r = 0.36 * d + 0.6
            self.L.put(M.cylinder(zg - 0.4, r, r, 28), x=x, y=y)
        self.L.seat('bezel', d, x, y, zg, color)
        self.foot(sg.Point(x, y).buffer(d / 2 + 0.2))

    def finish(self, p, extra=None, dihedral=0.0):
        base = so.unary_union(self.feet + ([extra] if extra is not None else []))
        base = base.buffer(0.8).buffer(-0.8)
        self.L.put(plate(base, PT, refine=None))
        self.L.apply(p, chain(lift(dihedral), Wrap(p.Rtop - 0.35)))
        return p


@design('b11-garden-posy', 'Garden Posy Cocktail', 'ring',
        'Lopsided garden cluster: a pink pear-petal stone flower, an aqua-hearted metal blossom, two leaves, '
        'a little lavender-spotted butterfly and a scatter of pastel rounds in four sizes.')
def build_b11_garden_posy(size=6.0):
    p = new_ring('b11-garden-posy', size, 'taper', w_top=3.4, t_top=1.8)
    G = _Garden()
    G.stone_flower(-3.6, 0.9, 12, 'pear', 5, 5, 3, 3.1, ['pink', 'blush'], 2.5, 'white')
    G.blossom(4.7, -2.5, 20, 1.8, 'aqua', 5, 3.0, 2.6, HEART, 10)
    G.butterfly(5.8, 3.4, -28, 9.0, 'round', 'veins', 1.5, ('lavender',), body_stones=1)
    G.leaf(-8.0, -3.0, 215, 4.4, 2.2)
    G.leaf(1.2, -5.2, -40, 3.6, 1.8)
    G.rnd(0.7, -3.2, 2.0, 'peach', 0.3)
    G.rnd(-8.6, 3.2, 1.8, 'mint', 0.0)
    G.rnd(9.4, -1.6, 1.8, 'yellow', 0.0)
    G.rnd(-2.4, -4.7, 1.5, 'lavender', 0.0)
    G.rnd(8.6, 6.4, 1.5, 'pink', 0.0)
    G.rnd(1.2, 4.6, 2.0, 'mint', 0.2)
    G.rnd(-6.8, -1.2 - 4.0, 1.5, 'aqua', 0.0)
    return G.finish(p)


@design('b11-meadow-spray', 'Meadow Spray Cocktail', 'ring',
        'A diagonal spray of garden: lavender marquise stone flower, two metal blossoms with blush and yellow hearts, '
        'leaves, a tiny pink-spotted butterfly alighting at one end and dewdrop rounds trailing to the other.')
def build_b11_meadow_spray(size=6.0):
    p = new_ring('b11-meadow-spray', size, 'split', gap_top=4.2)
    G = _Garden()
    G.stone_flower(-1.0, 0.4, 0, 'marquise', 6, 4, 2, 2.6, ['lavender', 'white'], 2.0, 'yellow')
    G.blossom(-6.9, -2.3, 10, 1.5, 'blush', 5, 2.8, 2.5, HEART, 10)
    G.blossom(5.0, 2.6, -15, 1.5, 'yellow', 6, 2.6, 1.9, DAISY, 12)
    G.butterfly(-7.4, 3.6, 25, 8.5, 'classic', 'veins', 1.5, ('pink',), body_stones=1)
    G.leaf(3.4, -2.4, -25, 3.8, 1.9)
    G.leaf(-9.0, -3.6, 205, 3.4, 1.7)
    G.rnd(7.8, -0.6, 2.0, 'aqua', 0.2)
    G.rnd(9.8, -2.6, 1.5, 'peach', 0.0)
    G.rnd(8.9, 1.6, 1.5, 'mint', 0.0)
    G.rnd(-3.6, -3.9, 1.5, 'mint', 0.0)
    G.rnd(1.4, 4.5, 1.8, 'pink', 0.1)
    return G.finish(p)
