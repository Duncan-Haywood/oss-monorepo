"""b09: butterfly wrap rings.

The band rises into a pair of long filigree wings that wrap round the sides of the finger, as if the band
itself had become the butterfly. Stones in the body and at the wing tips.
Frame: x = around the finger, y = along the finger, z = up (wrapped with Wrap).
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _b09_ray(a, r0, r1, side=1):
    return [(side * r0 * math.cos(a), r0 * math.sin(a)), (side * r1 * math.cos(a), r1 * math.sin(a))]


def b09_wrap_wings(Lu=11.5, Wu=6.2, Ll=8.0, Wl=5.0, au=16, al=-30, style='classic'):
    """right wing (x>0) as a shapely polygon: long upper wing sweeping around the finger, shorter lower."""
    if style == 'swallow':
        up = petal_outline(Lu, Wu, a=0.8, b=0.22, base=-0.6, asym=0.12)
        lo = petal_outline(Ll, Wl, a=0.6, b=0.4, base=-0.6)
    elif style == 'scallop':
        up = petal_outline(Lu, Wu, a=0.7, b=0.3, base=-0.6, ruffle=0.08, ruffle_n=6)
        lo = petal_outline(Ll, Wl, a=0.6, b=0.33, base=-0.6, ruffle=0.1, ruffle_n=4)
    else:
        up = petal_outline(Lu, Wu, a=0.7, b=0.28, base=-0.6)
        lo = petal_outline(Ll, Wl, a=0.6, b=0.35, base=-0.6)
    up = sa.rotate(up, au, origin=(0, 0))
    lo = sa.rotate(lo, al, origin=(0, 0))
    return up, lo


def b09_body(t, head_y=4.2, tail_y=-5.0, antennae=True, ant_len=3.2):
    """raised body (thorax ridge + tapered abdomen + head) with curled antennae, in local frame."""
    parts = [capsule_chain([[0, head_y - 1.3, t * 0.6], [0, 0.5, t * 0.7], [0, tail_y + 1.0, t * 0.6],
                            [0, tail_y, t * 0.5]], [1.15, 1.2, 0.85, 0.6], 18)]
    parts.append(M.sphere(0.95, 20).translate([0, head_y, t * 0.6]))
    if antennae:
        for sgn in (-1, 1):
            pts = []
            for u in np.linspace(0, 1, 12):
                ang = math.radians(72 - 32 * u)
                r = 0.6 + ant_len * u
                pts.append([sgn * r * math.cos(ang), head_y + r * math.sin(ang), t * 0.6 + 0.1 * u])
            last = np.array(pts[-1])
            for u in np.linspace(0.25, 1.0, 4):
                a = math.pi * 0.85 * u
                pts.append([last[0] + sgn * 0.6 * (1 - math.cos(a)), last[1] - 0.6 * math.sin(a) + 0.2, last[2]])
            parts.append(capsule_chain(pts, 0.42, 10))
            parts.append(M.sphere(0.6, 14).translate(pts[-1]))
    return union(parts)


def b09_lace_holes(wing, solid, edge, pitch=2.0, rmax=0.62, rmin=0.4, bar=0.85, tries=5):
    """hex lattice of round holes, shrinking toward the rim / stone pads so every bar stays >= `bar`;
    the lattice offset/angle with the most open area wins."""
    minx, miny, maxx, maxy = wing.bounds
    cx, cy = (minx + maxx) / 2, (miny + maxy) / 2
    R = math.hypot(maxx - minx, maxy - miny) / 2 + pitch
    bnd = wing.exterior
    best = (0, [])
    for ang in (0, 15, 30, 45):
        ca, sn = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        for ox in np.linspace(0, pitch, tries, endpoint=False):
            for oy in np.linspace(0, pitch * 0.866, tries, endpoint=False):
                hs, area = [], 0.0
                n = int(R / pitch) + 1
                for j in range(-n, n + 1):
                    for i in range(-n, n + 1):
                        u = (i + 0.5 * (j % 2)) * pitch + ox
                        v = j * pitch * 0.866 + oy
                        pt = sg.Point(cx + ca * u - sn * v, cy + sn * u + ca * v)
                        if not wing.contains(pt) or solid.contains(pt):
                            continue
                        r = min(rmax, pt.distance(bnd) - edge, pt.distance(solid) - bar, (pitch - bar) / 2)
                        if r >= rmin:
                            hs.append((pt, r)); area += r * r
                if area > best[0]:
                    best = (area, hs)
    hs = best[1]
    return so.unary_union([p.buffer(r, 20) for p, r in hs]) if hs else sg.Polygon()


def b09_filigree(wing, up_axis, lo_axis, Lu, Ll, side, pads=(), rim=0.85, double=True, pattern='veins'):
    """openwork wing: outer rim, veins fanning from the body, an inner rim line, solid pads for stones."""
    if pattern == 'lace':  # graded honeycomb lace inside a rim, one central vein per wing for stiffness
        solid = so.unary_union(list(pads) + [sg.box(-1.6, -2.6, 1.6, 2.6)])
        holes = b09_lace_holes(wing, solid, rim, pitch=1.85, rmax=0.52, rmin=0.4, bar=0.8)
        shape = wing.difference(holes)
        return shape.buffer(0.06).buffer(-0.06)
    veins = [_b09_ray(up_axis + d, 0.5, Lu * 1.3, side) for d in (-0.36, -0.12, 0.12, 0.36)]
    veins += [_b09_ray(lo_axis + d, 0.5, Ll * 1.3, side) for d in (-0.3, 0.0, 0.3)]
    shape = openwork(wing, rim, veins, 0.82)
    if double:  # a second, inner rim line echoing the wing edge (only where the wing is wide enough)
        band = wing.buffer(-2.0).difference(wing.buffer(-2.82))
        shape = shape.union(band)
    for p in pads:
        shape = shape.union(p)
    # keep the root solid where the wing meets the body / band (strength + a clean join)
    shape = shape.union(wing.intersection(sg.box(-2.2, -3.2, 2.2, 3.2)))
    return shape.buffer(0.06).buffer(-0.06)


def b09_wrap_butterfly(L, t=1.0, Lu=11.5, Wu=6.2, Ll=8.0, Wl=5.0, au=16, al=-30, style='classic',
                       tip_up=('pear', 5, 3), tip_up_r=0.70, tip_lo=('round', 2.5), tip_lo_r=0.66,
                       tip_colors=('pink', 'lavender'), body_stones=(('marquise', (6, 3), -0.6, 'white'),),
                       head_stone=None, inner_stones=(), double=True, rot=0.0,
                       pattern='veins'):
    metal, seats = [], []
    up, lo = b09_wrap_wings(Lu, Wu, Ll, Wl, au, al, style)
    right = up.union(lo).buffer(0.25).buffer(-0.25)
    aU, aL = math.radians(au), math.radians(al)
    for side in (1, -1):
        wing = right if side > 0 else sa.scale(right, -1, 1, origin=(0, 0))
        pads = []
        # upper wing tip stone
        cx, cy = side * Lu * tip_up_r * math.cos(aU), Lu * tip_up_r * math.sin(aU)
        rot = math.degrees(math.atan2(cy, cx))
        if tip_up[0] == 'round':
            d = tip_up[1]
            seats.append(dict(kind='prong4', d=d, pos=(cx, cy, t + fz(d) - 0.1), color=tip_colors[0]))
            pads.append(sg.Point(cx, cy).buffer(d / 2 + 0.5, 32))
        else:
            sh, l_, w_ = tip_up
            seats.append(dict(kind='prong', shape=sh, d=(l_, w_), pos=(cx, cy, t + fz(w_) - 0.1), rot=rot,
                              color=tip_colors[0]))
            pads.append(sa.translate(sa.rotate(fancy_outline(sh, l_, w_), rot, origin=(0, 0)), cx, cy).buffer(0.45))
        # lower wing tip stone
        cx, cy = side * Ll * tip_lo_r * math.cos(aL), Ll * tip_lo_r * math.sin(aL)
        if tip_lo[0] == 'round':
            d = tip_lo[1]
            seats.append(dict(kind='prong4', d=d, pos=(cx, cy, t + fz(d) - 0.1), color=tip_colors[1]))
            pads.append(sg.Point(cx, cy).buffer(d / 2 + 0.5, 32))
        else:
            sh, l_, w_ = tip_lo
            rot = math.degrees(math.atan2(cy, cx))
            seats.append(dict(kind='prong', shape=sh, d=(l_, w_), pos=(cx, cy, t + fz(w_) - 0.1), rot=rot,
                              color=tip_colors[1]))
            pads.append(sa.translate(sa.rotate(fancy_outline(sh, l_, w_), rot, origin=(0, 0)), cx, cy).buffer(0.45))
        for (r_, a_, d, col) in inner_stones:
            a = math.radians(a_)
            cx, cy = side * r_ * math.cos(a), r_ * math.sin(a)
            seats.append(dict(kind='cup', d=d, pos=(cx, cy, t + 0.35), color=col))
            pads.append(sg.Point(cx, cy).buffer(d / 2 + 0.45, 24))
        shp = b09_filigree(wing, aU, aL, Lu, Ll, side, pads, double=double, pattern=pattern)
        metal.append(plate(shp, t, refine=None))
    head_y = 4.4
    metal.append(b09_body(t, head_y=head_y, tail_y=-5.2))
    for (sh, d, yy, col) in body_stones:
        if sh == 'round':
            seats.append(dict(kind='cup', d=d, pos=(0, yy, t + 0.55), color=col))
        else:
            seats.append(dict(kind='prong', shape=sh, d=d, pos=(0, yy, t + fz(min(d)) - 0.35),
                              rot=-90 if sh in ('heart', 'pear') else 90, color=col))
    if head_stone:
        seats.append(dict(kind='cup', d=head_stone[0], pos=(0, head_y, t * 0.6 + 0.75), color=head_stone[1]))
    L.put(union(metal), seats, rot=rot)
    return L


@design('b09-filigree-wrap-butterfly', 'Filigree Wrap Butterfly', 'ring',
        'The split band opens into long filigree wings that wrap round the finger: pink pear stones at the '
        'upper wing tips, lavender rounds at the lower tips, a white marquise body and a little head stone.')
def build_b09_filigree_wrap_butterfly(size=6.0):
    p = new_ring('b09-filigree-wrap-butterfly', size, 'split', w=1.4, t=1.5, gap_top=7.0, t_top=1.6, power=2.2)
    L = Layout()
    b09_wrap_butterfly(L, Lu=13.5, Wu=7.6, Ll=9.6, Wl=6.2, au=15, al=-30, tip_up_r=0.75, tip_lo_r=0.68,
                       inner_stones=((5.5, 15, 2.0, 'blush'),), head_stone=(1.8, 'pink'))
    L.apply(p, Wrap(p.Rtop - 0.45))
    return p



@design('b09-lace-heart-wrap', 'Lace Heart Wrap Butterfly', 'ring',
        'Honeycomb lace wings sweep from a beaded band right round to the sides of the finger, tipped with '
        'pink marquise and peach rounds; a blush heart stone forms the butterfly body.')
def build_b09_lace_heart_wrap(size=6.0):
    p = new_ring('b09-lace-heart-wrap', size, 'beaded', w=2.2, t=1.5)
    L = Layout()
    b09_wrap_butterfly(L, style='classic', pattern='lace', Lu=15.0, Wu=7.4, Ll=10.5, Wl=6.0, au=13, al=-27,
                       tip_up=('marquise', 6, 3), tip_up_r=0.76, tip_lo=('round', 2.5), tip_lo_r=0.7,
                       tip_colors=('pink', 'peach'),
                       body_stones=(('heart', (5, 5), -0.2, 'blush'),),
                       head_stone=(1.5, 'pink'), double=False)
    L.apply(p, Wrap(p.Rtop - 0.45))
    return p
