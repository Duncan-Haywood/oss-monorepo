"""b12: dainty stacking rings.

Thin (1.6-1.8 mm wide) bands carrying one micro motif each, low enough to stack.
Small stones are bezel set (walls 0.6 mm), every plate >= 0.95 mm, every wire >= 0.8 mm.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa


def _b12_band(slug, size, w=1.7, t=1.5, w_top=None, t_top=None):
    """thin even stacking band (slightly fuller at the top when asked)."""
    return new_ring(slug, size, 'slim', w_bot=w, w_top=w_top or w, t_bot=t, t_top=t_top or t)


def _b12_bezel_r(d):
    return d / 2 + 0.03 + 0.6  # outer radius of head_bezel at its top


def _b12_beaded_daisy(d, color, n=8, z_g=0.95):
    """a stone in a bezel ringed by n puffy bead-petals on a little backing disc.
    local frame: centre at origin, band-top contact around z=0.35. returns (metal, seats)."""
    rb = _b12_bezel_r(d)
    pr, pt, ph = 0.78, 0.43, 0.5  # petal semi-axes: radial, tangential, vertical
    rc = rb + 0.55
    parts = [M.cylinder(0.65, rb + 0.45, rb + 0.35, 40).translate([0, 0, 0.15])]
    for i in range(n):
        a = 360.0 * i / n
        parts.append(M.sphere(1.0, 18).scale([pr, pt, ph]).translate([rc, 0, 0.72]).rotate([0, 0, a]))
    seats = [dict(kind='bezel', d=d, pos=(0, 0, z_g), color=color, bead='dome_gran' if d >= 2 else None)]
    return union(parts), seats


def _b12_micro_butterfly(span=9.0, color='pink'):
    """micro butterfly: solid wings with an engraved border line, a bezel-set thorax stone,
    a beaded abdomen and two short curled antennae. body along +Y."""
    t = 0.95
    right, left, info = butterfly_wings2d(span, 'classic', 0.95)
    # the two lobes separately (same recipe as butterfly_wings2d 'classic') for engraved inner lines
    Lu = span / 2 * 1.02
    up = sa.rotate(petal_outline(Lu, Lu * 0.78 * 0.95, a=0.7, b=0.28, base=-0.6), 28, origin=(0, 0))
    lo = sa.rotate(petal_outline(Lu * 0.72, Lu * 0.62 * 0.95, a=0.6, b=0.35, base=-0.6), -42, origin=(0, 0))
    parts, grooves, dots = [], [], []
    for wing, sx in ((right, 1), (left, -1)):
        parts.append(plate(wing, t, refine=None))
        for lobe in (up, lo):
            lobe = sa.scale(lobe, sx, 1, origin=(0, 0))
            inner = lobe.intersection(wing).buffer(-0.68, join_style=1).difference(sg.box(-1.25, -9, 1.25, 9).union(sg.Point(0, 0.35).buffer(1.85, 32)))
            for g in (list(inner.geoms) if hasattr(inner, 'geoms') else [inner]):
                if g.area < 0.45:
                    continue
                g = g.buffer(-0.3, join_style=1).buffer(0.3, join_style=1)
                c = np.array(g.exterior.coords)
                c = c[:: max(1, len(c) // 30)]
                grooves.append(capsule_chain([[x, y, t + 0.07] for x, y in c], 0.18, 8, closed=True))
        # granulation dots in the upper wing
        for r, a, br in ((Lu * 0.62, 30, 0.42), (Lu * 0.42, 44, 0.36)):
            dots.append(M.sphere(br, 12).scale([1, 1, 0.8]).translate(
                [sx * r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), t - 0.05]))
    wings = union(parts)
    if grooves:
        wings = wings - union(grooves)
    body = [wings] + dots
    d = 1.5
    rb = _b12_bezel_r(d)
    yt = 0.35  # thorax stone centre
    # abdomen: three shrinking beads trailing down
    for i, (yy, r) in enumerate(((-1.55, 0.62), (-2.45, 0.52), (-3.2, 0.44))):
        body.append(M.sphere(r, 16).scale([1, 1.1, 0.9]).translate([0, yy, t * 0.75]))
    body.append(capsule_chain([[0, -0.9, t * 0.75], [0, -3.2, t * 0.7]], 0.42, 10))
    # head bead + antennae (wire r 0.4, bead tips)
    hy = yt + rb + 0.25
    body.append(M.sphere(0.55, 16).translate([0, hy, t * 0.75]))
    for sgn in (-1, 1):
        pts = []
        for u in np.linspace(0, 1, 10):
            a = math.radians(78 - 40 * u)
            r = 0.3 + 1.6 * u
            pts.append([sgn * r * math.cos(a), hy + r * math.sin(a), t * 0.75 + 0.1 * u])
        body.append(capsule_chain(pts, 0.4, 10))
        body.append(M.sphere(0.52, 14).translate(pts[-1]))
    seats = [dict(kind='bezel', d=d, pos=(0, yt, t + 0.25), color=color)]
    return union(body), seats


@design('b12-micro-butterfly-stacker', 'Micro Butterfly Stacker', 'ring',
        'A whisper-thin 1.7 mm band with one tiny engraved-line butterfly, its body a bezel-set 1.5 mm stone; '
        'made to stack.')
def build_b12_micro_butterfly_stacker(size=6.0):
    p = _b12_band('b12-micro-butterfly-stacker', size, w=1.6, t=1.45, w_top=1.8, t_top=1.5)
    L = Layout()
    m, s = _b12_micro_butterfly(9.0, 'pink')
    L.put(m, s, z=0.1)
    L.apply(p, chain(lift(6), Wrap(p.Rtop - 0.35)))
    return p


@design('b12-beaded-daisy-trio', 'Beaded Daisy Trio Stacker', 'ring',
        'Three tiny beaded daisies in a row on a 1.7 mm band: a 2 mm pink centre between two 1.5 mm blush '
        'ones, each ringed with puffy bead petals.')
def build_b12_beaded_daisy_trio(size=6.0):
    p = _b12_band('b12-beaded-daisy-trio', size, w=1.6, t=1.45, w_top=1.8, t_top=1.5)
    L = Layout()
    m, s = _b12_beaded_daisy(2.0, 'pink', 12)
    L.put(m, s, x=0, rot=10)
    for sgn in (-1, 1):
        m, s = _b12_beaded_daisy(1.5, 'blush', 10)
        L.put(m, s, x=sgn * 5.2, rot=18 * (sgn > 0))
    # granulation beads trailing off each side
    for sgn in (-1, 1):
        for i, r in enumerate((0.48, 0.42)):
            L.put(M.sphere(r, 14), x=sgn * (8.15 + i * 0.95), z=0.35)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
