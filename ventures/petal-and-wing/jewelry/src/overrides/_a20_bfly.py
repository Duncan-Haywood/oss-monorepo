"""a20: copy of a18's clearance-solved jewel_butterfly (overrides/_a18_lib.py, lines 1-112) so the cuff does not change if that file changes."""
from designs import *
import math
import numpy as np

GAP = 0.5  # girdle-to-girdle clearance so neighbouring prongs never sit on a neighbour's stone


def outline_at(shape, l_, w_, x, y, rot):
    if shape == 'round':
        return sg.Point(x, y).buffer(l_ / 2, 48)
    return sa.translate(sa.rotate(fancy_outline(shape, l_, w_), rot, origin=(0, 0)), x, y)


def solve_out(shape, l_, w_, ang, rot, others, gap=GAP, start=0.5):
    """slide a stone outward along direction ang (deg) until it clears every outline in others by gap."""
    a = math.radians(ang)
    d = start
    while True:
        x, y = d * math.cos(a), d * math.sin(a)
        p = outline_at(shape, l_, w_, x, y, rot)
        if all(p.distance(o) >= gap for o in others):
            return x, y, p
        d += 0.05


def milgrain(poly, z, r=0.4, pitch=1.05):
    """beaded border along a polygon's outline (granulation; beads 0.8 mm dia, they fuse into the plate edge)."""
    out = []
    geoms = poly.geoms if hasattr(poly, 'geoms') else [poly]
    for g in geoms:
        ring = g.exterior
        n = max(8, int(ring.length / pitch))
        for i in range(n):
            q = ring.interpolate(i * ring.length / n)
            out.append(M.sphere(r, 10).translate([q.x, q.y, z]))
    return out


def jewel_butterfly(L, upper=('pear', 7, 5), lower=('pear', 5, 3), colors=('pink', 'lavender'),
                    body=('marquise', 6, 3, 'white'), accent=(1.8, 'white'), up_ang=30, lo_ang=-36,
                    plate_t=1.0, rim=0.85, openwork=True):
    """butterfly whose wings are fancy stones. every stone is slid out until it clears its neighbours by GAP,
    so prongs never sit on a neighbour. metal: one wing-shaped plate with a milgrain edge, a head bead and
    curled antennae. body is a marquise along the finger, or a row of rounds."""
    seats, outl = [], []
    # body
    if body[0] == 'marquise':
        _, bl, bw, bc = body
        bp = outline_at('marquise', bl, bw, 0, -0.3, 90)
        seats.append(dict(kind='prong', shape='marquise', d=(bl, bw), pos=(0, -0.3, plate_t + fz(bw) - 0.2), rot=90, color=bc))
        outl.append(bp)
        body_top, body_bot = -0.3 + bl / 2, -0.3 - bl / 2
    else:  # ('rounds', [d...], color)
        _, ds, bc = body
        yy = 2.0
        body_top = yy + ds[0] / 2
        for d in ds:
            yy_c = yy
            seats.append(dict(kind='prong4', d=d, pos=(0, yy_c, plate_t + fz(d) - 0.2), color=bc, bead='dome_gran'))
            outl.append(sg.Point(0, yy_c).buffer(d / 2, 48))
            yy -= d / 2 + 0.55 + (ds[ds.index(d) + 1] / 2 if ds.index(d) + 1 < len(ds) else 0)
        body_bot = yy + 0.5
    wing = []
    for side in (1, -1):
        placed = []
        for (sh, l_, w_, ang, col) in ((upper[0], upper[1], upper[2], up_ang, colors[0]),
                                        (lower[0], lower[1], lower[2], lo_ang, colors[1])):
            ang_s = ang if side > 0 else 180 - ang
            rot = ang_s + (180 if sh in ('pear', 'heart') else 0)
            x, y, p = solve_out(sh, l_, w_, ang_s, rot, outl + placed)
            placed.append(p)
            seats.append(dict(kind='prong', shape=sh, d=(l_, w_), pos=(x, y, plate_t + fz(min(l_, w_))), rot=rot, color=col))
        outl += placed
        wing += placed
        if accent:
            ad, acol = accent
            # sparkle at the outer notch between upper and lower wing
            ax, ay, ap = solve_out('round', ad, ad, 0 if side > 0 else 180, 0, outl, gap=0.45, start=2.0)
            # pull it back in toward the notch if it ended far outside the wing pair
            seats.append(dict(kind='prong4', d=ad, pos=(ax, ay, plate_t + fz(ad) - 0.1), color=acol, bead='dome_gran'))
            outl.append(ap)
            wing.append(ap)
    spine = sg.box(-1.1, body_bot - 0.6, 1.1, body_top + 1.2)
    shape = so.unary_union([o.buffer(rim) for o in outl] + [spine])
    shape = shape.buffer(0.6).buffer(-0.6)
    if openwork:
        # lacy wings: keep a 1.1 mm rim, a pad under each stone and the body spine; open the gaps between stones
        frame = shape.difference(shape.buffer(-1.1))
        pads = so.unary_union([o.buffer(0.3) for o in outl] + [spine])
        solid = so.unary_union([frame, pads]).buffer(0.25).buffer(-0.25)
        holes = shape.difference(solid).buffer(-0.05)
        # drop slivers too small to cast clean (they are left solid)
        keep = [h for h in getattr(holes, 'geoms', [holes]) if h.area > 1.2 and h.buffer(-0.45).area > 0]
        body_plate = shape.difference(so.unary_union(keep).buffer(0.05)) if keep else shape
    else:
        body_plate = shape
    metal = [plate(body_plate, plate_t, refine=None)]
    metal += milgrain(shape.buffer(-0.15), plate_t - 0.05)
    head_y = body_top + 1.25
    metal.append(M.sphere(1.0, 20).scale([1, 1, 0.85]).translate([0, head_y, plate_t + 0.35]))
    for sgn in (-1, 1):
        pts = [[sgn * (0.35 + 3.0 * u * math.cos(math.radians(72 - 34 * u))),
                head_y + 0.4 + 3.0 * u * math.sin(math.radians(72 - 34 * u)), plate_t + 0.45 + 0.5 * u] for u in np.linspace(0, 1, 12)]
        metal.append(capsule_chain(pts, 0.42, 10))
        metal.append(M.sphere(0.7, 14).translate(pts[-1]))
    L.put(union(metal), seats)
    return L


