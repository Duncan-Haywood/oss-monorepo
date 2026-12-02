"""jlib: parametric, cast-friendly jewelry geometry (units: millimetres).

Frame for finished pieces: finger / wrist axis = Y, top of the piece = +Z.
Ornaments are designed flat in a local XY plane facing +Z, then mapped onto
the band with a warp (wrap) so they follow the curve of the finger.

Casting rules baked in (sterling silver, lost-wax):
  * nothing thinner than ~0.7 mm (wires >= 0.8 mm dia, wing/petal plates >= 0.8 mm)
  * openwork bars >= 0.8 mm wide
  * prongs >= 0.8 mm dia, bezel walls >= 0.55 mm
  * every stone seat has a light/cleaning hole below it
"""
import math
import numpy as np
import manifold3d as m3
from manifold3d import Manifold as M, CrossSection as CS, OpType
import shapely.geometry as sg
import shapely.ops as so
import shapely.affinity as sa

SILVER_DENSITY = 10.36  # g/cm^3, sterling 925

# ---------------------------------------------------------------- utilities

def us_size_to_inner_d(size):
    return 11.63 + 0.8128 * size


def union(parts):
    parts = [p for p in parts if p is not None and not p.is_empty()]
    if not parts:
        return M()
    if len(parts) == 1:
        return parts[0]
    return M.batch_boolean(parts, OpType.Add)


def mesh_to_manifold(V, F):
    V = np.asarray(V, np.float64)
    F = np.asarray(F, np.int64)
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    vol = np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6.0
    if vol < 0:
        F = F[:, ::-1]
    mesh = m3.Mesh(vert_properties=np.ascontiguousarray(V, np.float32),
                   tri_verts=np.ascontiguousarray(F, np.uint32))
    out = M(mesh)
    if out.is_empty():
        raise RuntimeError(f"mesh not manifold: {out.status()}")
    return out


def tri_grid(n, K, closed_n=True):
    """faces for an n x K grid of vertices (K closed loop), optionally closed in n."""
    i = np.arange(n if closed_n else n - 1)
    k = np.arange(K)
    I, Kk = np.meshgrid(i, k, indexing='ij')
    I = I.ravel(); Kk = Kk.ravel()
    J = (I + 1) % n
    K2 = (Kk + 1) % K
    a = I * K + Kk; b = I * K + K2; c = J * K + K2; d = J * K + Kk
    return np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])


def superellipse(cx, cy, ax, ay, p=2.5, K=40):
    t = np.linspace(0, 2 * np.pi, K, endpoint=False)
    c, s = np.cos(t), np.sin(t)
    x = cx + ax * np.sign(c) * np.abs(c) ** (2 / p)
    y = cy + ay * np.sign(s) * np.abs(s) ** (2 / p)
    return np.stack([x, y], 1)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def to_cs(geom):
    """shapely (Multi)Polygon -> CrossSection."""
    geom = geom.buffer(0)
    polys = [geom] if geom.geom_type == 'Polygon' else list(geom.geoms)
    contours = []
    for p in polys:
        p = sg.polygon.orient(p, 1.0)
        contours.append(np.asarray(p.exterior.coords)[:-1])
        for h in p.interiors:
            contours.append(np.asarray(h.coords)[:-1])
    return CS(contours, m3.FillRule.EvenOdd)


def plate(geom, t, z0=0.0, refine=0.45):
    m = to_cs(geom).extrude(t).translate([0, 0, z0])
    return m.refine_to_length(refine) if refine else m


def capsule_chain(pts, r, segs=12, closed=False):
    pts = np.asarray(pts, float)
    rr = np.broadcast_to(np.asarray(r, float), (len(pts),))
    sph = [M.sphere(float(rr[i]), segs).translate(pts[i].tolist()) for i in range(len(pts))]
    n = len(pts)
    hulls = [M.batch_hull([sph[i], sph[i + 1]]) for i in range(n - 1)]
    if closed:
        hulls.append(M.batch_hull([sph[-1], sph[0]]))
    return union(hulls)


def mat_from_frame(origin, xaxis, zaxis):
    z = np.asarray(zaxis, float); z /= np.linalg.norm(z)
    x = np.asarray(xaxis, float); x = x - z * x.dot(z); x /= np.linalg.norm(x)
    y = np.cross(z, x)
    R = np.stack([x, y, z], 1)
    return np.concatenate([R, np.asarray(origin, float)[:, None]], 1)


def rot_y(deg):
    a = math.radians(deg)
    return np.array([[math.cos(a), 0, math.sin(a), 0], [0, 1, 0, 0], [-math.sin(a), 0, math.cos(a), 0]])


# ------------------------------------------------------------- band sweeps

def sweep_closed(profile_fn, n=360):
    """Sweep around Y axis. profile_fn(theta)->(K,2) array of (r, y). theta=pi/2 is top (+Z)."""
    th = np.linspace(0, 2 * np.pi, n, endpoint=False) + np.pi / 2
    V = []
    for t in th:
        p = np.asarray(profile_fn(t), float)
        V.append(np.stack([p[:, 0] * np.cos(t), p[:, 1], p[:, 0] * np.sin(t)], 1))
    K = len(V[0])
    return mesh_to_manifold(np.concatenate(V), tri_grid(n, K, True))


def top_weight(theta, power=2.0):
    """0 at bottom of ring, 1 at top."""
    return ((1 + np.sin(theta)) / 2) ** power


def band_profile(Ri, w, t, p=2.6, yc=0.0, K=40):
    """superellipse cross-section sitting on radius Ri (inner face at Ri at its centre)."""
    return superellipse(Ri + t / 2, yc, t / 2, w / 2, p, K)


def shank_tapered(Ri, w_bot=2.0, w_top=3.2, t_bot=1.5, t_top=1.9, power=2.0, p=2.6, n=360):
    def prof(th):
        s = top_weight(th, power)
        return band_profile(Ri, w_bot + (w_top - w_bot) * s, t_bot + (t_top - t_bot) * s, p)
    return sweep_closed(prof, n)


def shank_split(Ri, w=1.5, t=1.6, gap_top=4.0, power=3.0, n=360, t_top=None):
    t_top = t if t_top is None else t_top
    parts = []
    for sgn in (-1, 1):
        def prof(th, sgn=sgn):
            s = top_weight(th, power)
            return band_profile(Ri, w, t + (t_top - t) * s, 2.2, sgn * gap_top / 2 * s)
        parts.append(sweep_closed(prof, n))
    return union(parts)


def shank_wires(Ri, wire_r=0.55, n_wires=2, twists=10, helix_r=0.5, n=720, center_t=None, spread_top=0.0):
    """twisted rope of wires. spread_top widens the twist toward the top."""
    rc = Ri + (center_t if center_t is not None else helix_r + wire_r)
    parts = []
    for k in range(n_wires):
        ph = 2 * np.pi * k / n_wires
        def prof(th, ph=ph):
            s = top_weight(th, 2.0)
            hr = helix_r * (1 + spread_top * s)
            a = twists * th + ph
            return superellipse(rc + hr * np.cos(a) * 0.55, hr * np.sin(a), wire_r, wire_r, 2, 16)
        parts.append(sweep_closed(prof, n))
    return union(parts)


def shank_beaded(Ri, w=2.2, t=1.5, bead_r=0.42, n_beads=None, rows=(-1, 1)):
    """plain band with a row of granulation beads along each edge."""
    base = shank_tapered(Ri, w, w, t, t)
    rc = Ri + t * 0.55
    if n_beads is None:
        n_beads = int(2 * np.pi * rc / (bead_r * 2.1))
    beads = []
    for side in rows:
        for i in range(n_beads):
            a = 2 * np.pi * i / n_beads
            beads.append(M.sphere(bead_r, 10).translate([rc * np.cos(a), side * (w / 2), rc * np.sin(a)]))
    return union([base] + beads)


def shank_vine(Ri, wire_r=0.6, amp=0.9, waves=7, t_center=None, n=720, second=True):
    """one or two wavy wires that weave around each other like a vine."""
    rc = Ri + (t_center if t_center is not None else wire_r + 0.15)
    parts = []
    for ph in ([0, np.pi] if second else [0]):
        def prof(th, ph=ph):
            y = amp * np.sin(waves * th + ph)
            r = rc + 0.35 * wire_r * np.cos(waves * th + ph)
            return superellipse(r, y, wire_r, wire_r, 2, 16)
        parts.append(sweep_closed(prof, n))
    return union(parts)


def shank_scalloped(Ri, w=2.6, t=1.6, scallops=24, depth=0.35):
    def prof(th):
        s = 0.5 + 0.5 * np.cos(scallops * th)
        return band_profile(Ri, w - 2 * depth * s, t, 2.6)
    return sweep_closed(prof, 720)


def shank_ribbon(Ri, w=2.4, t=1.5, twist_turns=0.5, n=720):
    """flat ribbon that twists (half or full twist) around the finger."""
    def prof(th):
        a = twist_turns * (th - np.pi / 2)
        base = superellipse(0, 0, t / 2, w / 2, 3.0, 40)
        c, s = np.cos(a), np.sin(a)
        rot = base @ np.array([[c, s], [-s, c]])
        rot[:, 0] += Ri + 0.5 * max(t, w * abs(np.sin(a)))
        return rot
    return sweep_closed(prof, n)


# ------------------------------------------------------------- wrap warp

class Wrap:
    """Maps local flat (x along surface, y along finger, z up) onto a circle of radius R around Y.
    x=0 -> top. Optional angular offset (deg) rotates the placement around the band."""

    def __init__(self, R, angle_deg=0.0):
        self.R = R
        self.a0 = math.radians(angle_deg)

    def __call__(self, P):
        P = np.asarray(P, float)
        phi = P[:, 0] / self.R + self.a0
        rho = self.R + P[:, 2]
        return np.stack([rho * np.sin(phi), P[:, 1], rho * np.cos(phi)], 1)


def chain(*fs):
    def f(P):
        for g in fs:
            P = g(P)
        return P
    return f


def frame_at(f, p, eps=1e-3):
    p = np.asarray(p, float)
    pts = np.stack([p, p + [eps, 0, 0], p + [0, 0, eps]])
    q = f(pts)
    return mat_from_frame(q[0], q[1] - q[0], q[2] - q[0])


def warped(man, f, refine=0.5):
    if refine:
        man = man.refine_to_length(refine)
    return man.warp_batch(lambda P: f(np.asarray(P)))


# ------------------------------------------------------------- stones & seats

STONE_COLORS = {
    'white': '#f4f6ff', 'pink': '#ff8fc0', 'blush': '#ffc4d8', 'lavender': '#c8a6ff',
    'aqua': '#8fe3ff', 'peach': '#ffc39a', 'mint': '#a8f0c8', 'ruby': '#e0245e',
    'sapphire': '#4a6dff', 'champagne': '#f2d9a6', 'yellow': '#ffe066',
}


def brilliant(d, segs=16):
    g = 0.015 * d
    pts = [(0.0, -0.43 * d), (d / 2, -g), (d / 2, g), (0.29 * d, 0.16 * d), (0.0, 0.16 * d)]
    return CS([np.array(pts)]).revolve(segs)


def seat_cutter(d, top=None, hole_r=None, depth=None):
    top = 0.6 * d if top is None else top
    hole_r = 0.22 * d if hole_r is None else hole_r
    depth = 1.0 * d + 4.0 if depth is None else depth  # light hole runs right through: no paper-thin skins
    zc = -(0.5 * d - hole_r) / 1.163
    pts = [(0.0, -depth), (hole_r, -depth), (hole_r, zc), (0.5 * d + 0.03, -0.01 * d), (0.5 * d + 0.03, top), (0.0, top)]
    return CS([np.array(pts)]).revolve(48)


class Seat:
    """A stone position: kind in {'prong4','prong6','bezel','cup','flush'}; frame is a 3x4 matrix.
    Fancy cuts: shape_name in FANCY with d=(length, width)."""

    def __init__(self, kind, d, frame, color='white', bead=None, shape_name=None):
        self.kind, self.d, self.frame, self.color = kind, d, frame, color
        self.bead = bead  # metal shape used for the no-gem version
        self.shape_name = shape_name

    def size_label(self):
        if self.shape_name:
            return f"{self.d[0]:g}x{self.d[1]:g}"
        return f"{self.d:g}"


SMALL_STONE = 2.3  # below this a stone is bead (pave) set: drilled seat + 4 grains, no collar or prongs


def prong_radius(d):
    """Prong radius proportional to the stone, as a bench jeweller sizes them: diameter 0.16*d + 0.3 mm,
    kept between 0.75 mm (castable in sterling, short and supported) and 1.3 mm."""
    return min(0.65, max(0.375, 0.08 * d + 0.15))


def bezel_wall(d):
    return 0.5 if d < 4 else 0.6


def head_bead(d):
    """Bead (pave) setting for small stones: a slim post whose top holds the drilled seat,
    and 4 grains that the setter pushes over the girdle. Outer diameter about d + 0.6."""
    r_top = d / 2 + 0.35
    base_z = -(0.43 * d + 1.6)
    post = M.cylinder(-base_z, 0.3 * d + 0.3, r_top, 32).translate([0, 0, base_z])  # top flush with the girdle
    gr = max(0.28, 0.13 * d)
    grains = [M.sphere(gr, 12).translate([(d / 2 + 0.12) * math.cos(a), (d / 2 + 0.12) * math.sin(a), 0.1])
              for a in (math.pi / 4, 3 * math.pi / 4, 5 * math.pi / 4, 7 * math.pi / 4)]
    return union([post] + grains)


def head_prong(d, n=4, pr=None, height=None, base_z=None):
    pr = prong_radius(d) if pr is None else pr
    base_z = -(0.43 * d + 0.6) if base_z is None else base_z
    top_z = 0.1 * d + 0.15  # sphere centre; tip ~0.4 mm over the crown edge for the setter to fold
    rt = d / 2 + pr - 0.18
    rb = 0.32 * d
    parts = []
    for i in range(n):
        a = 2 * np.pi * (i + 0.5) / n
        ca, sa_ = np.cos(a), np.sin(a)
        knee = M.sphere(pr, 14).translate([rt * ca, rt * sa_, -0.25 * d])
        parts.append(M.batch_hull([M.sphere(pr, 14).translate([rb * ca, rb * sa_, base_z]), knee]))
        parts.append(M.batch_hull([knee, M.sphere(pr, 14).translate([rt * ca, rt * sa_, top_z])]))
    # gallery ring
    zg = -0.24 * d
    rg = d / 2 - 0.24 * d * 0.5
    gw = min(0.42, max(0.3, 0.06 * d + 0.15))
    gal = CS([superellipse(rg, 0, gw, gw, 2, 16)]).revolve(48).translate([0, 0, zg])
    parts.append(gal)
    parts.append(M.cylinder(2.4, rb + pr * 0.8, rb + pr * 0.8, 32).translate([0, 0, base_z - 1.8]))
    return union(parts)


def head_bezel(d, wall=None, base_z=None):
    wall = bezel_wall(d) if wall is None else wall
    base_z = -(0.43 * d + 0.35) if base_z is None else base_z
    top = 0.08 * d + 0.12  # lip reaches the crown edge, ready to burnish over; not above the stone
    r_top = d / 2 + 0.03 + wall
    zs = -0.2 * d  # straight full-thickness wall from below the girdle to the top; taper only underneath
    straight = M.cylinder(top - zs, r_top, r_top, 48).translate([0, 0, zs])
    taper = M.cylinder(zs - base_z + 0.01, 0.36 * d + wall, r_top, 48).translate([0, 0, base_z])
    return union([straight, taper])


def seat_parts(seat):
    """returns metal_add, cutter, stone (all transformed)."""
    if seat.shape_name:
        return fancy_parts(seat)
    d, k = seat.d, seat.kind
    if d < SMALL_STONE and k in ('cup', 'bezel', 'prong4', 'prong6'):
        k = 'bead'
    if k == 'bead':
        metal = head_bead(d)
    elif k.startswith('prong'):
        metal = head_prong(d, 6 if k == 'prong6' else 4)
    elif k == 'bezel':
        metal = head_bezel(d)
    elif k == 'cup':  # small accent bezel cup
        metal = head_bezel(d, base_z=-(0.43 * d + 0.25))
    elif k == 'flush':
        metal = None
    else:
        raise ValueError(k)
    cut = seat_cutter(d)
    stone = brilliant(d)
    T = seat.frame
    tf = lambda x: None if x is None else x.transform(T)
    return tf(metal), tf(cut), tf(stone)


def bead_parts(seat):
    """metal replacement when no stone: a domed cabochon / granulated bead."""
    if seat.shape_name:
        return fancy_bead(seat)
    d = seat.d
    T = seat.frame
    if seat.bead == 'dome_gran' or (seat.bead is None and d >= 3):
        dome = M.sphere(d / 2, 48).scale([1, 1, 0.62]).translate([0, 0, -0.05 * d])
        base = M.cylinder(0.43 * d + 1.6, 0.3 * d, d / 2, 48).translate([0, 0, -(0.43 * d + 1.6)])
        n = max(8, int(np.pi * (d / 2 + 0.25) / 0.42))
        gran = [M.sphere(0.36, 10).translate([(d / 2 + 0.2) * np.cos(2 * np.pi * i / n), (d / 2 + 0.2) * np.sin(2 * np.pi * i / n), 0.05])
                for i in range(n)]
        return union([dome, base] + gran).transform(T)
    if seat.bead == 'cluster':
        r = d * 0.26
        pts = [(0, 0)] + [((d / 2 - r) * np.cos(2 * np.pi * i / 6), (d / 2 - r) * np.sin(2 * np.pi * i / 6)) for i in range(6)]
        parts = [M.sphere(r, 12).translate([x, y, 0.1]) for x, y in pts]
        parts.append(M.cylinder(0.43 * d, 0.3 * d, d / 2, 32).translate([0, 0, -0.43 * d]))
        return union(parts).transform(T)
    # small bead
    b = M.sphere(d * 0.45, 16).scale([1, 1, 0.8]).translate([0, 0, 0.05 * d])
    base = M.cylinder(0.43 * d + 1.6, 0.3 * d, d * 0.42, 24).translate([0, 0, -(0.43 * d + 1.6)])
    return union([b, base]).transform(T)


# ------------------------------------------------------------- 2D shapes

def petal_outline(L, W, a=0.55, b=0.35, ruffle=0.0, ruffle_n=5, notch=0.0, serrate=0.0, serrate_n=7,
                  base=-0.4, n=90, asym=0.0):
    u = np.linspace(0, 1, n)
    w = u ** a * (1 - u) ** b
    w = w / w.max() * (W / 2)
    if ruffle:
        w = w * (1 + ruffle * np.sin(np.pi * ruffle_n * u) ** 2 * smoothstep(0.35, 0.8, u))
    if serrate:
        saw = np.abs(((u * serrate_n) % 1.0) - 0.5) * 2
        w = w * (1 + serrate * saw * smoothstep(0.15, 0.4, u) * (1 - smoothstep(0.85, 1.0, u)))
    x = base + u * (L - base)
    right = np.stack([x, w * (1 + asym)], 1)
    left = np.stack([x[::-1], -w[::-1] * (1 - asym)], 1)
    poly = sg.Polygon(np.concatenate([right, left[1:-1]])).buffer(0)
    if notch:
        poly = poly.difference(sg.Point(L + notch * 0.35, 0).buffer(notch, 24))
        poly = poly.buffer(0.15).buffer(-0.15)
    return poly


def heart(size):
    t = np.linspace(0, 2 * np.pi, 120, endpoint=False)
    x = 16 * np.sin(t) ** 3
    y = 13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)
    p = sg.Polygon(np.stack([x, y], 1) * size / 32.0)
    return p.buffer(0)


def openwork(shape, rim=0.85, vein_lines=(), vein_w=0.8, holes=None, inner_rim=None):
    """frame + veins + optional inner rim; leaves open cells."""
    inner = shape.buffer(-rim, join_style=1)
    keep = shape.difference(inner)
    for ln in vein_lines:
        keep = keep.union(sg.LineString(ln).buffer(vein_w / 2, cap_style=1).intersection(shape))
    if inner_rim:
        a, b = inner_rim
        keep = keep.union(shape.buffer(-a).difference(shape.buffer(-b)))
    if holes is not None:
        keep = keep.union(inner.difference(holes))
    return keep.buffer(0.05).buffer(-0.05)


def hex_holes(region, r=0.6, pitch=2.1):
    minx, miny, maxx, maxy = region.bounds
    hs = []
    y = miny
    row = 0
    while y <= maxy:
        x = minx + (pitch / 2 if row % 2 else 0)
        while x <= maxx:
            c = sg.Point(x, y).buffer(r, 12)
            if region.buffer(-0.45).contains(c):
                hs.append(c)
            x += pitch
        y += pitch * 0.866
        row += 1
    return so.unary_union(hs) if hs else sg.Polygon()


# ------------------------------------------------------------- 3D motifs (local flat frame)

def petal3d(L, W, t=0.95, shape=None, tilt=20, cup=0.25, cross=0.25, groove=True, twist=0.0):
    """single petal along +X from origin, tip lifted by tilt (deg) + cup curvature."""
    shape = shape or {}
    outline = petal_outline(L, W, **shape)
    m = plate(outline, t, 0.0, refine=None)
    if groove and W > 2.2:
        g = capsule_chain([[0.18 * L, 0, t + 0.05], [0.72 * L, 0, t + 0.05]], 0.24, 10)
        m = m - g
        if W > 3.4:
            for sgn in (-1, 1):
                g2 = capsule_chain([[0.3 * L, 0, t + 0.05], [0.68 * L, sgn * W * 0.22, t + 0.05]], 0.2, 10)
                m = m - g2
    m = m.refine_to_length(0.4)
    tr = math.radians(tilt)

    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        xc = np.clip(x, 0, None)
        u = np.clip(x / L, 0, 1)
        gx = 2 * cup * xc / L + cross * W * (y / (W / 2)) ** 2 * 0.7 / L * ((x > 0) & (x < L))
        gy = cross * W * 2 * y / (W / 2) ** 2 * (0.3 + 0.7 * u)
        nn = np.sqrt(1 + gx ** 2 + gy ** 2)  # offset along the surface normal: true thickness, square edges
        h = cup * L * (xc / L) ** 2 + cross * W * (y / (W / 2)) ** 2 * (0.3 + 0.7 * u)
        x = x - z * gx / nn
        y = y - z * gy / nn
        z2 = h + z / nn
        if twist:
            ang = twist * np.clip(x / L, 0, 1)
            y, z2 = y * np.cos(ang) - (z2 - t / 2) * np.sin(ang), y * np.sin(ang) + (z2 - t / 2) * np.cos(ang) + t / 2
        X = x * np.cos(tr) - z2 * np.sin(tr)
        Z = x * np.sin(tr) + z2 * np.cos(tr)
        return np.stack([X, y, Z], 1)
    return m.warp_batch(f)


def flower3d(layers, center=None):
    """layers: list of dicts(n, L, W, t, tilt, cup, cross, rot, z, shape, r0).
    center: dict(d, kind) -> returns (metal, seats) in local frame (z up, base at z=0)."""
    parts = []
    for ly in layers:
        n = ly['n']
        p = petal3d(ly['L'], ly['W'], ly.get("t", 0.95), ly.get('shape'), ly.get('tilt', 15),
                    ly.get('cup', 0.2), ly.get('cross', 0.2), ly.get('groove', True), ly.get('twist', 0.0))
        p = p.translate([ly.get('r0', 0.0), 0, ly.get('z', 0.0)])
        for i in range(n):
            parts.append(p.rotate([0, 0, ly.get('rot', 0) + 360.0 * i / n]))
    seats = []
    if center:
        d = center['d']
        z = center.get('z', max(ly.get('z', 0) for ly in layers) + 0.6 + 0.43 * d)
        parts.append(M.cylinder(z, center.get('stem', 0.36 * d + 0.4), center.get('stem', 0.36 * d + 0.4), 32))
        seats.append(dict(kind=center.get('kind', 'prong6'), d=d, pos=(0, 0, z), color=center.get('color', 'white'),
                          bead=center.get('bead')))
    elif layers:
        parts.append(M.cylinder(1.2, 1.2, 1.0, 32))
    return union(parts), seats


def stamens(n=7, r=1.3, h=1.0, bead=0.42):
    parts = []
    for i in range(n):
        a = 2 * np.pi * i / n
        p1 = [0, 0, 0.3]
        p2 = [r * np.cos(a), r * np.sin(a), h]
        parts.append(capsule_chain([p1, p2], 0.3, 10))
        parts.append(M.sphere(bead, 12).translate(p2))
    parts.append(M.sphere(0.55, 14).translate([0, 0, h * 0.8]))
    return union(parts)


def leaf3d(L, W, t=0.95, serrate=0.0, tilt=8, curl=0.25, veins=True):
    shape = dict(a=0.6, b=0.6, serrate=serrate, serrate_n=6, base=-0.5)  # softer tip: no knife point
    outline = petal_outline(L, W, **shape)
    m = plate(outline, t, refine=None)
    if veins and L >= 3.5:  # grooves on tiny leaves leave too little metal
        m = m - capsule_chain([[0.05 * L, 0, t + 0.06], [0.75 * L, 0, t + 0.06]], 0.2, 10)
        if W > 2.6:
            for f in (0.3, 0.52):
                for sgn in (-1, 1):
                    m = m - capsule_chain([[f * L, 0, t + 0.06], [(f + 0.18) * L, sgn * W * 0.3, t + 0.06]], 0.17, 8)
    m = m.refine_to_length(0.4)
    tr = math.radians(tilt)

    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        gy = curl * W * 2 * y / (W / 2) ** 2
        gx = 0.3 * np.clip(x, 0, None) / L
        nn = np.sqrt(1 + gx ** 2 + gy ** 2)
        h = curl * W * (y / (W / 2)) ** 2 + 0.15 * L * (np.clip(x, 0, None) / L) ** 2
        x = x - z * gx / nn
        y = y - z * gy / nn
        z2 = h + z / nn
        return np.stack([x * np.cos(tr) - z2 * np.sin(tr), y, x * np.sin(tr) + z2 * np.cos(tr)], 1)
    return m.warp_batch(f)


# ---- butterflies

def butterfly_wings2d(span=16.0, style='classic', aspect=1.0):
    """2D wings, body along Y (head toward +Y). span = tip-to-tip width."""
    Lu = span / 2 * 1.02
    if style == 'classic':
        up = petal_outline(Lu, Lu * 0.78 * aspect, a=0.7, b=0.28, base=-0.6)
        lo = petal_outline(Lu * 0.72, Lu * 0.62 * aspect, a=0.6, b=0.35, base=-0.6)
        au, al = 28, -42
    elif style == 'swallowtail':
        up = petal_outline(Lu, Lu * 0.62 * aspect, a=0.8, b=0.22, base=-0.6, asym=0.12)
        lo = petal_outline(Lu * 0.7, Lu * 0.52 * aspect, a=0.6, b=0.4, base=-0.6)
        tail = petal_outline(Lu * 0.62, 1.7, a=0.5, b=0.25, base=-0.2)
        tail = sa.translate(sa.rotate(tail, -78, origin=(0, 0)), Lu * 0.26, -Lu * 0.25)
        lo = lo.union(sa.rotate(tail, 42, origin=(0, 0)))
        au, al = 22, -46
    elif style == 'round':
        up = petal_outline(Lu * 0.95, Lu * 0.95 * aspect, a=0.5, b=0.3, base=-0.6)
        lo = petal_outline(Lu * 0.75, Lu * 0.75 * aspect, a=0.5, b=0.3, base=-0.6)
        au, al = 32, -38
    elif style == 'scalloped':
        up = petal_outline(Lu, Lu * 0.8 * aspect, a=0.7, b=0.28, base=-0.6, ruffle=0.09, ruffle_n=6)
        lo = petal_outline(Lu * 0.72, Lu * 0.65 * aspect, a=0.6, b=0.33, base=-0.6, ruffle=0.12, ruffle_n=4)
        au, al = 28, -42
    elif style == 'heart':
        up = sa.rotate(heart(Lu * 1.05), -90, origin=(0, 0))
        up = sa.translate(up, Lu * 0.5, 0)
        lo = sa.translate(sa.rotate(heart(Lu * 0.72), -90, origin=(0, 0)), Lu * 0.33, 0)
        au, al = 30, -40
    else:
        raise ValueError(style)
    up = sa.rotate(up, au, origin=(0, 0))
    lo = sa.rotate(lo, al, origin=(0, 0))
    right = up.union(lo).buffer(0.2).buffer(-0.2)
    # x>0 is right wing; rotate so head points +Y: wings already extend along +X; body is the Y axis
    right = sa.rotate(right, 0, origin=(0, 0))
    left = sa.scale(right, -1, 1, origin=(0, 0))
    return right, left, dict(up_angle=au, lo_angle=al, Lu=Lu)


def wing_pattern(wing, info, pattern, side=1):
    """apply a decoration pattern to one wing polygon. returns (plate2d, groove_lines, spot_points)."""
    Lu = info['Lu']
    au, al = math.radians(info['up_angle']), math.radians(info['lo_angle'])
    spots = []
    grooves = []
    def ray(a, r0, r1):
        return [(side * r0 * math.cos(a), r0 * math.sin(a)), (side * r1 * math.cos(a), r1 * math.sin(a))]
    vein_rays = [ray(au + d, 0.5, Lu * 1.3) for d in (-0.32, 0.0, 0.32)] + [ray(al + d, 0.5, Lu) for d in (-0.25, 0.25)]
    if pattern == 'veins':
        shape = openwork(wing, 0.9, vein_rays, 0.85)
    elif pattern == 'filigree':
        shape = openwork(wing, 0.85, vein_rays, 0.8, inner_rim=(1.9, 2.75))
    elif pattern == 'lace':
        inner = wing.buffer(-0.9)
        shape = openwork(wing, 0.9, holes=hex_holes(inner, 0.55, 2.05))
    elif pattern == 'engraved':
        shape = wing
        grooves = vein_rays + [list(wing.buffer(-1.0).exterior.coords)]
    elif pattern == 'spots':
        shape = wing
        grooves = [list(wing.buffer(-0.9).exterior.coords)]
        c1 = (side * Lu * 0.62 * math.cos(au), Lu * 0.62 * math.sin(au))
        c2 = (side * Lu * 0.45 * math.cos(al), Lu * 0.45 * math.sin(al))
        spots = [c1, c2]
    elif pattern == 'stained':  # openwork cells with a gem in the upper cell
        shape = openwork(wing, 0.9, vein_rays[1:2] + vein_rays[3:4], 0.85, inner_rim=(2.2, 3.05))
        c1 = (side * Lu * 0.55 * math.cos(au), Lu * 0.55 * math.sin(au))
        shape = shape.union(sg.Point(c1).buffer(1.35, 24))
        spots = [c1]
    elif pattern == 'solid':
        shape = wing
    else:
        raise ValueError(pattern)
    return shape, grooves, spots


def butterfly3d(span=16, style='classic', pattern='veins', t=1.0, body_stones=0, stone_d=1.8,
                spot_d=1.8, antennae=True, aspect=1.0, body_len=None):
    """flat butterfly in local frame (z up, base z=0). returns (metal, seats(local), info)."""
    right, left, info = butterfly_wings2d(span, style, aspect)
    parts = []
    seats = []
    groove_parts = []
    for wing, side in ((right, 1), (left, -1)):
        shp, grooves, spots = wing_pattern(wing, info, pattern, side)
        parts.append(plate(shp, t, refine=None))
        for g in grooves:
            pts = np.array([[x, y, t + 0.05] for x, y in g])
            if len(pts) > 40:
                pts = pts[:: max(1, len(pts) // 40)]
            groove_parts.append(capsule_chain(pts, 0.2, 8, closed=len(g) > 3))
        for (x, y) in spots:
            seats.append(dict(kind='cup', d=spot_d, pos=(x, y, t), color='pink'))
    wings = union(parts)
    if groove_parts:
        wings = wings - union(groove_parts)
    # body: thorax + segmented abdomen + head, along Y. Head toward +Y.
    bl = body_len or span * 0.62
    body = []
    body.append(M.sphere(1.0, 24).scale([1.05, 1.5, 1.0]).translate([0, bl * 0.12, t * 0.7]))  # thorax
    nseg = 4
    for i in range(nseg):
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
                r = 0.5 + 3.4 * u
                x = sgn * r * math.cos(ang) * 0.9
                y = head_y + r * math.sin(ang)
                pts.append([x, y, t * 0.6 + 0.2 * u])
            # curl at the end
            last = np.array(pts[-1])
            for u in np.linspace(0.2, 1.0, 5):
                a = math.pi * 0.9 * u
                pts.append([last[0] + sgn * 0.7 * (1 - math.cos(a)), last[1] - 0.7 * math.sin(a) + 0.3, last[2]])
            body.append(capsule_chain(pts, 0.42, 10))
            body.append(M.sphere(0.6, 14).translate(pts[-1]))
    metal = union([wings] + body)
    if body_stones:
        ys = [bl * 0.12] if body_stones == 1 else list(np.linspace(bl * 0.12, -bl * 0.3, body_stones))
        for y in ys:
            seats.append(dict(kind='cup', d=stone_d, pos=(0, y, t * 0.7 + 0.75), color='pink'))
    return metal, seats, dict(span=span, head_y=head_y, body_len=bl)


# ------------------------------------------------------------- assembly

class Piece:
    def __init__(self, name, kind='ring', size=6.0, notes=''):
        self.name, self.kind, self.size, self.notes = name, kind, size, notes
        self.metal = []
        self.cutters = []  # always cut (both variants)
        self.seats = []
        self.finger_cut = None

    def add(self, m):
        self.metal.append(m)

    def add_ornament(self, metal, seats, f, refine=0.5):
        """metal in local frame, seats as dicts with local pos; f = warp to world."""
        self.metal.append(warped(metal, f, refine))
        for s in seats:
            fr = frame_at(f, s['pos'])
            if s.get('rot'):
                a = math.radians(s['rot'])
                Rz = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
                fr = np.concatenate([fr[:, :3] @ Rz, fr[:, 3:]], 1)
            self.seats.append(Seat(s['kind'], s['d'], fr, s.get('color', 'white'), s.get('bead'), s.get('shape')))

    def build(self, gems=True):
        metal = union(self.metal)
        cuts = list(self.cutters)
        stones = []
        adds = []
        for s in self.seats:
            if gems:
                add, cut, stone = seat_parts(s)
                if add is not None:
                    adds.append(add)
                cuts.append(cut)
                stones.append((stone, s))
            else:
                adds.append(bead_parts(s))
        metal = union([metal] + adds)
        if cuts:
            metal = metal - union(cuts)
        if self.finger_cut is not None:
            metal = metal - self.finger_cut
        metal, self.bridges = bridge_components(metal)
        return metal, stones


def finger_cylinder(Ri, length=40):
    return M.cylinder(length, Ri, Ri, 256, center=True).rotate([90, 0, 0])


# ------------------------------------------------------------- fancy cuts
# girdle outlines centred on the origin, long axis along +X (pear point / heart point toward +X)

def fancy_outline(name, L, W, n=64):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    if name == 'oval':
        p = sg.Polygon(np.stack([L / 2 * np.cos(t), W / 2 * np.sin(t)], 1))
    elif name == 'marquise':
        # intersection of two circles
        r = (L ** 2 / 4 + W ** 2 / 4) / W
        p = sg.Point(0, W / 2 - r).buffer(r, 96).intersection(sg.Point(0, -(W / 2 - r)).buffer(r, 96))
    elif name == 'pear':
        r = W / 2
        cx = -L / 2 + r
        # round end at -X, point at +X: hull of circle and a narrow tip arc
        tip = sg.Point(L / 2 - 0.08 * W, 0).buffer(0.08 * W, 8)
        body = sg.Point(cx, 0).buffer(r, 64)
        p = body.union(tip).convex_hull
        # bow the straight sides slightly outward
        p = p.union(sg.Point(cx + 0.35 * L, 0).buffer(W * 0.38, 48).intersection(p.buffer(0.04 * W))).convex_hull
    elif name in ('octagon', 'emerald'):
        c = 0.18 * min(L, W)
        p = sg.Polygon([(-L / 2 + c, -W / 2), (L / 2 - c, -W / 2), (L / 2, -W / 2 + c), (L / 2, W / 2 - c),
                        (L / 2 - c, W / 2), (-L / 2 + c, W / 2), (-L / 2, W / 2 - c), (-L / 2, -W / 2 + c)])
    elif name in ('baguette', 'radiant'):
        c = 0.06 * min(L, W) if name == 'baguette' else 0.14 * min(L, W)
        p = sg.Polygon([(-L / 2 + c, -W / 2), (L / 2 - c, -W / 2), (L / 2, -W / 2 + c), (L / 2, W / 2 - c),
                        (L / 2 - c, W / 2), (-L / 2 + c, W / 2), (-L / 2, W / 2 - c), (-L / 2, -W / 2 + c)])
    elif name == 'tapered_baguette':  # narrow end toward +X
        p = sg.Polygon([(-L / 2, -W / 2), (L / 2, -0.32 * W), (L / 2, 0.32 * W), (-L / 2, W / 2)])
    elif name == 'cushion':
        p = sg.Polygon(superellipse(0, 0, L / 2, W / 2, 3.2, 64))
    elif name == 'heart':
        h = heart(max(L, W))
        p = sa.rotate(h, 90, origin=(0, 0))  # point toward +X
        b = p.bounds
        p = sa.scale(p, L / (b[2] - b[0]), W / (b[3] - b[1]))
        b = p.bounds
        p = sa.translate(p, -(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2)
    else:
        raise ValueError(name)
    return p.buffer(0)


def _poly_pts(p, z):
    xy = np.asarray(p.exterior.coords)[:-1]
    return np.concatenate([xy, np.full((len(xy), 1), z)], 1)


def _halves(name, poly):
    """convex pieces for hulls (heart is concave)."""
    if name == 'heart':
        b = poly.bounds
        return [poly.intersection(sg.box(b[0] - 1, 0, b[2] + 1, b[3] + 1)),
                poly.intersection(sg.box(b[0] - 1, b[1] - 1, b[2] + 1, 0))]
    return [poly]


def fancy_stone(name, L, W):
    poly = fancy_outline(name, L, W, 48)
    m = min(L, W)
    parts = []
    for piece in _halves(name, poly):
        pts = [_poly_pts(piece, -0.01 * m), _poly_pts(piece, 0.01 * m),
               _poly_pts(sa.scale(piece, 0.6, 0.6, origin=(0, 0)), 0.15 * m),
               _poly_pts(sa.scale(piece, 0.08, 0.08, origin=(0, 0)), -0.43 * m)]
        parts.append(M.hull_points(np.concatenate(pts)))
    return union(parts)


def fancy_cutter(name, L, W):
    poly = fancy_outline(name, L, W, 64)
    m = min(L, W)
    parts = []
    for piece in _halves(name, poly):  # girdle seat follows the true outline (heart: two convex halves)
        big = piece.buffer(0.03)
        parts.append(M.hull_points(np.concatenate([_poly_pts(big, -0.01 * m), _poly_pts(big, 0.7 * m)])))
    # below the girdle use the convex outline: no fins left in a heart's cleft
    cv = poly.convex_hull
    small = sa.scale(cv, 0.42, 0.42, origin=(0, 0))
    parts.append(M.hull_points(np.concatenate([_poly_pts(sa.scale(poly, 0.98, 0.98, origin=(0, 0)).convex_hull if name != 'heart' else
                                               sa.scale(cv, 0.9, 0.9, origin=(0, 0)), -0.01 * m),
                                               _poly_pts(small, -0.27 * m)])))
    parts.append(M.hull_points(np.concatenate([_poly_pts(small, -0.26 * m), _poly_pts(small, -(m + 4.0))])))
    return union(parts)


def _prong_points(name, poly, L, W):
    """positions (on the girdle outline) where prongs go."""
    pts = []
    def at_angle(a):
        ray = sg.LineString([(0, 0), (3 * L * math.cos(a), 3 * L * math.sin(a))])
        q = ray.intersection(poly.exterior)
        if q.geom_type == 'MultiPoint':
            q = max(q.geoms, key=lambda g: g.distance(sg.Point(0, 0)))
        return np.array([q.x, q.y])
    if name == 'pear':
        angs = [0, 2.0, -2.0, 2.8, -2.8]
    elif name == 'marquise':
        angs = [0, math.pi, 1.0, -1.0, math.pi - 1.0, math.pi + 1.0]
    elif name == 'heart':
        angs = [0, 2.2, -2.2]
    elif name in ('octagon', 'emerald', 'cushion', 'baguette', 'radiant', 'tapered_baguette'):
        a = math.atan2(W, L)
        angs = [a, -a, math.pi - a, math.pi + a]
    else:  # oval
        angs = [0.7, -0.7, math.pi - 0.7, math.pi + 0.7] if L / W < 1.25 else [0.45, -0.45, math.pi - 0.45, math.pi + 0.45, math.pi / 2, -math.pi / 2]
    for a in angs:
        q = at_angle(a)
        pts.append(q)
    return pts


def fancy_head(name, L, W, pr=None):
    poly = fancy_outline(name, L, W, 64)
    m = min(L, W)
    pr = prong_radius(m) if pr is None else pr
    base_z = -(0.43 * m + 0.6)
    top_z = 0.1 * m + 0.15
    parts = []
    for q in _prong_points(name, poly, L, W):
        nrm = q / (np.linalg.norm(q) + 1e-9)
        top = q + nrm * (pr - 0.18)
        bot = q * 0.45
        knee = M.sphere(pr, 14).translate([top[0], top[1], -0.25 * m])
        parts.append(M.batch_hull([M.sphere(pr, 14).translate([bot[0], bot[1], base_z]), knee]))
        parts.append(M.batch_hull([knee, M.sphere(pr, 14).translate([top[0], top[1], top_z])]))
    gal = sa.scale(poly, 0.72, 0.72, origin=(0, 0))
    ring = gal.difference(gal.buffer(-0.9))
    parts.append(plate(ring, 0.8, -0.3 * m - 1.15, refine=None))  # below the seat cone, so it is never shaved thin
    base = sa.scale(poly, 0.45, 0.45, origin=(0, 0)).buffer(pr)
    parts.append(plate(base, 2.4, base_z - 1.8, refine=None))
    return union(parts)


def fancy_parts(seat):
    name = seat.shape_name
    L, W = seat.d
    T = seat.frame
    if seat.kind == 'bezel':
        poly = fancy_outline(name, L, W, 64)
        m = min(L, W)
        outer = poly.buffer(bezel_wall(m))
        parts = [M.hull_points(np.concatenate([_poly_pts(pc, 0.1 * m + 0.35), _poly_pts(pc, -0.2 * m),  # straight wall through the girdle zone
                                              _poly_pts(sa.scale(pc, 0.75, 0.75, origin=(0, 0)), -(0.43 * m + 0.35))]))
                 for pc in _halves(name, outer)]
        metal = union(parts)
    else:
        metal = fancy_head(name, L, W)
    return metal.transform(T), fancy_cutter(name, L, W).transform(T), fancy_stone(name, L, W).transform(T)


def fancy_bead(seat):
    """no-gem version: a smooth domed metal cabochon of the same outline, held in the same prong head."""
    name = seat.shape_name
    L, W = seat.d
    poly = fancy_outline(name, L, W, 64)
    m = min(L, W)
    parts = []
    for pc in _halves(name, poly):
        layers = [_poly_pts(sa.scale(pc, 0.6, 0.6, origin=(0, 0)), -(0.43 * m)), _poly_pts(pc, -0.02 * m)]
        for ph in np.linspace(0.15, 1.45, 9):
            layers.append(_poly_pts(sa.scale(pc, math.cos(ph), math.cos(ph), origin=(0, 0)), 0.3 * m * math.sin(ph)))
        parts.append(M.hull_points(np.concatenate(layers)))
    dome = union(parts)
    if seat.kind != 'bezel':
        dome = union([dome, fancy_head(name, L, W)])
    return dome.transform(seat.frame)



def bridge_components(metal, r=0.5, min_vol=0.5):
    """join stray components to the main body with a short 1 mm wire (like a solder tag)."""
    from scipy.spatial import cKDTree
    comps = [c for c in metal.decompose() if c.volume() > min_vol]
    comps.sort(key=lambda c: -c.volume())
    if not comps:
        return metal, []
    main = comps[0]
    rest = comps[1:]
    log = []
    while rest:
        A = np.asarray(main.to_mesh().vert_properties)[:, :3]
        tree = cKDTree(A)
        best = None
        for k, c in enumerate(rest):
            B = np.asarray(c.to_mesh().vert_properties)[:, :3]
            d, i = tree.query(B)
            j = int(np.argmin(d))
            if best is None or d[j] < best[0]:
                best = (float(d[j]), k, B[j], A[i[j]])
        dist, k, p, q = best
        v = q - p
        n = v / (np.linalg.norm(v) + 1e-9)
        cap = capsule_chain([p - n * 0.35, q + n * 0.35], r, 12)
        main = union([main, rest.pop(k), cap])
        log.append(round(dist, 2))
    return main, log
