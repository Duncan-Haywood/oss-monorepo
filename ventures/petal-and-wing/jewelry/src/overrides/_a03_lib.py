"""a03 helpers (no designs registered here). Used by overrides/{starflower-pave-shoulders,forget-me-not-buds,
lotus-rope,sweetheart-bloom,wild-rose-scallop}.py.

petal3d_n: like jlib.petal3d, but the cup/cross curvature is applied by offsetting along the surface normal
instead of a vertical shear, so the plate keeps its full thickness t everywhere (jlib's shear thins the
petal edges to t*cos(slope), ~0.5 mm at cross=0.4). Outlines are also rounded (no knife-point tips)."""
from designs import *
import math
import numpy as np
import jlib


def soft(poly, r=0.45):
    return poly.buffer(-r, join_style=1).buffer(r, join_style=1)


def petal3d_n(L, W, t=1.0, shape=None, tilt=20, cup=0.2, cross=0.2, groove=True, twist=0.0, round_r=0.45,
              vein=0.22):
    shape = shape or {}
    outline = soft(petal_outline(L, W, **shape), round_r)
    m = plate(outline, t, 0.0, refine=None)
    if groove and W > 2.2:
        m = m - capsule_chain([[0.18 * L, 0, t + 0.06], [0.72 * L, 0, t + 0.06]], vein, 10)
        if W > 3.4:
            for sgn in (-1, 1):
                m = m - capsule_chain([[0.3 * L, 0, t + 0.06], [0.68 * L, sgn * W * 0.22, t + 0.06]], vein * 0.85, 10)
    m = m.refine_to_length(0.35)
    tr = math.radians(tilt)
    hw = W / 2

    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        u = np.clip(x / L, 0, 1)
        xc = np.clip(x, 0, None)
        # mid-surface height s(x,y) and its gradient
        s = cup * L * (xc / L) ** 2 + cross * W * (y / hw) ** 2 * (0.3 + 0.7 * u)
        sx = 2 * cup * xc / L + cross * W * (y / hw) ** 2 * (0.7 / L) * ((x > 0) & (x < L))
        sy = cross * W * 2 * y / hw ** 2 * (0.3 + 0.7 * u)
        nn = np.sqrt(1 + sx ** 2 + sy ** 2)
        X = x - z * sx / nn
        Y = y - z * sy / nn
        Z = s + z / nn
        if twist:
            ang = twist * u
            Y, Z = Y * np.cos(ang) - (Z - t / 2) * np.sin(ang), Y * np.sin(ang) + (Z - t / 2) * np.cos(ang) + t / 2
        return np.stack([X * np.cos(tr) - Z * np.sin(tr), Y, X * np.sin(tr) + Z * np.cos(tr)], 1)
    return m.warp_batch(f)


def ring_of(petal, n, rot0=0.0, r0=0.0, z=0.0):
    p = petal.translate([r0, 0, z])
    return [p.rotate([0, 0, rot0 + 360.0 * i / n]) for i in range(n)]


def leaf_n(L=4.2, W=2.2, t=1.0, tilt=6, curl=0.22, vein=0.2, round_r=0.55):
    """leaf with normal-offset curl (constant thickness) and a centre vein."""
    return petal3d_n(L, W, t, dict(a=0.6, b=0.85, base=-0.5), tilt, 0.12, curl, groove=True, round_r=round_r, vein=vein)


def bud_n(d=1.5, color='pink', petals=5, L=2.4, W=2.1, t=1.0):
    """small blossom with an accent cup stone: returns (metal, seats)."""
    parts = ring_of(petal3d_n(L, W, t, ROUND, 10, 0.15, 0.1, groove=False, round_r=0.4), petals)
    zc = 0.4 + 0.43 * d + 0.25
    parts.append(M.cylinder(zc - 0.2, 0.9, 0.9, 24))
    return union(parts), [dict(kind='cup', d=d, pos=(0, 0, zc), color=color)]


def cup_seat(L, d, x, y, zg, color='white', wall=0.72):
    """accent cup with a 0.7 mm wall (jlib's 'cup' head leaves 0.5 mm at the rim, under the 0.55 mm rule):
    a plain collar is added around the library cup; the seat cutter hollows it."""
    top = 0.1 * d + 0.35
    h = top + 0.43 * d + 0.25
    L.put(M.cylinder(h, 0.36 * d + 0.5, d / 2 + wall, 40).translate([x, y, zg - 0.43 * d - 0.25]))
    L.seat('cup', d, x, y, zg, color)
