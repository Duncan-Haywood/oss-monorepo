# --- a17 stone-flower helper (self-contained; duplicated in each a17 override) ---
# Fixes vs designs.stone_flower: (1) petals are spaced so girdles keep >= ~0.4 mm and no prong sits over a
# neighbour stone except deliberate shared prongs; (2) the centre round is held by the petals' tip prongs
# (shared prongs) instead of its own head crowding them; (3) custom prong placement per cut (jlib's heart
# head leaves the heart's point without a V-prong); (4) no-gem version: smooth domes kept in the same prong heads.
import math, types
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so
from designs import *
import jlib as _J

A17_PR = 0.5


def a17_pr(m):
    return max(0.5, 0.085 * m)


def a17_outline(name, L, W):
    p = fancy_outline(name, L, W, 64)
    return p


def a17_ray(poly, a, L):
    ray = sg.LineString([(0, 0), (3 * L * math.cos(a), 3 * L * math.sin(a))])
    q = ray.intersection(poly.exterior)
    if q.geom_type == 'MultiPoint':
        q = max(q.geoms, key=lambda g: g.distance(sg.Point(0, 0)))
    return np.array([q.x, q.y])


def a17_prong_xy(name, L, W, angs, pr=None):
    """prong axis positions (local stone frame, point at +X) for the given ray angles (deg)."""
    pr = a17_pr(min(L, W)) if pr is None else pr
    poly = a17_outline(name, L, W)
    out = []
    for a in angs:
        q = a17_ray(poly, math.radians(a), L)
        nrm = q / (np.linalg.norm(q) + 1e-9)
        out.append(q + nrm * (pr - 0.22))
    return out


DEFAULT_ANGS = {
    'pear': (0, 115, -115, 165, -165),        # V tip + 4 round-end prongs
    'marquise': (0, 180, 62, -62, 118, -118),  # both tips + 4 sides
    'oval': (35, -35, 145, -145),
    'heart': (0, 150, -150, 180),              # point + two lobes + cleft
}


def a17_head(name, L, W, angs, pr=None):
    poly = a17_outline(name, L, W)
    m = min(L, W)
    pr = a17_pr(m) if pr is None else pr
    base_z = -(0.43 * m + 0.6)
    top_z = 0.12 * m + 0.3
    parts = []
    for top in a17_prong_xy(name, L, W, angs, pr):
        bot = top * 0.42
        knee = M.sphere(pr, 14).translate([top[0], top[1], -0.25 * m])
        parts.append(M.batch_hull([M.sphere(pr, 14).translate([bot[0], bot[1], base_z]), knee]))
        parts.append(M.batch_hull([knee, M.sphere(pr, 14).translate([top[0], top[1], top_z])]))
    # solid gallery just below the pavilion cone (the seat hole opens it), so no knife edges on slim cuts
    gal = sa.scale(poly, 0.9, 0.9, origin=(0, 0))
    parts.append(plate(gal, 0.7, -0.27 * m - 0.8, refine=None))
    base = sa.scale(poly, 0.45, 0.45, origin=(0, 0)).buffer(pr)
    parts.append(plate(base, 2.4, base_z - 1.8, refine=None))
    return union(parts)


def a17_halves(name, poly):
    if name == 'heart':
        b = poly.bounds
        return [poly.intersection(sg.box(b[0] - 1, 0, b[2] + 1, b[3] + 1)),
                poly.intersection(sg.box(b[0] - 1, b[1] - 1, b[2] + 1, 0))]
    return [poly]


def a17_cutter(name, L, W):
    poly = a17_outline(name, L, W)
    m = min(L, W)
    parts = []
    for pc in a17_halves(name, poly):
        big = pc.buffer(0.03)
        parts.append(M.hull_points(np.concatenate([_J._poly_pts(big, -0.01 * m), _J._poly_pts(big, 0.7 * m),
                                                   _J._poly_pts(sa.scale(pc, 0.42, 0.42, origin=(0, 0)), -0.27 * m)])))
        hole = sa.scale(pc, 0.42, 0.42, origin=(0, 0))
        parts.append(M.hull_points(np.concatenate([_J._poly_pts(hole, -0.26 * m), _J._poly_pts(hole, -(m + 1.6))])))
    return union(parts)


def a17_stone(name, L, W):
    return _J.fancy_stone(name, L, W)


def a17_bead(name, L, W, angs, pr=None):
    """no-gem version: a smooth domed metal cabochon of the stone's outline, kept in the same prong head."""
    poly = a17_outline(name, L, W)
    m = min(L, W)
    parts = []
    for pc in a17_halves(name, poly):
        layers = [_J._poly_pts(sa.scale(pc, 0.6, 0.6, origin=(0, 0)), -(0.43 * m)), _J._poly_pts(pc, -0.02 * m)]
        for ph in np.linspace(0.15, 1.45, 9):
            layers.append(_J._poly_pts(sa.scale(pc, math.cos(ph), math.cos(ph), origin=(0, 0)), 0.3 * m * math.sin(ph)))
        parts.append(M.hull_points(np.concatenate(layers)))
    return union(parts + [a17_head(name, L, W, angs, pr)])


def a17_install(piece, extra):
    """extra: list aligned with piece.seats (None or dict(name, L, W, angs)). Replaces build for this piece."""
    def build(self, gems=True):
        metal = union(self.metal)
        cuts = list(self.cutters)
        stones, adds = [], []
        for s, ex in zip(self.seats, extra):
            T = s.frame
            if ex is None:
                if gems:
                    add, cut, stone = _J.seat_parts(s)
                    if add is not None:
                        adds.append(add)
                    cuts.append(cut)
                    stones.append((stone, s))
                else:
                    adds.append(_J.bead_parts(s))
                continue
            nm, L, W = ex['name'], ex['L'], ex['W']
            if gems:
                adds.append(a17_head(nm, L, W, ex['angs'], ex.get('pr')).transform(T))
                cuts.append(a17_cutter(nm, L, W).transform(T))
                stones.append((a17_stone(nm, L, W).transform(T), s))
            else:
                adds.append(a17_bead(nm, L, W, ex['angs'], ex.get('pr')).transform(T))
        metal = union([metal] + adds)
        if cuts:
            metal = metal - union(cuts)
        if self.finger_cut is not None:
            metal = metal - self.finger_cut
        metal, self.bridges = _J.bridge_components(metal)
        return metal, stones
    piece.build = types.MethodType(build, piece)
    return piece


def a17_flower(petal, n, pl, pw, r, colors, center_d=0.0, center_color='white', accents=None, plate_t=0.9,
               angs=None, phase=0.0, point_in=True, center_kind='shared', shared_side=False, pr=None):
    """returns (metal, seats, extra) in the flat local frame.
    accents: list of dict(d, r, phase_deg, color) rings of small round stones (prong4) between petals."""
    m = min(pl, pw)
    zg = plate_t + fz(m)
    seats, extra, discs = [], [], []
    angs = angs or DEFAULT_ANGS[petal]
    for i in range(n):
        a = phase + 360.0 * i / n
        x, y = r * math.cos(math.radians(a)), r * math.sin(math.radians(a))
        rot = a + 180 if (point_in and petal in ('pear', 'heart')) else a
        seats.append(dict(kind='prong', shape=petal, d=(pl, pw), pos=(x, y, zg), rot=rot, color=colors[i % len(colors)]))
        extra.append(dict(name=petal, L=pl, W=pw, angs=angs, pr=pr))
        discs.append(sa.translate(sa.rotate(sa.scale(a17_outline(petal, pl, pw), 0.5, 0.5, origin=(0, 0)), rot,
                                            origin=(0, 0)), x, y).buffer(0.6))
    metal = []
    if shared_side:  # one prong in each gap between neighbouring petals, gripping both girdles
        polys = [sa.translate(sa.rotate(a17_outline(petal, pl, pw), sd['rot'], origin=(0, 0)), sd['pos'][0], sd['pos'][1])
                 for sd in seats]
        pr = pr or a17_pr(m)
        for i in range(n):
            ab = math.radians(phase + 360.0 * (i + 0.5) / n)
            best, dmin = None, 9.0
            for rr in np.linspace(r * 1.3, r * 0.4, 200):  # outermost point on the bisector where the gap is <= ~0.6 mm
                pt = sg.Point(rr * math.cos(ab), rr * math.sin(ab))
                dd = min(pt.distance(polys[i]), pt.distance(polys[(i + 1) % n]))
                if dd <= 0.3:
                    best = rr
                    break
                if dd < dmin:
                    best, dmin = rr, dd
            cx, cy = best * math.cos(ab), best * math.sin(ab)
            metal.append(capsule_chain([[cx * 0.93, cy * 0.93, plate_t - 0.2], [cx, cy, zg - 0.25 * m],
                                        [cx, cy, zg + 0.12 * m + 0.3]], pr, 14))
            discs.append(sg.Point(cx, cy).buffer(pr + 0.4))
    if center_d:
        discs.append(sg.Point(0, 0).buffer(max(center_d * 0.5, r - pl * 0.25 - 0.2), 64))  # solid hub
        if center_kind == 'shared':
            seats.append(dict(kind='flush', d=center_d, pos=(0, 0, zg), color=center_color))
            ztop = zg - (0.03 * center_d + 0.6) / 1.29  # leaves a 0.5 mm ledge under the girdle, no knife edge
            metal.append(M.cylinder(ztop - (plate_t - 0.2), center_d * 0.5 - 0.1, center_d * 0.5 - 0.1, 40)
                         .translate([0, 0, plate_t - 0.2]))
        else:
            seats.append(dict(kind='prong4', d=center_d, pos=(0, 0, plate_t + fz(center_d) + 0.3), color=center_color))
        extra.append(None)
    for ac in (accents or []):
        k = ac.get('n', n)
        for i in range(k):
            a = ac['phase'] + 360.0 * i / k
            x, y = ac['r'] * math.cos(math.radians(a)), ac['r'] * math.sin(math.radians(a))
            d = ac['d']
            kd = ac.get('kind', 'prong4')
            zc = plate_t + (0.43 * d + 0.4 if kd == 'cup' else fz(d)) + ac.get('dz', 0.0)
            seats.append(dict(kind=kd, d=d, pos=(x, y, zc), rot=a + ac.get('rot', 0.0),
                              color=ac['color'] if isinstance(ac['color'], str) else ac['color'][i % len(ac['color'])]))
            extra.append(None)
            discs.append(sg.Point(x, y).buffer(0.33 * d + 0.7))
        if ac.get('halo'):  # hidden ring under the accents that ties them together
            discs.append(sg.Point(0, 0).buffer(ac['r'] + 0.45, 96).difference(sg.Point(0, 0).buffer(ac['r'] - 0.45, 96)))
    base = so.unary_union(discs).buffer(0.35).buffer(-0.35)
    metal.insert(0, plate(base, plate_t, refine=None))
    return union(metal), seats, extra


def a17_ring(slug, size, shank, sk, parts, wrap_off=0.35):
    """parts: list of (metal, seats, extra) in local frame."""
    p = new_ring(slug, size, shank, **(sk or {}))
    L = Layout()
    extra = [None] * len(p.seats)
    for metal, seats, ex in parts:
        L.put(metal, seats)
        extra += ex
    L.apply(p, Wrap(p.Rtop - wrap_off))
    return a17_install(p, extra)


def a17_stem(plate_t=0.9):
    """a little curving metal stem leaving the clover between the two lower hearts, ending in a bead."""
    pts = []
    for u in np.linspace(0, 1, 16):
        rr = 1.6 + 4.6 * u
        a = math.radians(270 + 18 * math.sin(math.pi * u * 1.3))
        pts.append([rr * math.cos(a), rr * math.sin(a), plate_t * 0.5 + 0.1])
    w = capsule_chain(pts, 0.5, 12)
    return union([w, M.sphere(0.75, 16).translate(pts[-1])])


@design('heart-petal-stone-clover', 'Heart Stone Clover', 'ring',
        'Four 6 mm pink heart stones as clover leaves, points meeting under one silver bead that is also their '
        'shared V-prong; a little curving silver stem. Beaded shank.')
def build_heart_petal_stone_clover(size=6.0):
    m, s, e = a17_flower('heart', 4, 6, 6, 3.6, ['pink'], 0, angs=(0, 150, -150, 180), phase=45)
    zg = 0.9 + fz(6)
    hub = union([M.sphere(1.0, 24).scale([1, 1, 0.8]).translate([0, 0, zg + 0.15]),
                 M.cylinder(zg, 0.9, 0.9, 24).translate([0, 0, 0.5])])
    return a17_ring('heart-petal-stone-clover', size, 'beaded', None, [(union([m, hub, a17_stem()]), s, e)])
