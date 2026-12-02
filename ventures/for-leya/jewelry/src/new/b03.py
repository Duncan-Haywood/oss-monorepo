"""b03: heart rings.

b03-sweetheart-halo-bows : 6 mm heart centre, halo of 1.5 mm rounds, little puffed bows on the shoulders.
b03-two-hearts-bypass    : open bypass band whose two ends are wire-framed heart stones meeting side by side.
"""
from designs import *
from jlib import _poly_pts
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _b03_halo_points(outline, offset, pitch):
    """evenly spaced points on outline.buffer(offset), symmetric about the y axis (start at the bottom point)."""
    ring = outline.buffer(offset, 48).exterior
    P = ring.length
    n = int(P // pitch)
    n -= n % 2
    # start where the ring crosses the y axis below the shape
    cross = ring.intersection(sg.LineString([(0, -50), (0, 0)]))
    start = cross if cross.geom_type == 'Point' else min(cross.geoms, key=lambda g: g.y)
    s0 = ring.project(start)
    pts = [ring.interpolate((s0 + P * i / n) % P) for i in range(n)]
    return [(q.x, q.y) for q in pts]


def _b03_bow(span=5.2, t=1.2, puff=0.9):
    """small puffed ribbon bow, loops along x, tails toward -y; local z=0 at its base."""
    lw = span / 2
    loop = petal_outline(lw, lw * 0.82, a=0.5, b=0.3, base=0.0)
    inner = petal_outline(lw * 0.8, lw * 0.34, a=0.5, b=0.35, base=lw * 0.4)
    hub = sg.Point(0, 0).buffer(1.1, 32)
    parts = []
    for sgn in (-1, 1):
        lp = sa.scale(loop, sgn, 1, origin=(0, 0))
        hole = sa.scale(inner, sgn, 1, origin=(0, 0))
        parts.append(plate(lp.difference(hole).union(hub).buffer(0.25).buffer(-0.25), t, refine=None))
        tail = petal_outline(lw * 0.85, 1.7, a=0.35, b=0.45, base=0.0)
        tail = sa.rotate(tail, -90 - sgn * 28, origin=(0, 0))
        parts.append(plate(tail, t, refine=None))
    loops = union(parts).refine_to_length(0.35)

    def f(P):
        P = P.copy()
        u = np.clip(np.abs(P[:, 0]) / lw, 0, 1)
        P[:, 2] += puff * np.sin(u * np.pi)
        return P
    loops = loops.warp_batch(f)
    knot = M.sphere(1.3, 24).scale([1.0, 1.15, 0.85]).translate([0, 0, 0.6])
    return union([loops, knot])


def _b03_heart_hole_fix(p):
    """jlib's fancy_cutter cuts a heart's light hole as two convex halves, which leaves a knife-thin fin of
    metal in the cleft notch (wedge between the halves). For every heart seat, cut the hole's convex hull
    too, with-gems only (the no-gems bead fills that space anyway)."""
    extra = []
    for st in p.seats:
        if st.shape_name != 'heart':
            continue
        Lh, Wh = st.d
        m = min(Lh, Wh)
        ho = fancy_outline('heart', Lh, Wh, 64)
        hole = sa.scale(ho, 0.42, 0.42, origin=(0, 0)).convex_hull
        pts = np.concatenate([_poly_pts(hole, -0.26 * m), _poly_pts(hole, -(m + 1.6))])
        extra.append(M.hull_points(pts).transform(st.frame))
        # same wedge in the pavilion cone, only up to just under the girdle
        cone = sa.scale(ho, 0.9, 0.9, origin=(0, 0)).convex_hull
        pts = np.concatenate([_poly_pts(cone, -0.08 * m), _poly_pts(hole, -0.27 * m)])
        extra.append(M.hull_points(pts).transform(st.frame))
    orig = p.build

    def build(gems=True):
        if gems and extra:
            p.cutters = p.cutters + extra
            try:
                return orig(gems)
            finally:
                p.cutters = [c for c in p.cutters if all(c is not e for e in extra)]
        return orig(gems)
    p.build = build
    return p


# ------------------------------------------------------------------ 1. halo heart with bows

def _b03_halo_heart(L, size=6.0, color='pink', halo_color='white', bow_color='blush', milgrain=False):
    ho = fancy_outline('heart', size, size)
    ho = sa.rotate(ho, -90, origin=(0, 0))          # point toward -y (toward the hand)
    plate_t = 0.95
    rail_t = 1.55                                   # the halo rail is a thicker band the stones sink into
    off = 0.75 + 0.65                               # halo stone centres just beyond the heart girdle
    pts = _b03_halo_points(ho, off, 2.3)
    outer = ho.buffer(off + 1.05, 48)
    gallery = outer.difference(ho.buffer(off - 1.05, 48))
    L.put(plate(gallery, rail_t, refine=None))
    # stones set flush in the rail, held by a raised grain between each pair
    n = len(pts)
    for i, (x, y) in enumerate(pts):
        L.seat('flush', 1.5, x, y, rail_t - 0.12, halo_color)
        x2, y2 = pts[(i + 1) % n]
        L.put(M.sphere(0.45, 12).translate([(x + x2) / 2, (y + y2) / 2, rail_t - 0.05]))
    # milgrain: small beads round the outer edge of the halo
    rim = outer.exterior
    nb = int(rim.length // 0.9)
    for i in range(nb if milgrain else 0):
        q = rim.interpolate(rim.length * i / nb)
        L.put(M.sphere(0.42, 10).translate([q.x, q.y, rail_t * 0.5]))
    # centre: heart head on a post, with two bars to the halo gallery
    # solid round post round the head's base (fills the slivers the heart's cleft notch leaves round the light hole)
    L.put(M.cylinder(2.3, 2.15, 2.15, 40).translate([0, 0, -0.6]))
    for a in (0, 180):
        ca = math.cos(math.radians(a))
        L.put(capsule_chain([[0, 0, 0.45], [ca * (off + 0.3 + 3.0), 0, 0.45]], 0.5, 10))
    L.seats.append(dict(kind='prong', shape='heart', d=(size, size), pos=(0, 0, plate_t + fz(size) - 0.1), rot=-90,
                        color=color))
    # bows on the shoulders, knots set with a 1.5 mm stone
    bx = outer.bounds[2] + 1.5
    for sgn in (-1, 1):
        # polished metal bow on each shoulder, its inner loop tucked under the halo edge
        L.put(_b03_bow(6.0, puff=0.7), x=sgn * bx, y=0.0, rot=sgn * 90)
    return L


@design('b03-sweetheart-halo-bows', 'Sweetheart Halo with Bows', 'ring',
        '6 mm pink heart in three prongs, a halo of tiny white rounds, and a puffed ribbon bow on each shoulder.')
def build_b03_sweetheart_halo_bows(size=6.0):
    p = new_ring('b03-sweetheart-halo-bows', size, 'taper', w_top=4.0, t_top=1.8, w_bot=2.0)
    L = Layout()
    _b03_halo_heart(L)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return _b03_heart_hole_fix(p)


# ------------------------------------------------------------------ 2. two hearts meeting (bypass)

def _b03_heart_end(stone=5.0, color='pink', frame=8.0, rot=0.0, zf=2.5):
    """a heart stone inside an open wire heart frame at mid-stone height; returns (metal, seats)."""
    h = sa.rotate(heart(frame), rot, origin=(0, 0))
    b = h.bounds
    h = sa.translate(h, -(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2)
    ring = h.exterior
    n = 72
    pts = [ring.interpolate(ring.length * i / n) for i in range(n)]
    wire = capsule_chain([[q.x, q.y, zf] for q in pts], 0.5, 10, closed=True)
    # three short struts from the post up to the frame (at the point and the two lobes)
    struts = []
    for a in (-90 + rot, 40 + rot, 140 + rot):
        ca, sn = math.cos(math.radians(a)), math.sin(math.radians(a))
        far = sg.LineString([(0, 0), (20 * ca, 20 * sn)]).intersection(ring)
        if far.geom_type != 'Point':
            far = max(far.geoms, key=lambda g: g.distance(sg.Point(0, 0)))
        struts.append(capsule_chain([[0.9 * ca, 0.9 * sn, -0.2], [far.x, far.y, zf]], 0.5, 10))
    # a grain at the heart's cleft
    top = sg.LineString([(0, 0), (20 * math.cos(math.radians(90 + rot)), 20 * math.sin(math.radians(90 + rot)))]).intersection(ring)
    if top.geom_type != 'Point':
        top = min(top.geoms, key=lambda g: g.distance(sg.Point(0, 0)))
    grain = M.sphere(0.65, 16).translate([top.x, top.y, zf + 0.25])
    post = M.cylinder(1.9, 1.6, 1.8, 32).translate([0, 0, -0.5])
    seats = [dict(kind='prong', shape='heart', d=(stone, stone), pos=(0, 0, 1.0 + fz(stone) - 0.3),
                  rot=rot - 90, color=color)]
    return union([wire, post, grain] + struts), seats


@design('b03-two-hearts-bypass', 'Two Hearts Meeting', 'ring',
        'Open bypass band; each end is a wire-framed heart holding a 5 mm heart stone, the two hearts leaning together.')
def build_b03_two_hearts_bypass(size=6.0):
    return _b03_heart_hole_fix(bypass('b03-two-hearts-bypass', size,
                  lambda: _b03_heart_end(5.0, 'pink', rot=-18),
                  lambda: _b03_heart_end(5.0, 'lavender', rot=18),
                  wire_r=0.85, overlap_deg=25, y_sep=2.6, color='pink', leaves=False))
