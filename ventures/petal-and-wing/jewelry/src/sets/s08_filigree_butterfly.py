"""Set s08, "Filigree Butterfly Lace".

Theme: airy silver butterflies whose wings are drawn as C-scroll filigree (a wing is one big scroll that
leaves the body, sweeps round as the wing edge and curls in to hold a stone in its eye), edged in
milgrain, plus a running C-scroll lace border that ties the pieces together like vintage lace trim.
Every bar is a half-round wire (>= 0.9 mm) on a 0.95 mm base lattice; holes too small to cast are filled.
Palette: white bodies, blush upper wing eyes, lavender lower wing eyes, aqua as a rare accent.

Scale ladder (one motif, four sizes; k scales the scroll geometry, bars stay full width):
  XL  k 0.95, eyes 2.5 / 2.0, white marquise 8x4 body   (statement ring, pendant, tiara centre)
  L   k 0.80, eyes 2.0 / 1.8, white marquise 6x3 body   (cuff centre, bypass, tiara, drops)
  M   k 0.64, eyes 1.8 / 1.5, white marquise 5x2.5 body (stations, drops, bar)
  S   k 0.56, eye 1.5 upper only (the lower wing is an open scroll with a ball end), white 1.5 mm
      stone in a beaded body                             (stacker, studs, bangle, anklet, bypass)
The scroll's start radius is kept at least `mu` mm beyond the eye stone's radius, so each wing keeps an
open crescent of lace between its edge and the stone at every size.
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
    XL=dict(k=0.95, up=2.5, lo=2.0, body=('marquise', (8, 4)), mu=1.6),
    L=dict(k=0.80, up=2.0, lo=1.8, body=('marquise', (6, 3)), mu=2.6),
    M=dict(k=0.64, up=1.8, lo=1.5, body=('marquise', (5, 2.5)), mu=2.4),
    S=dict(k=0.56, up=1.5, lo=None, body=None, mu=2.5),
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
    fill = False if fill is None else fill
    parts, seats = [], []
    mu = P['mu']
    r0l = max(3.6 * k, (dl / 2 + mu) if dl else mu - 0.1)
    # (root, eye centre, r0, r_end, sweep, axis, stretch, stone d or None, colour)
    up = ((0.8 * k, 0.9 * k), (5.7 * k, 3.7 * k), max(4.3 * k, du / 2 + mu), du / 2 + 1.05, -310, 32, 1.2, du, up_col)
    lo = ((0.8 * k, -0.9 * k), (4.0 * k, -3.9 * k), r0l, (dl / 2 + 1.05) if dl else 0.35 * r0l, 305, -45, 1.12, dl, lo_col)
    zt = T8 - 0.12
    for side in (1, -1):
        f = (lambda Q: Q) if side > 0 else s08_mx
        lines, pads, polys = [], [], []
        for (root, c, r0, re, sw, axis, st, d, col) in (up, lo):
            ln = f(s08_scroll_wing(root, c, r0, re, sw, axis, st))
            lines.append(ln)
            polys.append(sg.Polygon(ln).buffer(0))
            if d:
                pads.append(sg.Point(side * c[0], c[1]).buffer(d / 2 + 0.68, 40))
                seats.append(dict(kind='bezel', d=d, pos=(side * c[0], c[1], T8 + 0.08), color=col))
        if fill:
            bars = so.unary_union([sg.LineString(l) for l in lines])
            region = so.unary_union(polys).buffer(-BAR / 2).difference(so.unary_union(pads))
            lines += s08_fill_scrolls(region, bars, rmin=0.8, rmax=1.5, hand=-side)
        rootpad = sg.Point(side * 0.6 * k, 0).buffer(max(1.0, 1.3 * k))
        lat = s08_lattice(lines, solids=pads + [rootpad])
        parts.append(plate(lat, T8, refine=None))
        parts.append(s08_wire(lines[:1], zt, ball=0))
        parts.append(s08_wire(lines[1:2], zt, ball=0 if dl else 0.62))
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
        # tapered body: thorax round under the head, narrowing to a rounded tail (no rectangular plate)
        spine = sg.MultiPolygon([sg.Point(0, bl * 0.3 + 0.1).buffer(bd[1] / 2 + 0.55, 40),
                                 sg.Point(0, -bl * 0.65 - 0.6 * k).buffer(0.8, 24)]).convex_hull
        parts.append(plate(spine, T8 + 0.1, refine=None))
        seats.append(dict(kind='prong', shape=shp, d=bd, pos=(0, -bl * 0.18, T8 + 0.1 + fz(bd[1]) - 0.3),
                          rot=90, color=body_col))
        hy = bl * 0.3 + 0.4 + 1.0
    else:
        # beaded body: a 1.5 mm white stone at the thorax and three tapering beads for the abdomen
        parts.append(plate(sg.MultiPolygon([sg.Point(0, 0.3).buffer(1.2, 32),
                                            sg.Point(0, -3.2 * k - 0.4).buffer(0.55, 20)]).convex_hull, T8, refine=None))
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


def knot(L, x, y, d=1.5, color='white'):
    """lace knot: a small bezel stone between two mirrored C-scrolls (the bow of the lace)."""
    ls = [s08_spiral((1.75, 0.35), 1.05, 0.45, 200, -300), s08_spiral((-1.75, 0.35), 1.05, 0.45, -20, 300)]
    pad = sg.Point(0, 0).buffer(d / 2 + 0.68, 40)
    lat = s08_lattice(ls, solids=[pad, sg.box(-1.6, -0.45, 1.6, 0.45)])
    m = union([plate(lat, T8, refine=None), s08_wire(ls, T8 - 0.12, ball=0.5)])
    L.put(m, [dict(kind='bezel', d=d, pos=(0, 0, T8 + 0.08), color=color)], x=x, y=y)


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


_BB = {}


def fly_bounds(size):
    """(xmin, ymin, xmax, ymax) of a lace_fly's metal."""
    if size not in _BB:
        b = lace_fly(size)[0].bounding_box()
        _BB[size] = (b[0], b[1], b[3], b[4])
    return _BB[size]


def rosette(L, r=5.6, d=5.0, color='blush', x=0.0, y=0.0):
    """filigree rosette: a round prong stone in a ring of C-scrolls inside a milgrain-edged rim."""
    pad = sg.Point(0, 0).buffer(d / 2 + 0.55, 48)
    rim = sg.Point(0, 0).buffer(r, 96).exterior
    region = sg.Point(0, 0).buffer(r - BAR / 2, 96).difference(pad)
    lines = s08_fill_scrolls(region, so.unary_union([rim, pad.exterior]), rmin=0.7, rmax=1.4, hand=1)
    if r < 4.5:
        # a small rosette has no room for free scrolls: tie the stone pad to the rim with six lace spokes,
        # each with a bead at the rim (otherwise the pad floats; s08-tiara failed on this)
        lines = []
        for i in range(6):
            a = math.radians(30 + 60 * i)
            lines.append([((d / 2 + 0.3) * math.cos(a), (d / 2 + 0.3) * math.sin(a)),
                          ((r - 0.2) * math.cos(a), (r - 0.2) * math.sin(a))])
    rim_l = list(rim.coords)
    lat = s08_lattice([rim_l] + lines, solids=[pad])
    zt = T8 - 0.12
    m = union([plate(lat, T8, refine=None), s08_wire([rim_l], zt, ball=0), s08_wire(lines, zt, ball=0.5),
               s08_milgrain(sg.Point(0, 0).buffer(r + 0.05).exterior, zt + 0.4, 0.36, 0.85)])
    L.put(m, [dict(kind='prong', d=d, pos=(0, 0, T8 + fz(d) - 0.35), color=color)], x=x, y=y)


@set_piece('s08-ring-rosette', 'Lace Rosette Cocktail Ring', 'ring', SET,
           'A 5 mm blush stone in claws at the heart of a round filigree rosette of C-scrolls with a milgrain rim; '
           'the lace of the butterfly wings worked as a cocktail ring.')
def build_s08_ring_rosette(size=6.0):
    return ring('s08-ring-rosette', lambda L: rosette(L), size, 'taper', w_top=3.0, t_top=1.7)


@set_piece('s08-ring-lace-band', 'Lace Half-Eternity Band', 'ring', SET,
           'A half band of vintage lace: milgrain-edged rails with alternating C-scrolls, a small white stone in every '
           'other cell.')
def build_s08_ring_lace_band(size=6.0):
    def lay(L):
        m, s = lace_strip(-10.5, 10.5, h=3.6, stones=2, stone_d=1.5, color='white')
        L.put(m, s)
    return ring('s08-ring-lace-band', lay, size, 'slim', w_bot=1.8, w_top=2.4, t_bot=1.5, t_top=1.5)


@set_piece('s08-ring-stacker', 'Little Lace Butterfly Stacker', 'ring', SET,
           'Dainty band with one small filigree butterfly: blush wing eyes, a white stone body, open scroll lower wings.')
def build_s08_ring_stacker(size=6.0):
    return ring('s08-ring-stacker', lambda L: fly(L, 'S'), size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s08-ring-bypass', 'Lace Butterflies Toi et Moi', 'ring', SET,
           'Open bypass ring whose two ends are filigree butterflies meeting across the finger, one blush, one aqua.')
def build_s08_ring_bypass(size=6.0):
    def end_a():
        m, s = lace_fly('S', 'blush', 'lavender')
        return m.rotate([0, 0, 90]), [dict(q, pos=_rot(q['pos'], 90), rot=q.get('rot', 0) + 90) for q in s]
    def end_b():
        m, s = lace_fly('S', 'aqua', 'lavender')
        return m.rotate([0, 0, -90]), [dict(q, pos=_rot(q['pos'], -90), rot=q.get('rot', 0) - 90) for q in s]
    return bypass('s08-ring-bypass', size, end_a, end_b, leaves=False, y_sep=3.4, color='white')


def _rot(p, deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return (c * p[0] - s * p[1], s * p[0] + c * p[1], p[2])


@set_piece('s08-ring-chevron', 'Lace Chevron Ring', 'ring', SET,
           'Two arms of C-scroll lace meet in a V at a 3 mm blush stone; a stacking partner for the butterflies.')
def build_s08_ring_chevron(size=6.0):
    def lay(L):
        for sgn in (1, -1):
            m, s = lace_strip(0, 8.6, h=3.0, stones=None)
            L.put(m, s, x=sgn * 1.2, y=0.6, rot=-16 if sgn > 0 else 196)
        pad = sg.Point(0, 0).buffer(2.3, 40)
        L.put(union([plate(pad, T8, refine=None), s08_milgrain(pad.buffer(-0.2).exterior, T8 - 0.1, 0.34, 0.8)]),
              [dict(kind='prong', d=3.0, pos=(0, 0, T8 + fz(3.0) - 0.35), color='blush')], y=-0.3)
    return ring('s08-ring-chevron', lay, size, 'slim', w_bot=1.7, w_top=2.0, t_bot=1.5, t_top=1.5)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s08-cuff-lace', 'Lace Butterfly Cuff', 'bracelet', SET,
           'Cuff trimmed in vintage C-scroll lace with white stones, a large filigree butterfly at the centre.')
def build_s08_cuff_lace(size=None):
    def lay(L):
        x0, y0, x1, y1 = fly_bounds('L')
        for sgn in (1, -1):
            m, s = lace_strip(0, 19.0, h=5.0, stones=2, stone_d=1.5, color='white')
            L.put(m, s, x=sgn * (x1 - 1.0) if sgn > 0 else -(x1 - 1.0) - 19.0)
        fly(L, 'L', y=-(y0 + y1) / 2)
    return cuff('s08-cuff-lace', lay, w=4.0, t=1.6)


@set_piece('s08-bangle-flutter', 'Lace Butterfly Bangle', 'bracelet', SET,
           'Slim closed bangle with eight little filigree butterflies flying round it.')
def build_s08_bangle_flutter(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            fly(L, 'S', x, 0, 0, up_col='blush' if i % 2 else 'aqua')
    return bangle('s08-bangle-flutter', lay, w=2.6, t=1.6)


@set_piece('s08-chain-bracelet', 'Lace Butterfly Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one filigree butterfly station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s08_chain_bracelet(size=None):
    return station('s08-chain-bracelet', 'bracelet', lambda L: fly(L, 'M'))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s08-pendant', 'Lace Butterfly Pendant', 'necklace', SET,
           'Large filigree butterfly pendant with milgrain-edged scroll wings, on an 18 in chain.', bom=BOM['necklace18'])
def build_s08_pendant(size=None):
    return pendant('s08-pendant', lambda L: fly(L, 'XL'))


@set_piece('s08-station-necklace', 'Lace Butterfly Bar Necklace', 'necklace', SET,
           'A bar of vintage lace with white stones and a filigree butterfly at its centre, on a 16 in chain.',
           bom=BOM['necklace16'])
def build_s08_station_necklace(size=None):
    def lay(L):
        x0, y0, x1, y1 = fly_bounds('M')
        for sgn in (1, -1):
            m, s = lace_strip(0, 8.0, h=3.2, stones=2, stone_d=1.5)
            L.put(m, s, x=(x1 - 0.8) if sgn > 0 else -(x1 - 0.8) - 8.0, y=-0.6)
        fly(L, 'M')
    return station('s08-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s08-studs', 'Little Lace Butterfly Studs', 'earrings', SET,
           'Small filigree butterfly studs (pair): blush wing eyes, a white stone body, open scroll lower wings.', bom=BOM['stud'], qty=2)
def build_s08_studs(size=None):
    return earring('s08-studs', lambda L: fly(L, 'S'), 'stud')


@set_piece('s08-drops', 'Lace Butterfly Drops', 'earrings', SET,
           'Filigree butterflies hanging from a little lace knot (a white stone between two C-scrolls), pair, on ear wires.',
           bom=BOM['drop'], qty=2)
def build_s08_drops(size=None):
    def lay(L):
        fly(L, 'M')
        x0, y0, x1, y1 = fly_bounds('M')
        knot(L, 0, y1 + 0.6)
    return earring('s08-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s08-anklet', 'Lace Butterfly Anklet', 'anklet', SET,
           'Anklet chain with a small filigree butterfly station between two C-scrolls (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s08_anklet(size=None):
    def lay(L):
        fly(L, 'S', up_col='aqua')
        x0, y0, x1, y1 = fly_bounds('S')
        curl(L, x1 + 0.6, 0.0, 1.3, 180, -320)
        curl(L, x0 - 0.6, 0.0, 1.3, 0, 320)
    return station('s08-anklet', 'anklet', lay)


@set_piece('s08-tiara', 'Lace Butterfly Tiara', 'tiara', SET,
           'A band of vintage C-scroll lace with white stones; filigree butterflies rise from it, the three middle ones '
           'perched on lace rosettes so the outline peaks at a large butterfly; for a stock tiara band.', bom=BOM['tiara'])
def build_s08_tiara(size=None):
    def lay(L):
        top = 6.4
        m, s = lace_strip(-62, 62, h=4.4, stones=4, stone_d=1.5)
        L.put(m, s, y=top - 2.2)
        # rosettes lift the centre and the two L butterflies, so the outline peaks at the middle
        for x, r, d, sz in ((0, 5.2, 4.0, 'XL'), (-19.5, 3.7, 2.5, 'L'), (19.5, 3.7, 2.5, 'L')):
            rosette(L, r, d, 'blush' if sz == 'XL' else 'lavender', x, top + r - 1.0)
            x0, y0, x1, y1 = fly_bounds(sz)
            fly(L, sz, x, top + 2 * r - 2.4 - y0)
        for sz, xs in (('M', (-36.5, 36.5)), ('S', (-51.5, 51.5))):
            x0, y0, x1, y1 = fly_bounds(sz)
            for x in xs:
                fly(L, sz, x, top - 0.9 - y0, up_col='aqua' if sz == 'M' else 'blush')
    return tiara('s08-tiara', lay)
