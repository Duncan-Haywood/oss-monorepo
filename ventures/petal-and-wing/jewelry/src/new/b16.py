"""b16: double-tier starburst flowers. Two tiers of marquise petals (outer larger, inner rotated half a petal and
raised on a stepped plate) around a round centre stone. Every stone is slid out until its girdle clears its
neighbours, so prongs never sit on a neighbour's stone.

b16-rainbow-starburst : pastel rainbow outer tier, white inner tier, aqua centre, rope shank.
b16-sunny-daisy-burst : white outer tier, yellow inner tier, yellow centre, scallop shank.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _outline(shape, l_, w_, x, y, rot):
    if shape == 'round':
        return sg.Point(x, y).buffer(l_ / 2, 48)
    return sa.translate(sa.rotate(fancy_outline(shape, l_, w_), rot, origin=(0, 0)), x, y)


def _slide(shape, l_, w_, ang, rot, others, gap=0.5, start=0.5):
    a = math.radians(ang)
    d = start
    while True:
        x, y = d * math.cos(a), d * math.sin(a)
        p = _outline(shape, l_, w_, x, y, rot)
        if all(p.distance(o) >= gap for o in others):
            return x, y, p
        d += 0.05


def _milgrain(poly, z, r=0.4, pitch=1.05):
    out = []
    for g in (poly.geoms if hasattr(poly, 'geoms') else [poly]):
        ring = g.exterior
        n = max(8, int(ring.length / pitch))
        for i in range(n):
            q = ring.interpolate(i * ring.length / n)
            out.append(M.sphere(r, 10).translate([q.x, q.y, z]))
    return out


def _cup(k):
    def f(P):
        P = P.copy()
        P[:, 2] += k * np.hypot(P[:, 0], P[:, 1])
        return P
    return f


def double_starburst(L, n, outer, inner, outer_colors, inner_colors, center, sparkle=None,
                     plate_t=0.95, step=0.7, rim=0.7, gap=0.5, rot0=90.0):
    """outer: (l, w) marquise; inner: (l, w) marquise rotated 180/n and raised by `step`; center: (d, color).
    sparkle: (d, color) bezel-set rounds in the notches between outer petals, or None."""
    cd, cc = center
    c_out = sg.Point(0, 0).buffer(cd / 2, 48)
    seats = []
    z1 = plate_t                     # top of base plate
    z2 = plate_t + step              # top of the raised inner plate
    seats.append(dict(kind='prong6', d=cd, pos=(0, 0, z2 + fz(cd) + 0.35), color=cc))
    inner_p, outer_p, spark_p = [], [], []
    il, iw = inner
    for i in range(n):
        a = rot0 + 360.0 * (i + 0.5) / n
        x, y, p = _slide('marquise', il, iw, a, a, [c_out], gap=gap)
        inner_p.append(p)
        seats.append(dict(kind='prong', shape='marquise', d=(il, iw), pos=(x, y, z2 + fz(iw)), rot=a,
                          color=inner_colors[i % len(inner_colors)]))
    ol, ow = outer
    for i in range(n):
        a = rot0 + 360.0 * i / n
        x, y, p = _slide('marquise', ol, ow, a, a, [c_out] + inner_p, gap=gap)
        outer_p.append(p)
        seats.append(dict(kind='prong', shape='marquise', d=(ol, ow), pos=(x, y, z1 + fz(ow)), rot=a,
                          color=outer_colors[i % len(outer_colors)]))
    if sparkle:
        sd, sc = sparkle
        for i in range(n):
            a = rot0 + 360.0 * (i + 0.5) / n
            x, y, p = _slide('round', sd, sd, a, 0, [c_out] + inner_p + outer_p, gap=0.45,
                             start=max(q.centroid.distance(sg.Point(0, 0)) for q in inner_p))
            spark_p.append(p)
            seats.append(dict(kind='bezel', d=sd, pos=(x, y, z1 + 0.43 * sd + 0.45), color=sc))
    # base plate under everything (flower-shaped), raised plate under the inner tier and centre
    base = so.unary_union([o.buffer(rim) for o in [c_out] + inner_p + outer_p + spark_p]).buffer(0.5).buffer(-0.5)
    top = so.unary_union([o.buffer(rim * 1.1) for o in [c_out] + inner_p]).buffer(0.4).buffer(-0.4)
    # keep the step wall clear of the outer tier's seat cutters (no knife-edge slivers)
    top = top.difference(so.unary_union(outer_p).buffer(0.35)).buffer(-0.2).buffer(0.2)
    metal = [plate(base, plate_t, refine=None),
             plate(top, step + 0.15, refine=None).translate([0, 0, plate_t - 0.15])]
    metal += _milgrain(base.buffer(-0.15), plate_t - 0.05)
    metal.append(M.cylinder(0.9, cd * 0.4 + 0.5, cd * 0.35, 32).translate([0, 0, z2 - 0.1]))
    L.put(union(metal), seats)
    return base


@design('b16-rainbow-starburst', 'Rainbow Double Starburst', 'ring',
        'Two tiers of marquise petals: five pastel rainbow 6x3 marquises below, five white 4x2 marquises turned '
        'half a petal and raised on a stepped milgrain plate, around a 3.5 mm aqua centre, on a rope shank.')
def _d1(size=6.0):
    p = new_ring('b16-rainbow-starburst', size, 'rope')
    L = Layout()
    double_starburst(L, 5, (6, 3), (4, 2), ['pink', 'peach', 'yellow', 'mint', 'lavender'], ['white'],
                     (3.5, 'aqua'), gap=0.45)
    L.apply(p, chain(_cup(0.10), Wrap(p.Rtop - 0.35)))
    return p


@design('b16-sunny-daisy-burst', 'Sunny Daisy Starburst', 'ring',
        'A daisy in two tiers: six white 5x2.5 marquise petals below, six yellow 4x2 marquises raised and '
        'turned between them, around a 3 mm yellow centre, on a scallop shank.')
def _d2(size=6.0):
    p = new_ring('b16-sunny-daisy-burst', size, 'scallop')
    L = Layout()
    double_starburst(L, 6, (5, 2.5), (4, 2), ['white'], ['yellow'], (3.0, 'yellow'), gap=0.45)
    L.apply(p, chain(_cup(0.10), Wrap(p.Rtop - 0.35)))
    return p
