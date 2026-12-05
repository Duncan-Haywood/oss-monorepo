"""b13: toi et moi (two-stone) rings with a floral twist.

b13-petal-toi-et-moi   : bypass wire band; a pink pear and a white oval side by side, each cradled in a cup of
                         metal petals, leaves sweeping off the wire ends, tiny blush bezels between.
b13-lily-pad-heart-pear: tapered band; a lavender heart and an aqua pear set on the diagonal, each in a ruffled
                         petal cradle, leaf sprays on the shoulders and two pink 2 mm bezel buds between them.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _b13_bypass_wire(name, size, wire_r=0.85, overlap_deg=20, y_sep=3.0):
    """open bypass band (copied from the a10 helper so this file stands alone). returns (piece, R, ends)."""
    Ri = us_size_to_inner_d(size) / 2
    p = Piece(name, 'ring', size)
    p.Ri = Ri
    rc = Ri + wire_r
    th0, th1 = np.pi / 2 - math.radians(overlap_deg) - 2 * np.pi, np.pi / 2 + math.radians(overlap_deg)
    n, K = 400, 20
    V = []
    for t in np.linspace(th0, th1, n):
        u = (t - th0) / (th1 - th0)
        y = y_sep * (u - 0.5) * (0.35 + 0.65 * (abs(u - 0.5) * 2) ** 2)
        prof = superellipse(rc, y, wire_r, wire_r * 1.15, 2.2, K)
        V.append(np.stack([prof[:, 0] * np.cos(t), prof[:, 1], prof[:, 0] * np.sin(t)], 1))
    Vv = np.concatenate(V)
    F = tri_grid(n, K, closed_n=False)
    c0 = len(Vv); c1 = c0 + 1
    Vv = np.concatenate([Vv, V[0].mean(0, keepdims=True), V[-1].mean(0, keepdims=True)])
    caps = []
    for k in range(K):
        k2 = (k + 1) % K
        caps.append([c0, k2, k])
        caps.append([c1, (n - 1) * K + k, (n - 1) * K + k2])
    p.add(mesh_to_manifold(Vv, np.concatenate([F, np.array(caps)])))
    p.finger_cut = finger_cylinder(Ri)
    R = rc + wire_r - 0.4
    xe = math.radians(overlap_deg) * R * 0.92
    return p, R, [(-xe, y_sep / 2), (xe, -y_sep / 2)]


def _b13_nest(shape, d, rot, color, n=5, petal=ROUND, tilt=26, extra=1.3, W=None, kind='prong', z0=0.0):
    """a fancy stone held in a cradle of metal petals. returns (metal, seats) in local frame (stone centre at 0,0)."""
    Ls, Ws = d
    m = min(Ls, Ws)
    pl = Ws / 2 + extra                # petal length in the short direction
    W = W or pl * 0.95
    layers = [dict(n=n, L=pl, W=W, t=0.95, tilt=tilt, cup=0.25, cross=0.35, shape=petal, groove=W > 2.4,
                   rot=180.0 / n)]
    calyx, _ = flower3d(layers)
    calyx = calyx.scale([Ls / Ws * 0.85 + 0.15, 1.0, 1.0])   # stretch the cradle along the stone's long axis
    post = M.cylinder(1.4, 0.3 * m + 0.6, 0.25 * m + 0.6, 32).translate([0, 0, -0.2])
    metal = union([calyx, post]).rotate([0, 0, rot]).translate([0, 0, z0])
    seats = [dict(kind=kind, shape=shape, d=d, pos=(0, 0, z0 + fz(m) + 0.1), rot=rot, color=color)]
    return metal, seats


def _b13_bud(L, x, y, d, color, z=0.0):
    """tiny bezel-set accent on its own post."""
    zg = z + 0.43 * d + 0.95
    r = 0.36 * d + 0.6
    L.put(M.cylinder(zg - 0.25 - z + 0.3, r, r, 28).translate([0, 0, -0.3]), x=x, y=y, z=z)
    L.seat('bezel', d, x, y, zg, color)


# ------------------------------------------------------------------ 1. pear + oval on a bypass, petal cradles

@design('b13-petal-toi-et-moi', 'Petal Toi et Moi', 'ring',
        'Open bypass band: a pink pear and a white oval side by side, each cradled in metal petals, with leaves.')
def build_b13_petal_toi_et_moi(size=6.0):
    p, R, ends = _b13_bypass_wire('b13-petal-toi-et-moi', size, wire_r=0.85, overlap_deg=17, y_sep=2.6)
    L = Layout()
    (xa, ya), (xb, yb) = ends
    # pear (point toward the finger tip, tilted inward) on end A, oval on end B
    m1, s1 = _b13_nest('pear', (7, 5), 72, 'pink', n=5, petal=HEART, tilt=15, extra=2.3, W=3.4)
    L.put(m1, s1, x=-3.0, y=1.0)
    m2, s2 = _b13_nest('oval', (7, 5), 108, 'white', n=6, petal=ROUND, tilt=15, extra=2.3, W=3.2)
    L.put(m2, s2, x=3.0, y=-1.0)
    # leaves sweeping off each wire end, away from the stones
    L.put(leaf(5.2, 2.6, 0.0, 6), x=-4.0, y=-1.6, rot=-150)
    L.put(leaf(5.2, 2.6, 0.0, 6), x=4.0, y=1.6, rot=30)
    # two tiny blush buds in the notches between the stones
    _b13_bud(L, -0.4, 4.1, 1.8, 'blush', z=0.5)
    _b13_bud(L, 0.4, -4.1, 1.8, 'blush', z=0.5)
    L.apply(p, Wrap(R))
    return p


# ------------------------------------------------------------------ 2. heart + pear on the diagonal, ruffled cradles

@design('b13-lily-pad-heart-pear', 'Heart & Pear Petal Pair', 'ring',
        'A lavender heart and an aqua pear on the diagonal, each in a ruffled petal cradle, with leaf sprays.')
def build_b13_lily_pad_heart_pear(size=6.0):
    p = new_ring('b13-lily-pad-heart-pear', size, 'taper', w_top=3.6, t_top=1.8, w_bot=2.0)
    L = Layout()
    m1, s1 = _b13_nest('heart', (6, 6), -90, 'lavender', n=5, petal=RUFFLE, tilt=15, extra=2.0, W=3.6)
    L.put(m1, s1, x=-3.05, y=0.9)
    m2, s2 = _b13_nest('pear', (7, 5), 90, 'aqua', n=5, petal=RUFFLE, tilt=15, extra=2.2, W=3.4)
    L.put(m2, s2, x=3.05, y=-0.9)
    # leaf sprays trailing down each shoulder
    for sgn in (-1, 1):
        L.put(leaf(4.6, 2.4, 0.0, 6), x=sgn * 5.4, y=-sgn * 1.6, rot=90 - sgn * 90 - sgn * 15)
        L.put(leaf(3.6, 2.0, 0.0, 6), x=sgn * 5.2, y=sgn * 1.4, rot=90 - sgn * 90 + sgn * 25)
    _b13_bud(L, 0.3, 3.9, 2.0, 'pink', z=0.5)
    _b13_bud(L, -0.3, -3.9, 2.0, 'pink', z=0.5)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
