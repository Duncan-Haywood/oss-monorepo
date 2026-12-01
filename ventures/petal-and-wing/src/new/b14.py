"""b14: Victorian floral filigree.

Wire-look filigree built as a flat 2D lattice (rims, C-scrolls with ball terminals, stems) so every bar is
>= 0.9 mm wide, any gap too small to cast cleanly is filled solid, and stray fragments are dropped; then a
half-round wire is laid on every scroll centreline for a rounded, hand-made filigree look, and milgrain
beads run along the rims.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

BAR = 0.9          # filigree bar width (>= 0.8 rule)
T14 = 0.75         # flat base thickness of the lattice; the half-round wire on top brings it to ~1.2


def b14_spiral(c, r0, r1, a0, sweep, n=None):
    """points of a spiral round centre c from radius r0 at angle a0 (deg) sweeping `sweep` deg (signed)
    to radius r1 (log interpolation)."""
    n = n or max(8, int(abs(sweep) / 12))
    out = []
    for i in range(n + 1):
        u = i / n
        r = r0 * (r1 / r0) ** u
        a = math.radians(a0 + sweep * u)
        out.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a)))
    return out


def b14_cscroll(anchor, c, r0, r1, a0, sweep):
    """C-scroll: a stem from `anchor` into a spiral that curls in and ends in a ball."""
    sp = b14_spiral(c, r0, r1, a0, sweep)
    pts = ([tuple(anchor)] if anchor is not None else []) + sp
    return pts


def mirror_x(pts):
    return [(-x, y) for x, y in pts]


def mirror_y(pts):
    return [(x, -y) for x, y in pts]


def b14_lattice(lines, solids=(), bar=BAR, min_hole=0.6, clip=None):
    """2D filigree: buffered centre-lines + solid pads (+ rims); enclosed holes too small to cast cleanly
    are filled; only the biggest connected piece is kept."""
    geo = [sg.LineString(l).buffer(bar / 2, cap_style=1, join_style=1) for l in lines if len(l) > 1]
    g = so.unary_union(geo + list(solids))
    if clip is not None:
        g = g.intersection(clip)
    g = g.buffer(0.32, join_style=1).buffer(-0.32, join_style=1)
    out = []
    for p in getattr(g, 'geoms', [g]):
        keep = [h for h in p.interiors
                if sg.Polygon(h).area >= 0.8 and not sg.Polygon(h).buffer(-min_hole / 2).is_empty]
        out.append(sg.Polygon(p.exterior, keep))
    out.sort(key=lambda p: -p.area)
    return out[0]


def b14_wire(lines, z, r=BAR / 2, ball=0.62):
    """half-round wire overlay on the centre-lines (sits on the flat lattice) + ball terminals."""
    parts = []
    for l in lines:
        pts = [(x, y, z) for x, y in l]
        parts.append(capsule_chain(pts, r, 10))
        if ball:
            x, y = l[-1]
            parts.append(M.sphere(ball, 14).translate([x, y, z]))
    return union(parts)


def b14_milgrain(ring_line, z, r=0.42, pitch=1.0):
    n = max(6, int(ring_line.length / pitch))
    return union([M.sphere(r, 10).translate([p.x, p.y, z])
                  for p in (ring_line.interpolate(i / n, normalized=True) for i in range(n))])


def b14_rim(poly, w=BAR):
    return poly.difference(poly.buffer(-w, join_style=1))


# ======================================================================== 1. oval filigree head

def b14_side_lobe(x0=5.0, tip_x=11.6, R=2.3):
    """right-hand (x>0) lyre: two big C-scrolls (mirrored in y) springing from the collar edge at x0 and
    curling back in, a spine to the tip stone and little curls beside it. returns centre-lines."""
    lines = []
    cx = x0 + R * 0.92
    for f in ((lambda P: P), mirror_y):
        lines.append(f(b14_spiral((cx, 1.68), R, 0.68, 222, -372)))
        lines.append(f(b14_spiral((tip_x - 0.85, 2.35), 0.9, 0.42, 250, 260)))
    lines.append([(x0 - 0.6, 0.0), (tip_x, 0.0)])
    return lines


@design('b14-victorian-oval-lace', 'Victorian Oval Lace', 'ring',
        'A blush oval in a claw head inside a halo of little white stones and milgrain, flanked by Victorian filigree lyres of '
        'curling C-scrolls with ball ends, a white accent at each tip; slim tapered band.')
def build_b14_victorian_oval_lace(size=6.0):
    p = new_ring('b14-victorian-oval-lace', size, 'taper', w_top=3.0, t_top=1.7)
    L = Layout()
    # centre collar under the oval (stone long axis along the finger): a halo of ten 1.5 mm white stones
    # in bezels, edged with milgrain
    ha, hb = 5.35, 4.35           # halo ellipse semi-axes (y, x)
    ell = sg.LinearRing([(hb * math.cos(t), ha * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 400, endpoint=False)])
    halo = [ell.interpolate((i + 0.5) / 10, normalized=True) for i in range(10)]
    collar = so.unary_union([sa.scale(sg.Point(0, 0).buffer(1, 96), hb + 0.6, ha + 0.6)] +
                            [q.buffer(1.95, 48) for q in halo]).buffer(-0.35).buffer(0.35)
    ct = T14 + 0.25
    parts = [plate(collar, ct, refine=None), b14_milgrain(collar.buffer(-0.36).exterior, ct, 0.38, 0.85)]
    for i in range(10):   # granules between the halo stones
        q = ell.interpolate(i / 10, normalized=True)
        parts.append(M.sphere(0.5, 12).translate([q.x, q.y, ct]))
    seats = [dict(kind='prong', shape='oval', d=(8, 6), pos=(0, 0, ct + fz(6) - 0.2), rot=90, color='blush')]
    for q in halo:
        seats.append(dict(kind='bezel', d=1.5, pos=(q.x, q.y, ct + 0.12), color='white'))
    x0 = collar.bounds[2] - 0.5
    tip_x = x0 + 6.6
    lines = b14_side_lobe(x0, tip_x)
    for sgn in (1, -1):
        ls = lines if sgn > 0 else [mirror_x(l) for l in lines]
        pad = sg.Point(sgn * tip_x, 0).buffer(1.0 + 0.65, 32)
        lat = b14_lattice(ls, solids=[pad, collar.buffer(0.3)]).difference(collar.buffer(-0.2))
        parts.append(plate(lat, T14, refine=None))
        parts.append(b14_wire(ls[:-1], T14))
        parts.append(b14_wire(ls[-1:], T14 - 0.05, ball=0))
        seats.append(dict(kind='bezel', d=2.0, pos=(sgn * tip_x, 0, T14 + 0.1), color='white'))
    L.put(union(parts), seats)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p


# ======================================================================== 2. filigree butterfly

def b14_prism(geom, z0=-1.0, h=4.0):
    return plate(geom, h, z0, refine=None)


def b14_fill_scrolls(region, bars, rmin=0.9, rmax=2.4, hand=1, max_n=40):
    """greedy filigree fill: in every open cell of `region` minus `bars`, drop the largest C-scroll that fits
    (centred on the cell's pole of inaccessibility, its outer turn kissing the cell wall so it is joined),
    alternate the curl direction, repeat until nothing of radius >= rmin fits. returns centre-lines."""
    lines = []
    free = region.difference(bars.buffer(BAR / 2))
    for _ in range(max_n):
        best = None
        for c in getattr(free, 'geoms', [free]):
            if c.area < 2.0:
                continue
            p = so.polylabel(c, 0.05)
            r = c.exterior.distance(p)
            for h in c.interiors:
                r = min(r, sg.LinearRing(h).distance(p))
            if best is None or r > best[1]:
                best = (p, r, c)
        if best is None or best[1] < rmin:
            break
        p, r, c = best
        r0 = min(r, rmax) + 0.25          # outer turn overlaps the wall by ~0.25 mm: joined
        q = so.nearest_points(c.exterior, p)[0]
        a0 = math.degrees(math.atan2(q.y - p.y, q.x - p.x))
        sweep = (300 + 40 * min(1, (r - rmin) / 1.2)) * hand
        sp = b14_spiral((p.x, p.y), r0, max(0.55, 0.3 * r0), a0, sweep)
        lines.append(sp)
        hand = -hand
        free = free.difference(sg.Point(p).buffer(r0 + BAR / 2 + 0.05))
    return lines


def b14_scroll_wing(root, c, r0, re, sweep, axis, stretch, stone_d):
    """a wing drawn as one big C-scroll: it leaves the body at `root`, sweeps round as the wing edge and
    curls in to wrap the stone set in its eye. The spiral is stretched along the wing
    axis. returns (centre-line, stone centre, stone pad)."""
    a0 = math.degrees(math.atan2(root[1] - c[1], root[0] - c[0]))
    sp = b14_spiral((0, 0), r0, re, a0, sweep, n=int(abs(sweep) / 5))
    ax = math.radians(axis)
    ca, sn = math.cos(ax), math.sin(ax)
    out = []
    for x, y in sp:
        u, v = ca * x + sn * y, -sn * x + ca * y
        u *= stretch; v /= stretch ** 0.5
        out.append((c[0] + ca * u - sn * v, c[1] + sn * u + ca * v))
    line = [tuple(root)] + out
    st = tuple(c)
    pad = sg.Point(st).buffer(stone_d / 2 + 0.68, 40)
    return line, st, pad


def b14_butterfly(up=((0.8, 0.9), (5.7, 3.7), 4.3, 2.35, -310, 32, 1.2, 2.5, 'pink'),
                  lo=((0.8, -0.9), (4.0, -3.9), 3.6, 2.0, 305, -45, 1.12, 2.0, 'lavender'),
                  body_color='white', fill=True):
    """scroll-winged filigree butterfly, head toward +y. up/lo = (root, eye centre, r0, r_end, sweep, axis deg,
    stretch, stone d, colour) for the right wing (mirrored for the left). returns (metal, seats)."""
    parts, seats = [], []
    for side in (1, -1):
        f = (lambda P: P) if side > 0 else mirror_x
        lines, pads, polys = [], [], []
        for (root, c, r0, re, sw, axis, k, d, col) in (up, lo):
            ln, st, pad = b14_scroll_wing(root, c, r0, re, sw, axis, k, d)
            lines.append(f(ln))
            polys.append(sg.Polygon(f(ln)).buffer(0))
            pads.append(sa.scale(pad, side, 1, origin=(0, 0)))
            seats.append(dict(kind='bezel', d=d, pos=(side * st[0], st[1], T14 + 0.1), color=col))
        if fill:
            bars = so.unary_union([sg.LineString(l) for l in lines])
            region = so.unary_union(polys).buffer(-BAR / 2).difference(so.unary_union(pads))
            lines += b14_fill_scrolls(region, bars, rmin=0.8, rmax=1.5, hand=-side)
        root = sg.Point(side * 0.6, 0).buffer(1.3)
        lat = b14_lattice(lines, solids=pads + [root])
        parts.append(plate(lat, T14, refine=None))
        parts.append(b14_wire(lines[:2], T14, ball=0))
        if len(lines) > 2:
            parts.append(b14_wire(lines[2:], T14, ball=0.55))
        # milgrain riding the outer edge of each scroll-wing
        for l in lines[:2]:
            ls = sg.LineString(l)
            ls = sg.LineString([ls.interpolate(t, normalized=True) for t in np.linspace(0.1, 0.8, 60)])
            parts.append(b14_milgrain(ls, T14 + 0.42, 0.36, 0.8))
    # body: a white marquise on a spine, a beaded head, curling antennae with ball ends
    spine = sg.box(-1.25, -5.2, 1.25, 2.4).buffer(0.4)
    parts.append(plate(spine, T14 + 0.2, refine=None))
    seats.append(dict(kind='prong', shape='marquise', d=(8, 4), pos=(0, -1.4, T14 + 0.2 + fz(4) - 0.3),
                      rot=90, color=body_color))
    hy = 3.9
    parts.append(M.sphere(1.15, 24).scale([1, 1, 0.8]).translate([0, hy, T14 + 0.5]))
    for sgn in (1, -1):
        sp = b14_spiral((sgn * 2.4, hy + 3.2), 1.3, 0.5, 180 if sgn > 0 else 0, -300 * sgn)
        parts.append(b14_wire([[(sgn * 0.4, hy + 0.6)] + sp], T14 + 0.45, ball=0.6))
    return union(parts), seats


@design('b14-filigree-lace-butterfly', 'Filigree Lace Butterfly', 'ring',
        'Butterfly worked in Victorian filigree: milgrain-edged wings filled with curling C-scrolls that '
        'end in pink and lavender stones, a white marquise body and scrolled antennae; slim band.')
def build_b14_filigree_lace_butterfly(size=6.0):
    p = new_ring('b14-filigree-lace-butterfly', size, 'slim', w_top=2.6, t_top=1.7)
    L = Layout()
    m, s = b14_butterfly()
    L.put(m, s)
    L.apply(p, chain(lift(9), Wrap(p.Rtop - 0.35)))
    return p
