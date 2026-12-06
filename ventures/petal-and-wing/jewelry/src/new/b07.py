"""b07: bell flowers (lily-of-the-valley, bluebell).

Nodding bell-shaped blooms hung by short curved pedicels from an arching stem, with long leaves lying
along the band. Every bell is a solid cast bell whose mouth rim is a bezel: the stone (or, in the no-gem
variant, a domed bead) sits in the mouth like the bell's clapper. Bells lie on their side, mouth turned
outward and up, so everything stays low on the finger and fused to the stem and band (nothing dangles).
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _b07_profile(H, Rb, Rm, kind, n=40):
    """outer (r, z) samples of a bell, axis z, crown at z=0, mouth at z=H."""
    zs = np.linspace(0, H, n)
    rs = []
    for z in zs:
        u = z / H
        if kind == 'lily':  # globular body, short flare
            dome = math.sqrt(max(0.0, 1 - (1 - min(u, 0.42) / 0.42) ** 2))
            r = Rb * dome
            if u > 0.62:
                r = Rb + (Rm - Rb) * ((u - 0.62) / 0.38) ** 2.2
        else:  # bluebell: slim tube, strong trumpet flare
            dome = math.sqrt(max(0.0, 1 - (1 - min(u, 0.22) / 0.22) ** 2))
            r = Rb * dome * (1 + 0.12 * max(0.0, u - 0.22))
            if u > 0.55:
                r = Rb * (1 + 0.12 * 0.33) + (Rm - Rb * 1.04) * ((u - 0.55) / 0.45) ** 2.4
        rs.append(max(r, 0.0))
    rs[0] = 0.0
    return zs, np.array(rs)


def sg_box_above(z):
    return M.cube([40, 40, 10]).translate([-20, -20, z])


def _b07_bell(H=4.2, Rb=2.1, Rm=2.6, d=2.0, lobes=6, kind='lily'):
    """solid bell with a scalloped, flared rim; returns (manifold, z_girdle). The flared mouth is itself the
    bezel: the library 'flush' seat cuts the stone seat at z_girdle and the scalloped lip above it is burnished
    over the girdle (or, with no stone, holds a domed bead like a clapper)."""
    zs, rs = _b07_profile(H, Rb, Rm, kind)
    pts = [(0.0, 0.0)] + [(float(r), float(z)) for z, r in zip(zs[1:], rs[1:])] + [(0.0, float(H))]
    m = CS([np.array(pts)]).revolve(72)
    lip = 0.1 * d + 0.35 if d else 0.6
    zg = H - lip
    # open the mouth above the girdle, leaving a lip of true (normal) thickness that flares out like petals
    r_in = (d / 2 + 0.03) if d else 0.0
    lip_t = 0.7 if kind == 'lily' else 0.8
    half = [(float(r), float(z)) for z, r in zip(zs, rs)] + [(float(rs[-1]) + 0.6, H + 3.0)]
    full = sg.Polygon([(-r, z) for r, z in half[::-1]] + half)
    shell = full.difference(full.buffer(-lip_t, join_style=1)).intersection(sg.box(-20, -1, 20, H))
    cut = sg.box(0, zg + 0.12, 20, H + 2.0).difference(shell).intersection(sg.box(0, -1, 20, H + 3))
    cut = cut.union(sg.box(0, zg + 0.12, r_in, H + 2.0)) if r_in else cut
    geoms = list(cut.geoms) if hasattr(cut, 'geoms') else [cut]
    for g in geoms:
        if g.area < 0.05:
            continue
        g = sg.Polygon([(max(x, 0.0), y) for x, y in g.exterior.coords])
        g = sg.polygon.orient(g, 1.0)
        m = m - CS([np.array(g.exterior.coords[:-1])]).revolve(72)
    if not d:  # bud / stoneless bell: a little clapper bead in the mouth
        m = union([m, M.sphere(0.75, 20).translate([0, 0, zg + 0.25])])
    # rolled rim (no feather edge) carrying six recurved, rounded petal tips
    rr = float(rs[-1])
    rc = float(np.interp(H - 0.3, zs, rs)) - lip_t * 0.45
    tor = CS([superellipse(rc, H - 0.3, 0.46, 0.46, 2, 20)]).revolve(72)
    m = m - sg_box_above(H - 0.3)
    tips = []
    for i in range(lobes):
        b = 2 * math.pi * i / lobes
        tips.append(M.sphere(0.55, 16).scale([1.15, 0.95, 0.8]).rotate([0, 0, math.degrees(b)])
                    .translate([(rc + 0.25) * math.cos(b), (rc + 0.25) * math.sin(b), H - 0.3]))
    m = union([m, tor] + tips)
    # engraved seams down the bell between the petals
    seams = []
    for i in range(lobes):
        a = 2 * math.pi * (i + 0.5) / lobes
        pp = []
        for z in np.linspace(H * 0.3, H * 0.8, 6):
            r = float(np.interp(z, zs, rs))
            pp.append([(r + 0.1) * math.cos(a), (r + 0.1) * math.sin(a), z])
        seams.append(capsule_chain(pp, 0.16, 8))
    return m - union(seams), zg


def _b07_rot(yaw, elev):
    """rotation taking the bell axis (+z) to direction (yaw around z, elevation elev above the xy plane);
    the axis points along +x rotated by yaw when elev=0."""
    e, y = math.radians(elev), math.radians(yaw)
    ax = np.array([math.cos(e) * math.cos(y), math.cos(e) * math.sin(y), math.sin(e)])
    # build an orthonormal frame with z' = ax
    up = np.array([0.0, 0.0, 1.0])
    xx = up - ax * up.dot(ax)
    if np.linalg.norm(xx) < 1e-6:
        xx = np.array([1.0, 0, 0])
    xx /= np.linalg.norm(xx)
    yy = np.cross(ax, xx)
    return np.stack([xx, yy, ax], 1)  # columns: images of local x, y, z


def _b07_place(m, R, t):
    T = np.concatenate([R, np.asarray(t, float)[:, None]], 1)
    return m.transform(T)


class _B07Bells:
    """collects bells in the local flat frame and adds their tilted seats after wrapping."""

    def __init__(self):
        self.metal, self.seats = [], []

    def bell(self, attach, yaw, elev, H, Rb, Rm, d, color, kind='lily', lobes=6, sink=0.35):
        m, zg = _b07_bell(H, Rb, Rm, d, lobes, kind)
        R = _b07_rot(yaw, elev)
        mm = _b07_place(m, R, [0, 0, 0])
        zmin = mm.bounding_box()[2]
        off = np.array([attach[0], attach[1], -zmin - sink])
        mm = mm.translate(off.tolist())
        self.metal.append(mm)
        if d:
            pos = R @ np.array([0, 0, zg]) + off
            self.seats.append(dict(d=d, pos=pos, R=R, color=color))
        crown = R @ np.array([0, 0, 0.6]) + off
        return mm, crown

    def add_to(self, p, f):
        for s in self.seats:
            pos = s['pos']
            ex, ez = s['R'][:, 0], s['R'][:, 2]
            q = f(np.stack([pos, pos + 1e-3 * ex, pos + 1e-3 * ez]))
            fr = mat_from_frame(q[0], q[1] - q[0], q[2] - q[0])
            p.seats.append(Seat('flush', s['d'], fr, s['color'], None, None))


def _b07_stem(pts, r=0.5):
    return capsule_chain(pts, r, 12)


def _b07_curve(p0, p1, bulge, n=14, z=0.45):
    """quadratic arc from p0 to p1 bowed sideways by `bulge` (mm)."""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    mid = (p0 + p1) / 2
    dv = p1 - p0
    nrm = np.array([-dv[1], dv[0]]) / (np.linalg.norm(dv) + 1e-9)
    c = mid + nrm * bulge
    out = []
    for t in np.linspace(0, 1, n):
        q = (1 - t) ** 2 * p0 + 2 * t * (1 - t) * c + t ** 2 * p1
        out.append([q[0], q[1], z])
    return out


@design('b07-lily-of-the-valley', 'Lily of the Valley Spray', 'ring',
        'An arching stem across the top with five nodding lily-of-the-valley bells, the three open ones holding '
        'white stones, between two long leaves.')
def build_b07_lily_of_the_valley(size=6.0):
    p = new_ring('b07-lily-of-the-valley', size, 'slim', w_top=2.6, t_top=1.6)
    L = Layout()
    B = _B07Bells()
    # arching stem: from lower left, up over the top, curling down at the right
    stem = _b07_curve((-9.0, 1.4), (8.4, 0.0), 1.2, 18, 0.5)
    L.parts.append(_b07_stem(stem, 0.5))
    # bells hang from the stem toward -y, mouths turned outward and up; graduated, biggest near the base
    spec = [  # (x on stem, size scale, stone d)
        (-6.0, 1.00, 2.0),
        (-1.4, 0.94, 2.0),
        (3.0, 0.86, 1.8),
        (6.4, 0.62, None),
    ]
    for x, s, d in spec:
        k = int(np.argmin([abs(q[0] - x) for q in stem]))
        sx, sy = stem[k][0], stem[k][1]
        H, Rb, Rm = 3.9 * s, 1.95 * s, 2.45 * s
        attach = (sx + 0.2, sy - 1.1)
        mm, crown = B.bell(attach, -96 + x * 1.2, 32, H, Rb, Rm, d, 'white', 'lily')
        # curved pedicel from the stem to the bell crown
        ped = [[sx, sy, 0.5], [sx + 0.2, sy - 0.6, 0.9], [crown[0], crown[1], crown[2]]]
        L.parts.append(capsule_chain(ped, 0.45, 10))
    # a closed bud at the tip
    tip = stem[-1]
    L.parts.append(M.sphere(1.0, 20).scale([1.15, 1, 0.85]).translate([tip[0] + 0.5, tip[1] - 0.6, 0.7]))
    # two long lanceolate leaves along the +y side, sheathing the base of the stem
    L.put(leaf(10.5, 2.6, 0.0, 2), x=-10.2, y=2.0, rot=-3)
    L.put(leaf(8.0, 2.2, 0.0, 2), x=-1.2, y=2.6, rot=-10)
    L.parts.extend(B.metal)
    f = Wrap(p.Rtop - 0.35)
    L.apply(p, f)
    B.add_to(p, f)
    return p


@design('b07-bluebell-spray', 'Nodding Bluebell Spray', 'ring',
        'A bluebell stem sweeping diagonally over the finger, five slender trumpet bells nodding from one side '
        'with lavender and sapphire stones in their mouths, the tip arching over into buds, two strap leaves.')
def build_b07_bluebell_spray(size=6.0):
    p = new_ring('b07-bluebell-spray', size, 'taper', w_top=2.6, t_top=1.7)
    L = Layout()
    B = _B07Bells()
    stem = _b07_curve((-9.0, -1.2), (7.6, 2.4), -1.6, 20, 0.5)
    L.parts.append(_b07_stem(stem, 0.5))
    # one-sided raceme: biggest bells low on the stem, smaller toward the arching tip
    spec = [  # (x on stem, H, Rb, Rm, stone d, colour)
        (-6.9, 4.7, 1.45, 2.25, 1.8, 'lavender'),
        (-2.5, 4.5, 1.4, 2.2, 1.8, 'sapphire'),
        (1.7, 4.1, 1.3, 2.0, 1.5, 'lavender'),
        (5.4, 3.7, 1.25, 1.9, 1.5, 'sapphire'),
    ]
    for x, H, Rb, Rm, d, col in spec:
        k = int(np.argmin([abs(q[0] - x) for q in stem]))
        sx, sy = stem[k][0], stem[k][1]
        attach = (sx + 0.4, sy - 1.0)
        mm, crown = B.bell(attach, -78 + x * 1.0, 22, H, Rb, Rm, d, col, 'bluebell')
        ped = [[sx, sy, 0.5], [sx + 0.45, sy - 0.5, 1.0], [crown[0], crown[1], crown[2]]]
        L.parts.append(capsule_chain(ped, 0.45, 10))
    # arching tip: the stem curls over into two closed buds
    tip = stem[-1]
    curl = [[tip[0], tip[1], 0.5], [tip[0] + 1.2, tip[1] - 0.2, 0.6], [tip[0] + 1.8, tip[1] - 1.2, 0.6]]
    L.parts.append(capsule_chain(curl, 0.45, 10))
    L.parts.append(M.sphere(0.95, 20).scale([1.0, 1.4, 0.85]).translate([tip[0] + 1.9, tip[1] - 2.2, 0.75]))
    L.parts.append(M.sphere(0.8, 20).scale([1.4, 1.0, 0.85]).translate([tip[0] - 0.3, tip[1] - 1.1, 0.7]))
    # two long strap leaves from the base, crossing over the band on the far side of the stem
    L.put(leaf(11.0, 2.0, 0.0, 1), x=-9.6, y=0.2, rot=13)
    L.put(leaf(8.5, 1.8, 0.0, 1), x=-8.8, y=-0.4, rot=31)
    L.parts.extend(B.metal)
    f = Wrap(p.Rtop - 0.35)
    L.apply(p, f)
    B.add_to(p, f)
    return p
