"""b15: stone-accented metal petals.

Big sculpted metal flowers whose petals each carry a line of tiny 1.5 mm stones (bezel set, tilted to
follow the petal surface), around a larger centre stone. Stones sit on the petal's top surface; the seat
frame is taken from the same analytic warp that shapes the petal, so each little bezel stands square to
its petal, not to the ring.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _b15_petal_map(L, W, t, tilt, cup, cross):
    """the petal3d warp (no twist), as a point map in the petal's own frame (x along petal)."""
    tr = math.radians(tilt)

    def f(P):
        P = np.asarray(P, float)
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        xc = np.clip(x, 0, None)
        u = np.clip(x / L, 0, 1)
        gx = 2 * cup * xc / L + cross * W * (y / (W / 2)) ** 2 * 0.7 / L * ((x > 0) & (x < L))
        gy = cross * W * 2 * y / (W / 2) ** 2 * (0.3 + 0.7 * u)
        nn = np.sqrt(1 + gx ** 2 + gy ** 2)
        h = cup * L * (xc / L) ** 2 + cross * W * (y / (W / 2)) ** 2 * (0.3 + 0.7 * u)
        x = x - z * gx / nn
        y = y - z * gy / nn
        z2 = h + z / nn
        X = x * math.cos(tr) - z2 * math.sin(tr)
        Z = x * math.sin(tr) + z2 * math.cos(tr)
        return np.stack([X, y, Z], 1)
    return f


def _b15_rz(deg):
    a = math.radians(deg)
    return np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1.0]])


class _B15Flower:
    """collects petals (metal) and tilted petal stones in the flower's flat local frame.

    A petal may carry a raised midrib (or edge rib) along a 2D polyline; stones are flush set into the
    rib top with small grains between them, all warped by the petal's own map so they follow its curve."""

    def __init__(self):
        self.metal, self.tilted = [], []

    def tier(self, n, L, W, t=0.95, tilt=10, cup=0.18, cross=0.3, shape=None, rot=0.0, z=0.0, r0=0.0,
             rib=None, rib_w=2.9, rib_h=0.85, stones=(), d=1.5, colors=('white',), grains=True):
        """rib: list of (x, y) points of the rib centreline on the flat petal; stones: (x, y) seat points."""
        outline = petal_outline(L, W, **(shape or {}))
        m = plate(outline, t, 0.0, refine=None)
        if rib == 'edge':  # a band following the petal rim through the stone points
            band = outline.buffer(-0.1).difference(outline.buffer(-0.1 - rib_w))
            rg = band.intersection(sg.LineString(stones).buffer(1.3, 24)).buffer(0.2).buffer(-0.2)
            m = union([m, plate(rg, rib_h + 0.3, t - 0.3, refine=None)])
        elif rib:
            line = sg.LineString(rib) if len(rib) > 1 else sg.Point(rib[0])
            rg = line.buffer(rib_w / 2, 24).intersection(outline.buffer(-0.05))
            m = union([m, plate(rg, rib_h + 0.3, t - 0.3, refine=None)])
        if grains and len(stones) > 1:
            gs = []
            for (a, b) in zip(stones[:-1], stones[1:]):
                gx, gy = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
                dx, dy = b[0] - a[0], b[1] - a[1]
                nl = math.hypot(dx, dy)
                for sgn in (-1, 1):  # two grains flanking the gap, on the rib top
                    gs.append(M.sphere(0.36, 12).scale([1, 1, 0.8]).translate(
                        [gx - sgn * dy / nl * 0.95, gy + sgn * dx / nl * 0.95, t + rib_h]))
            m = union([m] + gs)
        m = m.refine_to_length(0.4)
        fmap = _b15_petal_map(L, W, t, tilt, cup, cross)
        p = m.warp_batch(fmap)
        ztop = t + (rib_h if rib else 0.0)
        k = 0
        for i in range(n):
            a = rot + 360.0 * i / n
            R = _b15_rz(a)
            self.metal.append(p.translate([r0, 0, z]).rotate([0, 0, a]))
            for (sx, sy) in stones:
                e = 1e-3
                q = fmap(np.array([[sx, sy, ztop], [sx + e, sy, ztop], [sx, sy + e, ztop]]))
                tx, ty = q[1] - q[0], q[2] - q[0]
                nz = np.cross(tx, ty); nz /= np.linalg.norm(nz)
                pos = q[0] - nz * 0.12 + np.array([r0, 0, z])
                self.tilted.append(dict(pos=R @ pos, ex=R @ (tx / np.linalg.norm(tx)), ez=R @ nz, d=d,
                                        color=colors[k % len(colors)]))
                k += 1
        return self

    def add_seats(self, piece, f, ox=0.0, oy=0.0, kind='flush'):
        for s in self.tilted:
            pos = np.asarray(s['pos']) + [ox, oy, 0]
            q = f(np.stack([pos, pos + 1e-3 * s['ex'], pos + 1e-3 * s['ez']]))
            fr = mat_from_frame(q[0], q[1] - q[0], q[2] - q[0])
            piece.seats.append(Seat(kind, s['d'], fr, s['color'], None, None))


def _b15_edge_points(outline, inset, n, pitch):
    """n points spaced `pitch` along the outline inset by `inset`, centred on the petal tip (max x)."""
    ring = outline.buffer(-inset).exterior
    tip = max(ring.coords, key=lambda c: c[0])
    s0 = ring.project(sg.Point(tip))
    Ltot = ring.length
    out = []
    for i in range(n):
        s = (s0 + (i - (n - 1) / 2) * pitch) % Ltot
        pt = ring.interpolate(s)
        out.append((pt.x, pt.y))
    return out


# ------------------------------------------------------------------ 1. jewelled peony

@design('b15-jewelled-peony', 'Jewelled Peony', 'ring',
        'Ruffled double peony; every outer petal carries a line of two 1.5 mm stones up its centre, '
        'around a 5 mm six-prong centre.')
def build_b15_jewelled_peony(size=6.0):
    p = new_ring('b15-jewelled-peony', size, 'split', gap_top=5.0, t_top=1.8)
    F = _B15Flower()
    F.tier(6, 8.0, 6.0, tilt=10, cup=0.16, cross=0.25, shape=RUFFLE, rot=0,
           rib=[(2.8, 0.0), (6.55, 0.0)], stones=[(4.0, 0.0), (5.85, 0.0)], colors=('blush', 'white'))
    F.tier(6, 3.7, 3.2, tilt=32, cup=0.22, cross=0.45, shape=RUFFLE, rot=30, z=0.6)
    d = 5.0
    zc = 0.6 + 0.43 * d + 1.0  # girdle clear of the inner tier, so the seat does not slice it
    F.metal.append(M.cylinder(zc, 0.36 * d + 0.4, 0.36 * d + 0.4, 32))
    L = Layout()
    L.put(union(F.metal), [dict(kind='prong6', d=d, pos=(0, 0, zc), color='pink')])
    f = Wrap(p.Rtop - 0.35)
    L.apply(p, f)
    F.add_seats(p, f)
    return p


# ------------------------------------------------------------------ 2. camellia with jewelled rims

@design('b15-camellia-jewelled-rims', 'Camellia with Jewelled Rims', 'ring',
        'Broad five-petal camellia; each petal rim is traced by an arc of three 1.5 mm stones (white, lavender, white), '
        'around a cupped inner rosette and a 4 mm lavender six-prong centre.')
def build_b15_camellia_jewelled_rims(size=6.0):
    p = new_ring('b15-camellia-jewelled-rims', size, 'taper', w_top=3.4, t_top=1.8)
    F = _B15Flower()
    Lp, Wp = 7.2, 7.0
    BROAD = dict(a=0.5, b=0.22)  # blunt, broad camellia tip so the rim arc is gentle
    outline = petal_outline(Lp, Wp, **BROAD)
    pts = _b15_edge_points(outline, 1.5, 3, 2.0)
    F.tier(5, Lp, Wp, tilt=9, cup=0.15, cross=0.22, shape=BROAD, rot=0,
           rib='edge', stones=pts, colors=('white', 'lavender', 'white'))
    F.tier(5, 4.2, 3.8, tilt=38, cup=0.28, cross=0.55, shape=ROUND, rot=36, z=0.6)
    d = 4.0
    zc = 0.6 + 0.43 * d + 1.1
    F.metal.append(M.cylinder(zc, 0.36 * d + 0.4, 0.36 * d + 0.4, 32))
    L = Layout()
    L.put(union(F.metal), [dict(kind='prong6', d=d, pos=(0, 0, zc), color='lavender')])
    f = Wrap(p.Rtop - 0.35)
    L.apply(p, f)
    F.add_seats(p, f)
    return p
