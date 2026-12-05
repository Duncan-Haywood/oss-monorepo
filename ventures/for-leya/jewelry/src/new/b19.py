"""b19: heart bracelets.

b19-sweetheart-halo-cuff  : slim tapered cuff; a 6 mm pink heart in a halo of 1.5 mm white bezels at the top,
                            small open (pierced) hearts trailing down each side with blush bezel dots between.
b19-linked-hearts-cuff    : cuff made of a chain of openwork hearts cast as one piece, each heart's point tucked
                            into the next one's cleft, a little bezel stone at every joint and a pink heart centre.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _b19_pts(line, step):
    n = max(3, int(round(line.length / step)))
    return [line.interpolate(i * line.length / n) for i in range(n)]


def _b19_open_heart(size, rim=0.9):
    h = heart(size)
    c = h.centroid
    h = sa.translate(h, -c.x, -c.y)
    return h.difference(h.buffer(-rim, join_style=1)).buffer(0.05).buffer(-0.05)


@design('b19-sweetheart-halo-cuff', 'Sweetheart Halo Cuff', 'bracelet',
        'Slim tapered cuff crowned by a 6 mm pink heart in a halo of tiny white stones, with little pierced hearts '
        'and blush stone dots trailing down each side.')
def build_b19_sweetheart_halo_cuff(size=None):
    p = new_cuff('b19-sweetheart-halo-cuff', w=3.4, t=1.5, taper=0.3)
    L = Layout()
    band_top = 0.35
    # ---- centre heart + halo
    hs = 6.0
    ho = sa.rotate(fancy_outline('heart', hs, hs), -90, origin=(0, 0))   # point toward -y
    pt = band_top + 0.75
    off = 1.55
    halo = _b19_pts(ho.buffer(off, join_style=1).exterior, 2.45)
    zc = pt + 0.43 * 1.5 + 0.45
    discs = [ho.buffer(0.4)]
    for q in halo:
        L.seat('bezel', 1.5, q.x, q.y, zc, 'white')
        discs.append(sg.Point(q.x, q.y).buffer(1.05))
    base = so.unary_union(discs).buffer(0.3).buffer(-0.3)
    base = base.difference(sa.scale(ho, 0.35, 0.35, origin=(0, 0)))
    L.put(plate(base, pt, refine=None))
    L.put(plate(sa.scale(ho, 0.62, 0.62, origin=(0, 0)).difference(sa.scale(ho, 0.3, 0.3, origin=(0, 0))), 0.9,
                pt - 0.1, refine=None))
    L.seats.append(dict(kind='prong', shape='heart', d=(hs, hs), pos=(0, 0, pt + 2.4), rot=-90, color='pink'))
    hx = base.bounds[2]
    # ---- open hearts trailing down the sides, getting smaller, with bezel dots between
    x = hx + 0.6
    sizes = [6.4, 5.8, 5.2, 4.7, 4.2]
    for i, s in enumerate(sizes):
        dot_d = 1.8 if i == 0 else 1.5
        x += dot_d / 2 + 0.5
        for sgn in (-1, 1):
            L.seat('bezel', dot_d, sgn * x, 0, band_top + 0.43 * dot_d + 0.55, 'blush' if i % 2 == 0 else 'pink')
            L.put(M.cylinder(0.5, dot_d / 2 + 0.6, dot_d / 2 + 0.6, 32).translate([sgn * x, 0, 0]))
        x += dot_d / 2 + 0.15 + s / 2
        oh = _b19_open_heart(s, 0.85)
        for sgn in (-1, 1):
            # hearts lean outward, point toward -y like the centre stone
            L.put(plate(sa.rotate(oh, -12 * sgn, origin=(0, 0)), 1.0, refine=None), x=sgn * x, y=0.3)
        x += s / 2 + 0.1
    L.apply(p, cuff_wrap(p))
    return p


def _b19_side_heart(S):
    """heart outline of width S, point toward +x; returns (poly, x_cleft, x_point) in its own frame."""
    h = sa.rotate(heart(S), 90, origin=(0, 0))
    k = S / 32.0
    return h, -5.0 * k, 17.0 * k


@design('b19-linked-hearts-cuff', 'Linked Hearts Cuff', 'bracelet',
        'Open cuff made entirely of linked openwork hearts cast as one piece, each point tucked into the next '
        'heart\'s cleft and capped with a tiny pastel stone, a 6 mm pink heart framed at the top.')
def build_b19_linked_hearts_cuff(size=None):
    T = 1.5
    RIM = 1.0
    p = Piece('b19-linked-hearts-cuff', 'bracelet', None)
    ell = Ellipse(29.0, 24.0)
    p.ell, p.half, p.t, p.w = ell, ell.total / 2 - 13.0, T, 6.0
    p.finger_cut = M.cylinder(90, 1.0, 1.0, 256, center=True).rotate([90, 0, 0]).scale([29.0, 1, 24.0])
    L = Layout()
    shapes = []
    # ---- centre frame: upright open heart around a 6 mm pink heart stone
    hs = 6.0
    F = 12.4
    frame = heart(F)
    c = frame.centroid
    frame = sa.translate(frame, -c.x, -c.y + 0.9).buffer(-0.7).buffer(0.7)   # stone centred, tip rounded
    inner = frame.buffer(-RIM, join_style=1)
    ho = sa.rotate(fancy_outline('heart', hs, hs), -90, origin=(0, 0))
    seat_plate = ho.buffer(-0.6)
    shapes += [frame.difference(inner), seat_plate]
    # four bars from the frame to the stone plate (hidden under the stone's girdle)
    for a in (0, 180, 270):
        ca, sa_ = math.cos(math.radians(a)), math.sin(math.radians(a))
        shapes.append(sg.LineString([(0, 0), (ca * F, sa_ * F)]).buffer(0.5).intersection(frame))
    L.seats.append(dict(kind='prong', shape='heart', d=(hs, hs), pos=(0, 0, T + fz(hs) - 0.4), rot=-90,
                        color='pink'))
    L.put(M.cylinder(1.0, 2.0, 2.0, 32).translate([0, 0, T - 0.1]))
    xe = frame.intersection(sg.LineString([(0, 0), (F, 0)])).bounds[2]
    # ---- chains of side hearts, points outward
    cols = ['lavender', 'white', 'pink', 'aqua', 'white', 'blush']
    end = p.half - 1.5
    for sgn in (-1, 1):
        x = xe - 0.5          # cleft of the first heart overlaps the frame's side
        i = 0
        while True:
            S = 9.0 - 0.18 * i
            h, xc, xp = _b19_side_heart(S)
            cx = x - xc
            if cx + xp > end:
                break
            ow = h.difference(h.buffer(-RIM, join_style=1))
            ow = sa.translate(ow, cx, 0)
            if sgn < 0:
                ow = sa.scale(ow, -1, 1, origin=(0, 0))
            shapes.append(ow)
            # little stone in a bezel over each joint (cleft / previous point)
            d = 1.8 if i < 6 else 1.5
            jx = sgn * (x + 0.25)
            L.seat('bezel', d, jx, 0, T + 0.43 * d + 0.5, cols[i % len(cols)] if i else 'white')
            shapes.append(sg.Point(jx, 0).buffer(d / 2 + 0.55))
            x = cx + xp - 0.9   # next cleft sits just inside this point
            i += 1
        # terminal: a round stone on the last point
        jx = sgn * (x + 0.6)
        L.seat('bezel', 2.0, jx, 0, T + 0.43 * 2.0 + 0.5, 'pink')
        shapes.append(sg.Point(jx, 0).buffer(1.0 + 0.6))
    shp = so.unary_union(shapes).buffer(0.25).buffer(-0.25)
    L.put(plate(shp, T, refine=None))
    L.apply(p, cuff_wrap(p, 0.35))
    return p
