"""b10: realistic sculpted roses in solid silver.

The rose is grown, not stacked: a furled scroll at the heart (a spiral wall that tightens to the centre)
wrapped by petals placed on a golden-angle spiral, each one larger, more open and more cupped-back than
the last, so they overlap like a real open garden rose. Petal plates 1.0 mm.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

ROSE_PETAL = dict(a=0.72, b=0.26, notch=0.32)


def b10_scroll(r0=0.45, pitch=1.75, turns=1.25, t=1.0, h_in=2.5, h_out=2.9, n=160, K=24):
    """the furled heart of the rose: a 1 mm wall wound on an Archimedean spiral, rim rounded,
    rim rising gently from the centre outward. Base at z=0."""
    th = np.linspace(0, 2 * np.pi * turns, n)
    V = []
    for i, a in enumerate(th):
        u = a / th[-1]
        r = r0 + pitch * a / (2 * np.pi)
        h = h_in + (h_out - h_in) * u
        # radial / vertical rounded-rect profile
        prof = superellipse(0.0, h / 2, t / 2, h / 2, 5.0, K)
        # spiral tangent-normal (approx radial for an Archimedean spiral)
        dr = pitch / (2 * np.pi)
        tx, ty = dr * math.cos(a) - r * math.sin(a), dr * math.sin(a) + r * math.cos(a)
        nl = math.hypot(tx, ty)
        nx, ny = ty / nl, -tx / nl
        cx, cy = r * math.cos(a), r * math.sin(a)
        V.append(np.stack([cx + prof[:, 0] * nx, cy + prof[:, 0] * ny, prof[:, 1]], 1))
    Vv = np.concatenate(V)
    F = tri_grid(n, K, closed_n=False)
    c0 = len(Vv); c1 = c0 + 1
    Vv = np.concatenate([Vv, V[0].mean(0, keepdims=True), V[-1].mean(0, keepdims=True)])
    caps = []
    for k in range(K):
        k2 = (k + 1) % K
        caps.append([c0, k2, k])
        caps.append([c1, (n - 1) * K + k, (n - 1) * K + k2])
    m = mesh_to_manifold(Vv, np.concatenate([F, np.array(caps)]))
    core = M.cylinder(h_in - 0.15, r0 + 0.55, r0 + 0.35, 32)
    return union([m, core])


def b10_rose(s=1.0, n=13, phase=0.0, t=1.0, open_=1.0):
    """open garden rose, centre at origin, base at z=0. s scales the diameter (s=1 -> ~14 mm)."""
    parts = [b10_scroll(r0=0.45 * s, pitch=1.6 * s, h_in=2.3 * s, h_out=2.75 * s, t=t)]
    ga = 137.508
    for k in range(n):
        u = k / (n - 1)
        L = (2.7 + 2.7 * u ** 0.9) * s
        W = L * (1.18 - 0.1 * u)
        tilt = (74 - 60 * u ** 0.85) * (1 if open_ >= 1 else 1) + (1 - open_) * 18 * u
        r0 = (1.35 + 1.5 * u) * s
        z = (0.55 * (1 - u)) * s
        cup = 0.16 - 0.3 * u            # inner petals curl in at the tip, outer ones roll back
        cross = 0.55 - 0.28 * u         # inner petals strongly cupped round the heart
        p = petal3d(L, W, t, ROSE_PETAL, tilt, cup, cross, False)
        parts.append(p.translate([r0, 0, z]).rotate([0, 0, phase + ga * k]))
    parts.append(M.cylinder(1.3 * s, 3.0 * s, 2.4 * s, 40))
    return union(parts)


def b10_shell_petal(rk, span_deg, H, lean0, lean1, t=1.0, roll=0.5, shape=None, z0=0.0, flare=0.0):
    """one rose petal as a curved shell: a petal outline laid on a cone that wraps the centre.
    rk: base radius; span_deg: angular width at the base; H: petal length (base to rim);
    lean0/lean1: outward lean (deg from vertical) at base and rim (negative = curls inward);
    roll: how far the side edges roll back outward near the rim (mm). Centred on angle 0."""
    W = math.radians(span_deg) * rk
    shape = shape or dict(a=0.62, b=0.3)
    ol = petal_outline(H, W, **shape)
    ol = sa.affine_transform(ol, [0, 1, 1, 0, 0, 0])  # x <- y (arc), y <- x (height)
    m = plate(ol, t, refine=None).refine_to_length(0.3)
    a = math.radians(lean0)
    b = (math.radians(lean1) - a) / H

    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        s = y
        if abs(b) > 1e-6:
            rr = (np.cos(a) - np.cos(a + b * s)) / b
            zz = (np.sin(a + b * s) - np.sin(a)) / b
        else:
            rr = s * np.sin(a); zz = s * np.cos(a)
        lean = a + b * s
        sp = np.clip(s / H, 0, 1)
        side = (x / (W / 2)) ** 2
        R = rk + rr + roll * side * sp ** 2 + flare * sp ** 3
        Z = z0 + zz - 0.35 * roll * side * sp ** 2
        # thickness grows outward along the cone normal
        R = R + z * np.cos(lean)
        Z = Z - z * np.sin(lean)
        phi = x / rk
        return np.stack([R * np.cos(phi), R * np.sin(phi), Z], 1)
    return m.warp_batch(f)


def b10_rose2(s=1.0, n=13, phase=0.0, t=1.05, d=0.3, open_=1.0, l1=(-30, 100), l0=(-6, 32), seed=3, bud_z=2.2, h0=3.3, r_in=1.0):
    """garden rose built from shell petals on a golden-angle spiral; base at z=0, ~ (13*s) mm across."""
    parts = []
    ga = 137.508
    rng = np.random.default_rng(seed)
    for k in range(n):
        u = k / (n - 1)
        j = 1 + 0.07 * rng.standard_normal()
        rk = (r_in + d * k) * s
        H = (h0 + (5.2 - h0) * u) * s * j
        span = 235 - 140 * u
        lean0 = l0[0] + l0[1] * u * open_
        lean1 = l1[0] + l1[1] * u ** 0.8 * open_
        roll = (0.25 + 0.8 * u) * s
        shp = None
        parts.append(b10_shell_petal(rk, span, H, lean0, lean1, t, roll, shp, flare=0.7 * u * s)
                     .rotate([0, 0, phase + ga * k + 10 * rng.standard_normal()]))
    rh = (r_in + d * n) * s
    parts.append(M.sphere(1.0, 48).scale([rh, rh, 1.3 * s]))  # rounded hub under the petals
    # furled heart: a little domed bud with a spiral seam, sitting in the innermost petals
    bz = bud_z * s
    bud = M.sphere(1.25 * s, 32).scale([1, 1, 1.1]).translate([0, 0, bz])
    pts = [[1.18 * s * (1 - 0.8 * v) * math.cos(phase + 6.0 * v), 1.18 * s * (1 - 0.8 * v) * math.sin(phase + 6.0 * v),
            bz + 1.1 * s * (0.15 + 0.85 * v ** 0.7)] for v in np.linspace(0, 1, 36)]
    bud = bud - capsule_chain(pts, 0.2, 8)
    parts.append(bud)
    parts.append(M.cylinder(bz, 1.0 * s, 1.0 * s, 24))
    return union(parts)


def b10_leaf(L, W, x, y, rot, lay, dew=None, dew_at=0.5, serrate=0.12, tilt=6, color='white'):
    """put a veined rose leaf (base at x,y pointing along rot) and an optional bezel dew drop on it.
    dew: stone diameter; it sits a little off the midrib, on the leaf surface."""
    t = 0.95
    lay.put(leaf3d(L, W, t, serrate, tilt, 0.22, True), x=x, y=y, rot=rot)
    if dew:
        lx, ly = dew_at * L, 0.18 * W
        h = 0.22 * W * (ly / (W / 2)) ** 2 + 0.15 * L * dew_at ** 2
        tr = math.radians(tilt)
        zs = lx * math.sin(tr) + (h + t) * math.cos(tr)
        c, s_ = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        lx2 = lx * math.cos(tr)
        lay.seat('bezel', dew, x + c * lx2 - s_ * ly, y + s_ * lx2 + c * ly, zs + 0.43 * dew + 0.15, color)


@design('b10-garden-rose-dewdrop', 'Garden Rose with Dew Drops', 'ring',
        'A sculpted open garden rose, thirteen cupped petals spiralling into a furled heart, on veined leaves '
        'holding two tiny dew-drop stones.')
def build_b10_garden_rose_dewdrop(size=6.0):
    p = new_ring('b10-garden-rose-dewdrop', size, 'taper', w_top=3.4, t_top=1.9)
    lay = Layout()
    def polar(r, a):
        return r * math.cos(math.radians(a)), r * math.sin(math.radians(a))
    for r, a, Ll, Wl, dew, at in ((5.0, 166, 7.0, 3.8, 2.0, 0.58), (5.0, -14, 6.6, 3.6, 1.5, 0.6),
                                  (4.8, 198, 5.4, 3.0, None, 0.5), (4.8, 22, 5.0, 2.8, None, 0.5)):
        x, y = polar(r, a)
        b10_leaf(Ll, Wl, x, y, a, lay, dew=dew, dew_at=at, tilt=0)
    lay.put(b10_rose2(0.8, phase=20, open_=0.82, h0=4.0, l1=(-24, 94)), z=0.0)
    lay.apply(p, Wrap(p.Rtop - 0.35))
    return p


@design('b10-rose-trellis-cuff', 'Rose Trellis Cuff', 'bracelet',
        'Tapered cuff crowned by a full sculpted garden rose between two smaller roses, with veined leaves '
        'carrying dew-drop stones.')
def build_b10_rose_trellis_cuff(size=None):
    p = new_cuff('b10-rose-trellis-cuff', w=6.0, t=1.7, taper=0.5)
    lay = Layout()
    # a meandering stem wire tying the garland together
    xs = np.linspace(-34, 34, 90)
    lay.put(capsule_chain([[x, 1.6 * math.sin(x / 5.5), 0.25] for x in xs], 0.5, 10))
    lay.put(b10_rose2(0.95, phase=35, open_=0.85, h0=4.0, l1=(-24, 94), seed=5))
    for sgn in (-1, 1):
        lay.put(b10_rose2(0.66, phase=110 * sgn, open_=0.8, h0=4.0, l1=(-24, 94), n=12, seed=7 + sgn),
                x=sgn * 17.5, y=1.6 * math.sin(sgn * 17.5 / 5.5))
        lay.put(b10_rose2(0.46, phase=60 * sgn, open_=0.7, h0=4.0, l1=(-24, 94), n=9, seed=11 + sgn),
                x=sgn * 30.0, y=1.6 * math.sin(sgn * 30.0 / 5.5))
        # leaves in the gaps, dew drops on the two nearest the centre rose
        b10_leaf(6.6, 3.5, sgn * 7.2, 0.6, 90 - 62 * sgn, lay, dew=2.0, dew_at=0.6, tilt=0)
        b10_leaf(5.2, 2.9, sgn * 8.6, -1.2, -90 + 60 * sgn, lay, tilt=0)
        b10_leaf(5.0, 2.7, sgn * 24.0, 1.6 * sgn, 22 + (0 if sgn > 0 else 180), lay, tilt=0)
        b10_leaf(4.6, 2.5, sgn * 23.0, -1.4 * sgn, -34 + (0 if sgn > 0 else 180), lay, tilt=0)
    lay.apply(p, cuff_wrap(p))
    return p
