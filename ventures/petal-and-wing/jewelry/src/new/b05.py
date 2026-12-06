"""b05: coquette bows.

(1) a bow ring whose puffed ribbon loops and tails are lined with a row of tiny flush-set stones,
    a heart stone in the knot;
(2) a cuff with a row of little puffed bows, each with a stone knot.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _b05_loop(Lx, W, Win, base_in):
    """one ribbon loop pointing +x from the knot: outer petal minus an inner slot."""
    outer = petal_outline(Lx, W, a=0.5, b=0.28, base=0.0)
    inner = petal_outline(Lx - 2.7, Win, a=0.55, b=0.35, base=base_in)
    return outer, inner


def _b05_tail(L, W, ang):
    """ribbon tail hanging from the knot toward -y, swallow-notched end; ang = splay from -y (deg)."""
    t = petal_outline(L, W, a=0.25, b=0.08, base=0.0, notch=0.75)
    return sa.rotate(t, -90 + ang, origin=(0, 0))


def _b05_path_stones(path, d, gap, keep, start=0.0):
    """evenly spaced stone centres along a line string, kept where `keep(pt)` is true."""
    n = int(path.length // (d + gap))
    out = []
    for i in range(n):
        p = path.interpolate(start + i * path.length / n)
        if keep(p):
            out.append((p.x, p.y))
    return out


def _b05_beads(shape, t, bead_r=0.36, pitch=0.8, inset=0.36, z_extra=0.0):
    parts = []
    polys = list(shape.geoms) if hasattr(shape, 'geoms') else [shape]
    for g in polys:
        for ring in [g.exterior]:
            ring = sg.Polygon(ring).buffer(-inset, join_style=1).exterior
            n = max(6, int(ring.length // pitch))
            for i in range(n):
                p = ring.interpolate(ring.length * i / n)
                parts.append(M.sphere(bead_r, 10).scale([1, 1, 0.8]).translate([p.x, p.y, t + z_extra]))
    return parts


# ================================================================== (1) stone-lined bow ring

@design('b05-jewelled-ribbon-bow', 'Jewelled Ribbon Bow', 'ring',
        'Puffed ribbon bow whose loops and swallow-tail ribbons are lined with tiny pink and blush stones, '
        'a white heart in the knot, slim band.')
def build_b05_jewelled_ribbon_bow(size=6.0):
    p = new_ring('b05-jewelled-ribbon-bow', size, 'slim', w_top=2.6, t_top=1.7)
    t = 1.3
    d = 1.5
    Lx, W = 8.2, 7.4
    metal, seats = [], []
    loops = []
    for sgn in (-1, 1):
        outer, inner = _b05_loop(Lx, W, 1.6, 2.8)
        outer = sa.rotate(sa.scale(outer, sgn, 1, origin=(0, 0)), sgn * 9, origin=(0, 0))
        inner = sa.rotate(sa.scale(inner, sgn, 1, origin=(0, 0)), sgn * 9, origin=(0, 0))
        band = outer.difference(inner)
        loops.append(band)
        # stone path: midway across the ribbon band
        mid = outer.buffer(-1.5, join_style=1).exterior
        keep = lambda q, inner=inner: abs(q.x) > 2.9 and inner.distance(q) >= d / 2 + 0.25
        for (x, y) in _b05_path_stones(mid, d, 0.36, keep):
            u = min(1.0, abs(x) / Lx)
            seats.append(dict(kind='flush', d=d, pos=(x, y, t - 0.12), color='blush' if u < 0.55 else 'pink'))
    tails = []
    for sgn in (-1, 1):
        tl = _b05_tail(8.0, 3.0, sgn * 24)
        tails.append(tl)
        # a line of stones down the tail centre
        ang = math.radians(-90 + sgn * 24)
        for r in (2.8, 4.6, 6.3):
            seats.append(dict(kind='flush', d=d, pos=(r * math.cos(ang), r * math.sin(ang), t - 0.12), color='blush'))
    ribbon = so.unary_union(loops + tails)
    metal.append(plate(ribbon, t, refine=None))
    metal += _b05_beads(ribbon, t)
    # knot: a domed oval wrap over the centre
    knot = M.sphere(1.0, 40).scale([2.4, 2.7, 1.3]).translate([0, 0.1, t - 0.1])
    metal.append(knot)
    seats.append(dict(kind='prong', shape='heart', d=(5, 5), pos=(0, 0.0, t + fz(5) - 0.2), rot=-90, color='white'))

    def puff(P):
        P = P.copy()
        x, y = P[:, 0], P[:, 1]
        r = np.clip(np.abs(x) / Lx, 0, 1)
        loop_w = smoothstep(-2.5, 0.0, y)  # loops (y > ~-1) puff, tails stay flatter
        P[:, 2] += 1.1 * np.sin(r * np.pi) * loop_w + 0.06 * np.abs(y) * (1 - loop_w)
        return P
    L = Layout().put(union(metal), seats)
    L.apply(p, chain(puff, Wrap(p.Rtop - 0.35)))
    return p


# ================================================================== (2) cuff with a row of little bows

def _b05_bow(scale=1.0, t=1.0, lined=False, knot_d=2.5, knot_color='pink', line_colors=('blush', 'pink'),
             beads=True):
    """flat (un-puffed) bow in its own frame; returns metal, seats, loop length."""
    Lx, W = 5.4 * scale, 4.8 * scale
    shapes, seats = [], []
    for sgn in (-1, 1):
        outer = petal_outline(Lx, W, a=0.5, b=0.28, base=0.0)
        inner = petal_outline(Lx - 1.5 * scale - (0.9 if lined else 0), 1.5 * scale, a=0.55, b=0.35,
                              base=1.9 * scale)
        outer = sa.rotate(sa.scale(outer, sgn, 1, origin=(0, 0)), sgn * 9, origin=(0, 0))
        inner = sa.rotate(sa.scale(inner, sgn, 1, origin=(0, 0)), sgn * 9, origin=(0, 0))
        if lined:
            shapes.append(outer.difference(inner))
        else:
            shapes.append(outer)
            # one stone in the middle of each solid loop
            c = sa.rotate(sg.Point(sgn * 0.6 * Lx, 0.0), sgn * 9, origin=(0, 0))
            seats.append(dict(kind='flush', d=1.8, pos=(c.x, c.y, t - 0.12), color=line_colors[1]))
        if lined:
            mid = outer.buffer(-1.5, join_style=1).exterior
            keep = lambda q, inner=inner: abs(q.x) > 2.6 and inner.distance(q) >= 0.75 + 0.25
            for (x, y) in _b05_path_stones(mid, 1.5, 0.36, keep):
                u = min(1.0, abs(x) / Lx)
                seats.append(dict(kind='flush', d=1.5, pos=(x, y, t - 0.12),
                                  color=line_colors[0] if u < 0.55 else line_colors[1]))
        tl = _b05_tail(4.6 * scale, 2.2 * scale if not lined else 3.0, sgn * 26)
        shapes.append(tl)
        if lined:
            ang = math.radians(-90 + sgn * 26)
            for r in (2.8, 4.6):
                seats.append(dict(kind='flush', d=1.5, pos=(r * math.cos(ang), r * math.sin(ang), t - 0.12),
                                  color=line_colors[0]))
    rib = so.unary_union(shapes)
    metal = [plate(rib, t, refine=None)]
    if beads:
        metal += _b05_beads(rib, t, bead_r=0.33, pitch=0.75, inset=0.34)
    kr = 0.62 * knot_d + 0.5
    metal.append(M.sphere(1.0, 36).scale([kr, kr * 1.1, 1.0]).translate([0, 0, t - 0.1]))
    seats.append(dict(kind='bezel' if knot_d >= 3 else 'cup', d=knot_d, pos=(0, 0, t + 0.43 * knot_d + 0.3),
                      color=knot_color))
    return union(metal), seats, Lx


@design('b05-bow-parade-cuff', 'Bow Parade Cuff', 'bracelet',
        'Slim cuff with a row of seven puffed ribbon bows graduating from a stone-lined centre bow with a pink knot '
        'to little bows with a white knot and a blush, lavender or pink stone in each loop.')
def build_b05_bow_parade_cuff(size=None):
    p = new_cuff('b05-bow-parade-cuff', w=3.4, t=1.8, taper=0.3)
    L = Layout()
    centres = []
    spec = [(-35.5, 0.75, False, 2.0, 'white', 'pink'), (-25.5, 0.85, False, 2.0, 'white', 'lavender'),
            (-14.5, 1.0, False, 2.5, 'white', 'blush'), (0, 1.35, True, 4.0, 'pink', 'blush'),
            (14.5, 1.0, False, 2.5, 'white', 'blush'), (25.5, 0.85, False, 2.0, 'white', 'lavender'),
            (35.5, 0.75, False, 2.0, 'white', 'pink')]
    for x, sc, lined, kd, col, lc in spec:
        m, s, Lx = _b05_bow(sc, 1.3, lined, kd, col, line_colors=('blush', lc) if not lined else ('blush', 'pink'))
        L.put(m, s, x=x)
        centres.append((x, Lx))

    def puff(P):
        P = P.copy()
        x, y = P[:, 0], P[:, 1]
        for cx, Lx in centres:
            dx = x - cx
            r = np.clip(np.abs(dx) / Lx, 0, 1)
            near = (np.abs(dx) < Lx + 0.5) & (np.abs(y) < Lx * 1.6)
            loop_w = smoothstep(-2.0, 0.0, y)
            P[:, 2] += near * (0.16 * Lx * np.sin(r * np.pi) * loop_w)
        return P
    L.apply(p, chain(puff, cuff_wrap(p)))
    return p
