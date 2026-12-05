"""a06 helpers (no designs registered here): jewelled-wing butterfly with real lace / veins and solid stone pads.
Used by overrides/{butterfly-garden,fluttering-lace,swallowtail-jewels,round-lace-butterfly,diagonal-filigree}.py."""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def a06_milgrain(poly, z, r=0.42, pitch=1.1, inset=0.45):
    """beaded border just inside a polygon's outline (beads fuse into the plate)."""
    ring = poly.buffer(-inset).exterior
    n = max(6, int(ring.length / pitch))
    pts = [ring.interpolate(i / n, normalized=True) for i in range(n)]
    return union([M.sphere(r, 10).translate([p.x, p.y, z]) for p in pts])


def a06_body(span, t, body_len=None, antennae=True):
    bl = body_len or span * 0.62
    body = [M.sphere(1.0, 24).scale([1.05, 1.5, 1.0]).translate([0, bl * 0.12, t * 0.7])]
    for i in range(4):
        yy = -bl * 0.08 - i * bl * 0.11
        rr = 0.95 - i * 0.12
        body.append(M.sphere(rr, 20).scale([1.0, 0.9, 0.95]).translate([0, yy, t * 0.6]))
    head_y = bl * 0.12 + 1.55
    body.append(M.sphere(0.85, 20).translate([0, head_y, t * 0.6]))
    if antennae:
        for sgn in (-1, 1):
            pts = []
            for u in np.linspace(0, 1, 14):
                ang = math.radians(70 - 35 * u)
                r = 0.5 + 3.2 * u
                pts.append([sgn * r * math.cos(ang) * 0.9, head_y + r * math.sin(ang), t * 0.6 + 0.2 * u])
            last = np.array(pts[-1])
            for u in np.linspace(0.2, 1.0, 5):
                a = math.pi * 0.9 * u
                pts.append([last[0] + sgn * 0.7 * (1 - math.cos(a)), last[1] - 0.7 * math.sin(a) + 0.3, last[2]])
            body.append(capsule_chain(pts, 0.42, 10))
            body.append(M.sphere(0.6, 14).translate(pts[-1]))
    return union(body), bl, head_y


def a06_swallow(span):
    """swallowtail with short teardrop tails flaring outward (reads as tails, not legs)."""
    Lu = span / 2 * 1.02
    up = petal_outline(Lu, Lu * 0.66, a=0.75, b=0.25, base=-0.6, asym=0.1)
    lo = petal_outline(Lu * 0.68, Lu * 0.56, a=0.6, b=0.4, base=-0.6)
    tail = petal_outline(Lu * 0.5, 2.0, a=0.4, b=0.3, base=-0.3)
    a = math.radians(-52)
    tail = sa.translate(sa.rotate(tail, -72, origin=(0, 0)), Lu * 0.5 * math.cos(a), Lu * 0.5 * math.sin(a))
    up = sa.rotate(up, 24, origin=(0, 0))
    lo = sa.rotate(lo, -44, origin=(0, 0))
    right = up.union(lo).union(tail).buffer(0.5).buffer(-0.5)
    return right, sa.scale(right, -1, 1, origin=(0, 0)), dict(up_angle=24, lo_angle=-44, Lu=Lu)


def a06_cells(wing, side, info, pads, rays_up=(0.0,), rays_lo=(), rim=0.85, bar=0.85, soften=0.3):
    """open filigree cells: rim + vein bars from the root + solid stone pads; cells softened, tiny ones filled."""
    Lu = info['Lu']
    au, al = math.radians(info['up_angle']), math.radians(info['lo_angle'])
    lines = []
    for base, ds, ext in ((au, rays_up, 1.3), (al, rays_lo, 1.1)):
        for dd in ds:
            a = base + dd
            lines.append(sg.LineString([(side * 0.3 * math.cos(a), 0.3 * math.sin(a)),
                                        (side * Lu * ext * math.cos(a), Lu * ext * math.sin(a))]).buffer(bar / 2))
    inner = wing.buffer(-rim)
    cells = inner.difference(so.unary_union(lines + list(pads)))
    cells = cells.buffer(-soften).buffer(soften)
    keep = [c for c in getattr(cells, 'geoms', [cells]) if c.area > 0.9 and not c.buffer(-0.45).is_empty]
    return wing.difference(so.unary_union(keep)) if keep else wing


def a06_butterfly(span=15, style='classic', t=1.0, stones=(), body=(), rays_up=(0.0,), rays_lo=(), rim=0.85,
                  milgrain=False, kind='bezel'):
    """stones: (which 'up'|'lo', frac of Lu, d, color) per wing, mirrored, set in bezel cups on solid pads.
    body: (y, d, color) cups down the body. returns (metal, seats, info)."""
    if style == 'swallow2':
        right, left, info = a06_swallow(span)
    else:
        right, left, info = butterfly_wings2d(span, style, 1.0)
    Lu = info['Lu']
    au, al = math.radians(info['up_angle']), math.radians(info['lo_angle'])
    parts, seats = [], []
    for wing, side in ((right, 1), (left, -1)):
        pads = []
        for (which, frac, d, col) in stones:
            a = au if which == 'up' else al
            c = (side * Lu * frac * math.cos(a), Lu * frac * math.sin(a))
            pads.append(sg.Point(c).buffer(d / 2 + 0.6, 32))
            seats.append(dict(kind=kind, d=d, pos=(c[0], c[1], t + 0.05), color=col))
        shp = a06_cells(wing, side, info, pads, rays_up, rays_lo, rim)
        parts.append(plate(so.unary_union([shp] + pads), t, refine=None))
        if milgrain:
            parts.append(a06_milgrain(wing, t - 0.08, 0.43, 1.05, rim / 2))
    b, bl, head_y = a06_body(span, t)
    for (y, d, col) in body:
        seats.append(dict(kind=kind, d=d, pos=(0, y, t * 0.7 + 0.75), color=col))
    return union(parts + [b]), seats, dict(Lu=Lu, bl=bl, head_y=head_y)
