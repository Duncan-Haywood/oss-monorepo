"""Set s10, "Coquette Bows": soft puffed ribbon bows.

Theme: a ribbon bow with two puffed loops, a domed knot holding a stone, swallow-notched tails and a
milgrain (beaded) edge all round. Blush, pink and white stones.
One bow family at a ladder of scales, so every piece reads as the same ribbon:
  XL  loops 8.2 mm, opened loops lined with 1.5 mm stones, 5 mm heart knot   (statement, pendant, tiara centre)
  L   loops 6.4 mm, opened loops lined with 1.5 mm stones, 3.5 mm round knot (cuff centre, drops, tiara)
  M   loops 5.0 mm, solid loops each with a 2 mm stone, 2.5 mm knot         (bands, studs, stations)
  S   loops 3.6 mm, solid loops each with a 1.5 mm stone, 2 mm knot         (stackers, eternity, anklet)
The loops are puffed: a smooth height field per bow, applied with the piece's own warp so the stone
seats follow the curved surface (PuffLayout below).
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import contextlib
import math

import numpy as np
import shapely.affinity as sa
import shapely.geometry as sg
import shapely.ops as so

import pieces
from pieces import *  # noqa: F401,F403

SET = 's10'
THEME = 'Coquette Bows'

# Lx, W (loop length / width), t (ribbon plate), lined, Win (slot width), knot_d, loop_d, tail L, tail W, puff
BOWS = dict(
    XL=dict(Lx=8.2, W=7.4, t=1.3, lined=True, Win=1.5, knot=5.0, loop_d=1.5, tail=(8.0, 3.4), puff=1.15),
    L=dict(Lx=6.4, W=6.0, t=1.2, lined=True, Win=1.1, knot=3.5, loop_d=1.5, tail=(6.0, 2.6), puff=0.9),
    M=dict(Lx=5.0, W=4.5, t=1.1, lined=False, Win=0, knot=2.5, loop_d=2.0, tail=(4.2, 2.0), puff=0.7),
    S=dict(Lx=3.6, W=3.3, t=1.15, lined=False, Win=0, knot=2.0, loop_d=1.5, tail=(3.0, 1.6), puff=0.5),
)
LOOP_TILT = 9.0  # loops rise a little from the knot


def _knot_r(d):
    return 0.45 * d + 0.5


def _tail(L, W, ang):
    """ribbon tail hanging from the knot toward -y with a swallow notch; ang = splay from -y (deg)."""
    t = petal_outline(L, W, a=0.25, b=0.08, base=0.0, notch=0.3 * W)
    t = t.buffer(-0.42, join_style=1).buffer(0.42, join_style=1)  # open: no point narrower than ~0.85 mm
    t = t.buffer(0.2, join_style=1).buffer(-0.2, join_style=1)
    if t.geom_type != 'Polygon':
        t = max(t.geoms, key=lambda g: g.area)
    return sa.rotate(t, -90 + ang, origin=(0, 0))


def _milgrain(shape, t, bead_r=0.3, pitch=0.68, inset=0.3):
    parts = []
    polys = list(shape.geoms) if hasattr(shape, 'geoms') else [shape]
    for g in polys:
        ring_ = sg.Polygon(g.exterior).buffer(-inset, join_style=1)
        if ring_.is_empty:
            continue
        if ring_.geom_type != 'Polygon':
            ring_ = max(ring_.geoms, key=lambda q: q.area)
        ring_ = ring_.exterior
        n = max(6, int(ring_.length // pitch))
        for i in range(n):
            p = ring_.interpolate(ring_.length * i / n)
            parts.append(M.sphere(bead_r, 10).scale([1, 1, 0.8]).translate([p.x, p.y, t - 0.02]))
    return parts


def bow_parts(size='M', knot='pink', loops=('blush', 'pink'), tails=True, tail_splay=24, tail_len=1.0,
              tail_stones=None, knot_shape=None, milgrain=True):
    """flat bow in its own frame (knot at the origin, loops along +-x, tails toward -y).
    Returns metal, seats, puff spec (Lx, A, k0)."""
    b = BOWS[size]
    Lx, W, t, d = b['Lx'], b['W'], b['t'], b['loop_d']
    kd = b['knot']
    kr = _knot_r(kd)
    shapes, seats = [], []
    for sgn in (-1, 1):
        outer = petal_outline(Lx, W, a=0.5, b=0.28, base=0.0)
        outer = sa.rotate(sa.scale(outer, sgn, 1, origin=(0, 0)), sgn * LOOP_TILT, origin=(0, 0))
        if b['lined']:
            inner = petal_outline(Lx - 2.6, b['Win'], a=0.55, b=0.35, base=kr + 0.4)
            inner = sa.rotate(sa.scale(inner, sgn, 1, origin=(0, 0)), sgn * LOOP_TILT, origin=(0, 0))
            shapes.append(outer.difference(inner))
            path = outer.buffer(-(d / 2 + 0.62), join_style=1).exterior
            n = int(path.length // (d + 0.42))
            for i in range(n):
                p = path.interpolate(i * path.length / n)
                if abs(p.x) < kr + d / 2 + 0.3 or inner.distance(p) < d / 2 + 0.3:
                    continue
                u = min(1.0, abs(p.x) / Lx)
                seats.append(dict(kind='flush', d=d, pos=(p.x, p.y, t - 0.1), color=loops[0] if u < 0.6 else loops[1]))
        else:
            shapes.append(outer)
            u = kr + 0.5 * (Lx - kr) + 0.2
            c = sa.rotate(sg.Point(sgn * u, 0.0), sgn * LOOP_TILT, origin=(0, 0))
            seats.append(dict(kind='flush', d=d, pos=(c.x, c.y, t - 0.1), color=loops[1]))
    if tails:
        TL, TW = b['tail']
        TL *= tail_len
        for sgn in (-1, 1):
            shapes.append(_tail(TL, TW, sgn * tail_splay))
            if tail_stones:
                ang = math.radians(-90 + sgn * tail_splay)
                for r in tail_stones:
                    seats.append(dict(kind='flush', d=d, pos=(r * math.cos(ang), r * math.sin(ang), t - 0.1),
                                      color=loops[0]))
    rib = so.unary_union(shapes)
    metal = [plate(rib, t, refine=None)]
    if milgrain:
        metal += _milgrain(rib, t)
    # knot: a domed oval wrap over the centre
    metal.append(M.sphere(1.0, 40).scale([kr, kr * 1.12, 1.0]).translate([0, 0, t - 0.1]))
    if knot_shape == 'heart' or (knot_shape is None and size == 'XL'):
        hd = 5.0 if kd >= 5 else 4.0  # stocked heart sizes only (4, 5, 6, 8)
        seats.append(dict(kind='prong', shape='heart', d=(hd, hd), pos=(0, 0, t + 0.43 * hd + 0.55), rot=-90, color=knot))
    else:
        seats.append(dict(kind='bezel', d=kd, pos=(0, 0, t + 0.43 * kd + 0.3), color=knot))
    return union(metal), seats, (Lx, b['puff'], kr * 0.8)


def _puff_one(P, cx, cy, rot, Lx, A, k0):
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    dx, dy = P[:, 0] - cx, P[:, 1] - cy
    u = c * dx + s * dy
    v = -s * dx + c * dy
    r = np.clip((np.abs(u) - k0) / (Lx - k0), 0, 1)
    w = smoothstep(-0.35 * Lx, 0.05 * Lx, v) * (1 - smoothstep(0.75 * Lx, 1.05 * Lx, v))
    return A * np.sin(np.pi * r) * w


def puff_field(bows):
    def f(P):
        P = np.array(P, float)
        if bows:
            dz = np.zeros(len(P))
            for spec in bows:
                dz = np.maximum(dz, _puff_one(P, *spec))
            P[:, 2] += dz
        return P
    return f


def bow(L, size='M', x=0.0, y=0.0, rot=0.0, scale=1.0, **kw):
    """place a bow and register its puff on the layout."""
    m, s, (Lx, A, k0) = bow_parts(size, **kw)
    L.put(m, s, x=x, y=y, rot=rot, scale=scale)
    L.__dict__.setdefault('bows', []).append((x, y, rot, Lx * scale, A * scale, k0 * scale))


class PuffLayout(Layout):
    def apply(self, piece, f, refine=0.5):
        bows = getattr(self, 'bows', [])
        if bows:
            f = chain(puff_field(bows), f)
            refine = refine or 0.45
        super().apply(piece, f, refine)


@contextlib.contextmanager
def _puffed():
    """the pieces builders create their Layout from pieces.Layout; swap in PuffLayout for one build."""
    old = pieces.Layout
    pieces.Layout = PuffLayout
    try:
        yield
    finally:
        pieces.Layout = old


def puffed_bow_end(size, **kw):
    """bow already puffed in its own frame (for the bypass ends, which use designs.bypass)."""
    m, s, (Lx, A, k0) = bow_parts(size, **kw)
    f = puff_field([(0, 0, 0, Lx, A, k0)])
    m = m.refine_to_length(0.4).warp_batch(lambda P: f(np.asarray(P)))
    s2 = []
    for st in s:
        q = dict(st)
        x, y, z = q['pos']
        q['pos'] = (x, y, z + float(f(np.array([[x, y, 0.0]]))[0, 2]))
        s2.append(q)
    return m, s2


# ------------------------------------------------------------------ rings (6)

@set_piece('s10-ring-statement', 'Coquette Statement Bow Ring', 'ring', SET,
           'A big puffed ribbon bow, its opened loops lined with blush and pink stones, a white heart in the knot '
           'and notched tails, edged in milgrain.')
def build_s10_ring_statement(size=6.0):
    def lay(L):
        bow(L, 'XL', 0, 0.8, knot='white', tail_stones=(3.2, 5.0))
    with _puffed():
        return ring('s10-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s10-ring-cocktail', 'Coquette Pear-Tail Cocktail Ring', 'ring', SET,
           'A puffed bow with a pink heart knot whose ribbon tails end in two blush pear stones.')
def build_s10_ring_cocktail(size=6.0):
    def lay(L):
        bow(L, 'L', 0, 1.6, knot='pink', knot_shape='heart', tails=False, loops=('white', 'blush'))
        for sgn in (-1, 1):
            a = math.radians(-90 + sgn * 26)
            L.put(capsule_chain([[2.0 * math.cos(a), 1.6 + 2.0 * math.sin(a), 0.6],
                                 [4.6 * math.cos(a), 1.6 + 4.6 * math.sin(a), 0.6]], 0.6, 12))
            L.seats.append(dict(kind='prong', shape='pear', d=(6, 4), color='blush',
                                pos=(6.9 * math.cos(a), 1.6 + 6.9 * math.sin(a), 0.6 + 0.43 * 4 + 0.4),
                                rot=-90 + sgn * 26 + 180))
    with _puffed():
        return ring('s10-ring-cocktail', lay, size, 'taper', w_top=3.0)


@set_piece('s10-ring-half-eternity', 'Coquette Bow Half-Eternity Band', 'ring', SET,
           'Five little bows across the top of a slim band, knots alternating pink and white.')
def build_s10_ring_half_eternity(size=6.0):
    def lay(L):
        for i, x in enumerate((-15.2, -7.6, 0.0, 7.6, 15.2)):
            bow(L, 'S', x, 0.6, knot='pink' if i % 2 == 0 else 'white', loops=('blush', 'blush' if i % 2 else 'pink'),
                tail_len=0.9)
    with _puffed():
        return ring('s10-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.5, t_top=1.5)


@set_piece('s10-ring-stacker', 'Coquette Bow Stacker', 'ring', SET,
           'Dainty stacking band with one little puffed bow and a pink knot.')
def build_s10_ring_stacker(size=6.0):
    def lay(L):
        bow(L, 'S', 0, 0.6, knot='pink')
    with _puffed():
        return ring('s10-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s10-ring-bypass', 'Coquette Bow Bypass Ring', 'ring', SET,
           'Open bypass ring: a puffed bow on one end, a pink heart stone on the other.')
def build_s10_ring_bypass(size=6.0):
    def end_a():
        return puffed_bow_end('L', knot='white', tail_len=0.75)

    def end_b():
        Lb = Layout()
        Lb.put(M.sphere(1.0, 32).scale([2.2, 2.2, 1.0]).translate([0, 0, 0.6]))
        Lb.seats.append(dict(kind='prong', shape='heart', d=(5, 5), pos=(0, 0, 1.2 + 0.43 * 5 + 0.3), rot=-90,
                             color='pink'))
        return union(Lb.parts), Lb.seats
    return bypass('s10-ring-bypass', size, end_a, end_b, leaves=False, color='white')


@set_piece('s10-ring-toi-et-moi', 'Coquette Toi et Moi Ring', 'ring', SET,
           'Two heart stones, pink and white, tied together by a little puffed bow.')
def build_s10_ring_toi_et_moi(size=6.0):
    def lay(L):
        bow(L, 'S', 0, -2.6, knot='blush', loops=('blush', 'pink'), tail_len=0.8)
        for x, col, r in ((-4.0, 'pink', -100), (4.0, 'white', -80)):
            L.put(M.sphere(1.0, 32).scale([2.0, 2.0, 0.9]).translate([x, 1.0, 0.5]))
            L.put(capsule_chain([[0, -2.0, 0.6], [x * 0.85, 0.4, 0.6]], 0.55, 10))
            L.seats.append(dict(kind='prong', shape='heart', d=(5, 5), pos=(x, 1.0, 1.0 + 0.43 * 5 + 0.3), rot=r,
                                color=col))
    with _puffed():
        return ring('s10-ring-toi-et-moi', lay, size, 'split', gap_top=3.0)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s10-cuff-bow-parade', 'Coquette Bow Parade Cuff', 'bracelet', SET,
           'Slim cuff with seven puffed bows graduating out from a stone-lined centre bow with a pink knot.')
def build_s10_cuff_bow_parade(size=None):
    def lay(L):
        for x, s, k in ((-32.5, 'S', 'white'), (-23.0, 'M', 'pink'), (-12.6, 'M', 'white'), (0.0, 'L', 'pink'),
                        (12.6, 'M', 'white'), (23.0, 'M', 'pink'), (32.5, 'S', 'white')):
            bow(L, s, x, 0.9 if s != 'S' else 0.6, knot=k, loops=('blush', 'pink' if k == 'white' else 'blush'))
    with _puffed():
        return cuff('s10-cuff-bow-parade', lay, w=3.4, t=1.8)


@set_piece('s10-bangle-bows', 'Coquette Bow Bangle', 'bracelet', SET,
           'Slim closed bangle with eight puffed bows spaced round it, knots alternating pink and white.')
def build_s10_bangle_bows(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n = 8
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            bow(L, 'M', x, 0.8, knot='pink' if i % 2 else 'white', loops=('blush', 'pink' if i % 2 else 'blush'),
                tail_len=0.85)
    with _puffed():
        return bangle('s10-bangle-bows', lay, w=2.6, t=1.6)


@set_piece('s10-chain-bracelet', 'Coquette Bow Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a single puffed bow station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s10_chain_bracelet(size=None):
    with _puffed():
        return station('s10-chain-bracelet', 'bracelet', lambda L: bow(L, 'M', 0, 1.0, knot='pink'))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s10-pendant', 'Coquette Bow Pendant', 'necklace', SET,
           'Big puffed bow pendant with stone-lined loops and tails and a white heart knot, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s10_pendant(size=None):
    with _puffed():
        return pendant('s10-pendant', lambda L: bow(L, 'XL', knot='white', tail_stones=(3.2, 5.0)))


@set_piece('s10-station-necklace', 'Coquette Bow Station Necklace', 'necklace', SET,
           'Three bows in a row, a medium bow between two little ones, on a 16 in chain.', bom=BOM['necklace16'])
def build_s10_station_necklace(size=None):
    def lay(L):
        bow(L, 'S', -8.4, 0.4, knot='white', tail_len=0.8)
        bow(L, 'M', 0, 0.6, knot='pink')
        bow(L, 'S', 8.4, 0.4, knot='white', tail_len=0.8)
    with _puffed():
        return station('s10-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s10-studs', 'Coquette Bow Studs', 'earrings', SET, 'Puffed bow studs (pair) with pink knots.',
           bom=BOM['stud'], qty=2)
def build_s10_studs(size=None):
    with _puffed():
        return earring('s10-studs', lambda L: bow(L, 'M', knot='pink', tail_len=0.9), 'stud')


@set_piece('s10-drops', 'Coquette Bow Drops', 'earrings', SET,
           'Stone-lined bows with long notched tails (pair) on ear wires.', bom=BOM['drop'], qty=2)
def build_s10_drops(size=None):
    with _puffed():
        return earring('s10-drops', lambda L: bow(L, 'L', knot='pink', tail_len=1.35, tail_splay=16,
                                                  tail_stones=(3.0, 4.9)), 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s10-anklet', 'Coquette Bow Anklet', 'anklet', SET,
           'Anklet chain with a puffed bow station (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s10_anklet(size=None):
    with _puffed():
        return station('s10-anklet', 'anklet', lambda L: bow(L, 'M', 0, 0.8, knot='pink', loops=('blush', 'blush'), tail_len=0.85))


@set_piece('s10-tiara', 'Coquette Bow Tiara', 'tiara', SET,
           'A swag of ribbon garland rising to a big stone-lined bow with a white heart knot, little bows along it, '
           'for a stock tiara band.', bom=BOM['tiara'])
def build_s10_tiara(size=None):
    spec = [(0, 'XL', 21.0, 'white'), (-19, 'L', 15.5, 'pink'), (19, 'L', 15.5, 'pink'),
            (-35, 'M', 11.0, 'white'), (35, 'M', 11.0, 'white'), (-48.5, 'S', 7.6, 'pink'), (48.5, 'S', 7.6, 'pink'),
            (-59.5, 'S', 5.4, 'white'), (59.5, 'S', 5.4, 'white')]

    def lay(L):
        for x, s, h, k in spec:
            bow(L, s, x, h, knot=k, tail_stones=(3.2, 5.0) if s == 'XL' else None)
            L.put(capsule_chain([[x, 1.0, 0.55], [x, h - 1.0, 0.55]], 0.6, 10))
        # ribbon swag between the knots, dipping between bows
        knots = sorted((x, h) for x, _, h, _ in spec)
        pts = []
        for (x0, h0), (x1, h1) in zip(knots, knots[1:]):
            xm, hm = (x0 + x1) / 2, min(h0, h1) - 2.6
            pts += [[x0, h0, 0.55], [(x0 + xm) / 2, (h0 + hm) / 2 - 0.5, 0.55], [xm, hm, 0.55]]
            L.put(M.cylinder(1.1, 1.5, 1.5, 32).translate([xm, hm, 0.0]))
            L.seats.append(dict(kind='cup', d=2.0, pos=(xm, hm, 1.1 + 0.2), color='blush'))
            pts += [[(xm + x1) / 2, (hm + h1) / 2 - 0.5, 0.55]]
        pts.append([knots[-1][0], knots[-1][1], 0.55])
        L.put(capsule_chain(pts, 0.55, 10))
    with _puffed():
        return tiara('s10-tiara', lay)
