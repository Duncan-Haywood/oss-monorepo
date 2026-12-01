"""Set s08, "Filigree Butterfly Lace".

Theme: airy silver butterflies whose wings are drawn as C-scroll filigree (a wing is one big scroll that
leaves the body, sweeps round as the wing edge and curls in to hold a stone in its eye), edged in
milgrain, plus a running C-scroll lace border that ties the pieces together like vintage lace trim.
Every bar is a half-round wire (>= 0.9 mm) on a 0.95 mm base lattice; holes too small to cast are filled.
Palette: white bodies, blush upper wing eyes, lavender lower wing eyes, aqua as a rare accent.

Scale ladder (one motif, four sizes; k scales the scroll geometry, bars stay full width):
  XL  k 0.95, eyes 2.5 / 2.0, white marquise 8x4 body   (statement ring, pendant, tiara centre)
  L   k 0.80, eyes 2.0 / 1.8, white marquise 6x3 body   (cuff centre, bypass, tiara, drops)
  M   k 0.64, eyes 1.8 / 1.5, white marquise 5x2.5 body (studs, stations, bands)
  S   k 0.50, eyes 1.5 / 1.5, beaded body, no fill      (stacker, bangle, anklet)
Helpers adapted from new/b14.py (castable filigree lattice + half-round wire + milgrain).
"""
from pieces import *  # noqa: F401,F403
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

SET = 's08'
THEME = 'Filigree Butterfly Lace'
BAR = 0.9          # filigree bar width
T8 = 0.95          # base lattice thickness (plate rule); the half-round wire on top rounds it off

LADDER = dict(
    XL=dict(k=0.95, up=2.5, lo=2.0, body=('marquise', (8, 4))),
    L=dict(k=0.80, up=2.0, lo=1.8, body=('marquise', (6, 3))),
    M=dict(k=0.64, up=1.8, lo=1.5, body=('marquise', (5, 2.5))),
    S=dict(k=0.50, up=1.5, lo=1.5, body=None),
)


# ------------------------------------------------------------------ filigree primitives (after b14)

def s08_spiral(c, r0, r1, a0, sweep, n=None):
    n = n or max(8, int(abs(sweep) / 12))
    out = []
    for i in range(n + 1):
        u = i / n
        r = r0 * (r1 / r0) ** u
        a = math.radians(a0 + sweep * u)
        out.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a)))
    return out


def s08_mx(pts):
    return [(-x, y) for x, y in pts]


def s08_lattice(lines, solids=(), bar=BAR, min_hole=0.6):
    """buffered centre-lines + solid pads; holes too small to cast are filled; biggest piece kept."""
    geo = [sg.LineString(l).buffer(bar / 2, cap_style=1, join_style=1) for l in lines if len(l) > 1]
    g = so.unary_union(geo + list(solids))
    g = g.buffer(0.32, join_style=1).buffer(-0.32, join_style=1)
    out = []
    for p in getattr(g, 'geoms', [g]):
        keep = [h for h in p.interiors
                if sg.Polygon(h).area >= 0.8 and not sg.Polygon(h).buffer(-min_hole / 2).is_empty]
        out.append(sg.Polygon(p.exterior, keep))
    out.sort(key=lambda p: -p.area)
    return out[0]


def s08_wire(lines, z, r=BAR / 2, ball=0.6):
    parts = []
    for l in lines:
        parts.append(capsule_chain([(x, y, z) for x, y in l], r, 10))
        if ball:
            x, y = l[-1]
            parts.append(M.sphere(ball, 14).translate([x, y, z]))
    return union(parts)


def s08_milgrain(line, z, r=0.38, pitch=0.85):
    n = max(4, int(line.length / pitch))
    return union([M.sphere(r, 10).translate([p.x, p.y, z])
                  for p in (line.interpolate(i / n, normalized=True) for i in range(n + 1))])


def s08_fill_scrolls(region, bars, rmin=0.8, rmax=1.5, hand=1, max_n=30):
    """greedy C-scroll fill of the open cells (b14_fill_scrolls)."""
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
        r0 = min(r, rmax) + 0.25
        q = so.nearest_points(c.exterior, p)[0]
        a0 = math.degrees(math.atan2(q.y - p.y, q.x - p.x))
        sweep = (300 + 40 * min(1, (r - rmin) / 1.2)) * hand
        lines.append(s08_spiral((p.x, p.y), r0, max(0.55, 0.3 * r0), a0, sweep))
        hand = -hand
        free = free.difference(sg.Point(p).buffer(r0 + BAR / 2 + 0.05))
    return lines


def s08_scroll_wing(root, c, r0, re, sweep, axis, stretch):
    a0 = math.degrees(math.atan2(root[1] - c[1], root[0] - c[0]))
    sp = s08_spiral((0, 0), r0, re, a0, sweep, n=int(abs(sweep) / 5))
    ax = math.radians(axis)
    ca, sn = math.cos(ax), math.sin(ax)
    out = []
    for x, y in sp:
        u, v = ca * x + sn * y, -sn * x + ca * y
        u *= stretch; v /= stretch ** 0.5
        out.append((c[0] + ca * u - sn * v, c[1] + sn * u + ca * v))
    return [tuple(root)] + out


# ------------------------------------------------------------------ the motif: filigree butterfly

def lace_fly(size='M', up_col='blush', lo_col='lavender', body_col='white', fill=None):
    """C-scroll-winged filigree butterfly, head toward +y, base at z=0. returns (metal, seats)."""
    P = LADDER[size]
    k, du, dl = P['k'], P['up'], P['lo']
    fill = (size != 'S') if fill is None else fill
    parts, seats = [], []
    # (root, eye centre, r0, r_end, sweep, axis, stretch, stone d, colour)
    up = ((0.8 * k, 0.9 * k), (5.7 * k, 3.7 * k), max(4.3 * k, du / 2 + 1.6), du / 2 + 1.05, -310, 32, 1.2, du, up_col)
    lo = ((0.8 * k, -0.9 * k), (4.0 * k, -3.9 * k), max(3.6 * k, dl / 2 + 1.4), dl / 2 + 1.05, 305, -45, 1.12, dl, lo_col)
    zt = T8 - 0.12
    for side in (1, -1):
        f = (lambda Q: Q) if side > 0 else s08_mx
        lines, pads, polys = [], [], []
        for (root, c, r0, re, sw, axis, st, d, col) in (up, lo):
            ln = f(s08_scroll_wing(root, c, r0, re, sw, axis, st))
            lines.append(ln)
            polys.append(sg.Polygon(ln).buffer(0))
            pads.append(sg.Point(side * c[0], c[1]).buffer(d / 2 + 0.68, 40))
            seats.append(dict(kind='bezel', d=d, pos=(side * c[0], c[1], T8 + 0.08), color=col))
        if fill:
            bars = so.unary_union([sg.LineString(l) for l in lines])
            region = so.unary_union(polys).buffer(-BAR / 2).difference(so.unary_union(pads))
            lines += s08_fill_scrolls(region, bars, rmin=0.8, rmax=1.5, hand=-side)
        rootpad = sg.Point(side * 0.6 * k, 0).buffer(max(1.0, 1.3 * k))
        lat = s08_lattice(lines, solids=pads + [rootpad])
        parts.append(plate(lat, T8, refine=None))
        parts.append(s08_wire(lines[:2], zt, ball=0))
        if len(lines) > 2:
            parts.append(s08_wire(lines[2:], zt, ball=0.55))
        for l in lines[:2]:   # milgrain riding the outer edge of each scroll-wing
            ls = sg.LineString(l)
            ls = sg.LineString([ls.interpolate(t, normalized=True) for t in np.linspace(0.1, 0.78, 50)])
            parts.append(s08_milgrain(ls, zt + 0.42, 0.34, 0.8))
    # body
    if P['body']:
        shp, bd = P['body']
        bl = bd[0]
        spine = sg.box(-bd[1] / 2 - 0.15, -bl * 0.65 - 0.6 * k, bd[1] / 2 + 0.15, bl * 0.3 + 0.4).buffer(0.4)
        parts.append(plate(spine, T8 + 0.1, refine=None))
        seats.append(dict(kind='prong', shape=shp, d=bd, pos=(0, -bl * 0.18, T8 + 0.1 + fz(bd[1]) - 0.3),
                          rot=90, color=body_col))
        hy = bl * 0.3 + 0.4 + 1.0
    else:
        # beaded body: a 1.5 mm white stone at the thorax and three tapering beads for the abdomen
        parts.append(plate(sg.box(-0.9, -3.2 * k - 0.6, 0.9, 1.4).buffer(0.35), T8, refine=None))
        seats.append(dict(kind='bezel', d=1.5, pos=(0, 0.25, T8 + 0.08), color=body_col))
        for i in range(3):
            parts.append(M.sphere(0.62 - 0.08 * i, 16).translate([0, -1.4 - 0.95 * i, T8 + 0.05]))
        hy = 2.1
    parts.append(M.sphere(0.95 + 0.2 * k, 24).scale([1, 1, 0.8]).translate([0, hy, T8 + 0.25]))
    ar = max(0.85, 1.3 * k)
    for sgn in (1, -1):
        sp = s08_spiral((sgn * (1.0 + 1.4 * k), hy + 0.9 + 2.3 * k), ar, 0.45, 180 if sgn > 0 else 0, -300 * sgn)
        parts.append(s08_wire([[(sgn * 0.4, hy + 0.5)] + sp], T8 - 0.05, ball=0.55))
    return union(parts), seats


def fly(L, size='M', x=0.0, y=0.0, rot=0.0, z=0.0, **kw):
    m, s = lace_fly(size, **kw)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


# ------------------------------------------------------------------ the lace: running C-scroll border

def lace_strip(x0, x1, h=3.6, pitch=None, stones=None, stone_d=1.5, color='white', rails=True, milgrain=True,
               closed_len=None):
    """vintage lace trim along x: two rails (y = +-h/2) with C-scrolls alternately curling down from the top
    rail and up from the bottom. stones=every n-th cell gets a bezel stone instead of a scroll.
    returns (metal, seats)."""
    span = x1 - x0
    pitch = pitch or h * 0.95
    n = max(1, int(round(span / pitch)))
    pitch = span / n
    yr = h / 2 - BAR / 2
    lines, pads, seats = [], [], []
    if rails:
        lines.append([(x0 - 0.2, yr), (x1 + 0.2, yr)])
        lines.append([(x0 - 0.2, -yr), (x1 + 0.2, -yr)])
    rr = yr * 0.92
    for i in range(n):
        xc = x0 + (i + 0.5) * pitch
        if stones and i % stones == 0:
            pads.append(sg.Point(xc, 0).buffer(stone_d / 2 + 0.68, 40))
            seats.append(dict(kind='bezel', d=stone_d, pos=(xc, 0, T8 + 0.08), color=color))
            continue
        top = i % 2 == 0
        a0 = 90 if top else -90
        sw = -330 if top else -330
        lines.append(s08_spiral((xc, 0), rr, max(0.5, rr * 0.33), a0, sw))
    lat = s08_lattice(lines, solids=pads)
    zt = T8 - 0.12
    parts = [plate(lat, T8, refine=None)]
    if rails:
        parts.append(s08_wire(lines[:2], zt, ball=0))
        parts.append(s08_wire(lines[2:], zt, ball=0.5))
        if milgrain:
            for y in (h / 2 - 0.25, -h / 2 + 0.25):
                parts.append(s08_milgrain(sg.LineString([(x0, y), (x1, y)]), T8 - 0.05, 0.36, 0.85))
    else:
        parts.append(s08_wire(lines, zt, ball=0.5))
    return union(parts), seats


def curl(L, x, y, r=1.6, a0=0.0, sweep=-320, ball=0.55):
    """a lone C-scroll (lattice + wire) to tie motifs together."""
    ln = s08_spiral((0, 0), r, max(0.5, r * 0.33), a0, sweep)
    lat = s08_lattice([ln])
    m = union([plate(lat, T8, refine=None), s08_wire([ln], T8 - 0.12, ball=ball)])
    L.put(m, x=x, y=y)


def scroll_link(L, pts):
    """a plain filigree wire (lattice + half-round top) along a polyline, joining motifs."""
    lat = s08_lattice([pts])
    L.put(union([plate(lat, T8, refine=None), s08_wire([pts], T8 - 0.12, ball=0)]))


# ------------------------------------------------------------------ rings (6)

@set_piece('s08-ring-statement', 'Lace Butterfly Statement Ring', 'ring', SET,
           'A large filigree butterfly: C-scroll wings edged in milgrain, blush and lavender stones in the wing eyes, '
           'a white marquise body; the wings lift gently off a tapered band.')
def build_s08_ring_statement(size=6.0):
    def lay(L):
        fly(L, 'XL')
    return ring('s08-ring-statement', lay, size, 'taper', dihedral=8, w_top=3.0, t_top=1.7)
