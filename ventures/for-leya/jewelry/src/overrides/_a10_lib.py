"""a10 helpers (no designs registered here): bypass wire, rose, small stone butterfly, tiara plate."""
from designs import *
import math
import numpy as np


def bypass_wire(name, size, wire_r=0.85, overlap_deg=28, y_sep=4.4):
    """open bypass band; returns (piece, R, end positions [(x,y) for end A (x<0), end B (x>0)])."""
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


def rose(scale=1.0, open_=1.0):
    """metal rose: three rings of cupped petals spiralling in to a closed bud."""
    s = scale
    layers = [dict(n=5, L=3.3 * s, W=3.1 * s, t=0.95, tilt=12 + 8 * (1 - open_), cup=0.35, cross=0.55, shape=ROUND,
                   groove=False),
              dict(n=5, L=2.6 * s, W=2.6 * s, t=0.95, tilt=38 + 10 * (1 - open_), rot=36, z=0.45, cup=0.35, cross=0.6,
                   shape=ROUND, groove=False, r0=0.15)]
    m, _ = flower3d(layers)
    # inner cupped wrap of 3 petals around the bud
    inner = petal3d(1.9 * s, 2.2 * s, 0.95, ROUND, 66, 0.3, 0.7, False)
    parts = [m] + [inner.translate([0.35 * s, 0, 0.9]).rotate([0, 0, 15 + 120 * i]) for i in range(3)]
    bud = M.sphere(1.05 * s, 24).scale([1, 1, 1.15]).translate([0, 0, 1.75 * s])
    # a spiral groove on the bud reads as the furled centre
    pts = [[0.95 * s * (1 - 0.65 * u) * math.cos(5.5 * u), 0.95 * s * (1 - 0.65 * u) * math.sin(5.5 * u),
            1.75 * s + 0.95 * s * (0.25 + 0.75 * u)] for u in np.linspace(0, 1, 30)]
    bud = bud - capsule_chain(pts, 0.17, 8)
    parts.append(bud)
    return union(parts)


def mini_stone_butterfly(upper=('pear', 5, 3), lower=('marquise', 4, 2), colors=('lavender', 'pink'),
                         body=((2.0, 1.4), (1.8, -0.8), (1.5, -2.7)), plate_t=0.9, body_color='white', gap=2.0):
    """small butterfly (wings of fancy stones) in its own frame, head toward +y. returns (metal, seats)."""
    seats, discs = [], []
    ush, ul, uw = upper; lsh, ll, lw = lower
    for side in (1, -1):
        for (sh, l_, w_, ang, dist, col) in ((ush, ul, uw, 28, ul * 0.5 + gap, colors[0]),
                                            (lsh, ll, lw, -42, ll * 0.5 + gap - 0.2, colors[1])):
            a = math.radians(ang)
            px, py = side * dist * math.cos(a), dist * math.sin(a)
            rot_s = math.degrees(math.atan2(py, px)) + (180 if sh in ('pear', 'heart') else 0)
            seats.append(dict(kind='prong', shape=sh, d=(l_, w_), pos=(px, py, plate_t + fz(min(l_, w_))),
                              rot=rot_s, color=col))
            discs.append(sa.translate(sa.rotate(sa.scale(fancy_outline(sh, l_, w_), 0.55, 0.55, origin=(0, 0)), rot_s,
                                                origin=(0, 0)), px, py).buffer(0.6))
            # thin connector from wing to body so the plate is one piece
            discs.append(sg.LineString([(0, py * 0.3), (px, py)]).buffer(0.55))
    if body:
        ys = [b[1] for b in body]
    else:
        ys = [1.2, -2.6]
    discs.append(sg.LineString([(0, max(ys) + 0.6), (0, min(ys) - 0.4)]).buffer(0.8 if not body else 1.0))
    metal = [plate(so.unary_union(discs).buffer(0.35).buffer(-0.35), plate_t, refine=None)]
    for d, yy in body:
        seats.append(dict(kind='prong4', d=d, pos=(0, yy, plate_t + fz(d) - 0.15), color=body_color, bead='dome_gran'))
    if not body:  # metal body: thorax + tapering abdomen beads
        metal.append(M.sphere(0.95, 20).scale([1, 1.35, 0.9]).translate([0, 0.5, plate_t + 0.2]))
        for i in range(4):
            rr = 0.85 - 0.13 * i
            metal.append(M.sphere(rr, 18).scale([1, 0.85, 0.9]).translate([0, -0.9 - 0.95 * i, plate_t + 0.15]))
        ys = [1.5, -3.5]
    head_y = max(ys) + (1.9 if body else 0.9)
    metal.append(M.sphere(0.8, 18).translate([0, head_y, plate_t + 0.25]))
    for sgn in (-1, 1):
        pts = [[sgn * (0.3 + 2.6 * u * math.cos(math.radians(68 - 28 * u))), head_y + 2.6 * u * math.sin(math.radians(68 - 28 * u)),
                plate_t + 0.35] for u in np.linspace(0, 1, 10)]
        metal.append(capsule_chain(pts, 0.42, 10))
        metal.append(M.sphere(0.62, 14).translate(pts[-1]))
    return union(metal), seats
