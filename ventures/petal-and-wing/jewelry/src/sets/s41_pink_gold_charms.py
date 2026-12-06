"""Set s41, "Pink & Gold Charms": a charm line of small puffed cast charms, each with a pink stone.

Theme: six original charm motifs, all drawn in this file (no branded charm system, no threaded-bead
format, no brand shapes): a puffed heart, a ribbon bow, a five-petal flower, a butterfly, a heart-bow
key and a little three-tower castle. Every charm is a pillowy (puffed) plate with a bezel- or bead-set
pink stone and a round jump-ring loop at its top, so on the chain pieces the charms hang from a cast
bar by their own loops, and on the rings and bangles the loop stays as the family signature.
Designed for 14k vermeil: pink, blush and a little white.
One charm family at a ladder of scales (charm height, stone):
  (the castle takes one stone size down, so its tower and roof still show)
  XL  11.0 mm, 4 mm stone     (statement ring, pendant, tiara centre)
  L    8.4 mm, 3 mm stone     (cluster, cuff, drops, tiara)
  M    6.4 mm, 2 mm stone     (bands, studs, stations, bangle)
  S    4.8 mm, 1.5 mm stone   (stackers, half eternity, anklet, tiara ends)
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import math

import numpy as np
import shapely
import shapely.affinity as sa
import shapely.geometry as sg
import shapely.ops as so

from pieces import *  # noqa: F401,F403

SET = 's41'
THEME = 'Pink & Gold Charms'

# H (charm height), stone d, plate t, puff (extra height at the middle), loop major / minor radius
SCALE = dict(
    XL=dict(H=11.0, d=4.0, t=1.15, puff=0.75, lr=1.25, lw=0.5),
    L=dict(H=8.4, d=3.0, t=1.05, puff=0.6, lr=1.1, lw=0.46),
    M=dict(H=6.4, d=2.0, t=1.0, puff=0.45, lr=0.98, lw=0.44),
    S=dict(H=4.8, d=1.5, t=0.95, puff=0.35, lr=0.9, lw=0.42),
)
PUFF = dict(castle=0.3, key=0.5)  # architecture stays crisp: only a soft dome on the stone
KINDS = ('heart', 'bow', 'flower', 'butterfly', 'key', 'castle')


def _clean(g, r=0.42):
    """open then close: no neck under ~0.85 mm, keep the biggest piece."""
    g = g.buffer(-r, join_style=1).buffer(r, join_style=1)
    g = g.buffer(0.15, join_style=1).buffer(-0.15, join_style=1)
    if g.geom_type != 'Polygon':
        g = max(g.geoms, key=lambda q: q.area)
    return g


# ------------------------------------------------------------------ 2D outlines (centred on the stone)
# each returns (outline polygon, stone (x, y), top y for the loop)

def _heart2d(H):
    h = heart(H * 1.08)
    b = h.bounds
    h = sa.translate(h, 0, -(b[1] + b[3]) / 2 + 0.05 * H)
    return h, (0.0, 0.1 * H), h.bounds[3] - 0.12 * H


def _bow2d(H):
    W = H * 1.3
    lobe = petal_outline(W * 0.5, H * 0.62, a=0.5, b=0.3, base=0.0)
    parts = []
    for sgn in (-1, 1):
        lp = sa.scale(lobe, sgn, 1, origin=(0, 0))
        parts.append(sa.rotate(lp, sgn * 8, origin=(0, 0)))
        tail = petal_outline(H * 0.62, H * 0.3, a=0.3, b=0.1, base=0.0, notch=0.1 * H)
        parts.append(sa.rotate(tail, -90 - sgn * 24, origin=(0, 0)))
    parts.append(sg.Point(0, 0).buffer(0.26 * H, 32))
    g = so.unary_union(parts)
    if H >= 8.0:  # open the loops: ribbon about 1.1 mm wide round a slot
        inner = petal_outline(W * 0.5 - 0.26 * H - 1.7, H * 0.62 - 2.6, a=0.5, b=0.35, base=0.0)
        for sgn in (-1, 1):
            g = g.difference(sa.rotate(sa.scale(sa.translate(inner, 0.26 * H + 0.55, 0), sgn, 1, origin=(0, 0)),
                                       sgn * 8, origin=(0, 0)))
    g = _clean(g)
    return g, (0.0, 0.0), g.bounds[3] - 0.05 * H


def _flower2d(H):
    R = H * 0.27
    rp = H * 0.25
    parts = [sg.Point(R * math.cos(math.radians(90 + 72 * i)), R * math.sin(math.radians(90 + 72 * i))).buffer(rp, 32)
             for i in range(5)]
    parts.append(sg.Point(0, 0).buffer(R, 32))
    g = so.unary_union(parts)
    g = _clean(g, 0.3)
    return g, (0.0, 0.0), g.bounds[3] - 0.06 * H


def _butterfly2d(H):
    """four wings drawn apart (a notch at each side), a slim body and two knobbed antennae."""
    UP = [(0.06, 0.02), (0.1, 0.26), (0.26, 0.46), (0.5, 0.5), (0.62, 0.36), (0.56, 0.12), (0.4, 0.02)]
    LO = [(0.06, -0.06), (0.4, -0.1), (0.46, -0.26), (0.36, -0.44), (0.18, -0.46), (0.08, -0.3)]
    r = 0.1 * H
    parts, holes = [], []
    for sgn in (-1, 1):
        for poly in (UP, LO):
            q = sg.Polygon([(sgn * x * H, y * H) for x, y in poly])
            parts.append(q.buffer(-r, join_style=1).buffer(r, join_style=1))
        if H >= 8.0:  # a pierced spot in each upper wing
            holes.append(sg.Point(sgn * 0.38 * H, 0.3 * H).buffer(0.075 * H, 24))
        a0, a1, a2 = (sgn * 0.02 * H, 0.22 * H), (sgn * 0.05 * H, 0.42 * H), (sgn * 0.12 * H, 0.52 * H)
        parts.append(sg.LineString([a0, a1, a2]).buffer(0.45, cap_style=1))
        parts.append(sg.Point(*a2).buffer(0.6, 16))
    parts.append(sg.LineString([(0, -0.4 * H), (0, 0.24 * H)]).buffer(0.09 * H + 0.2, cap_style=1))
    g = so.unary_union(parts).difference(so.unary_union(holes) if holes else sg.Polygon())
    g = _clean(g, 0.3)
    return g, (0.0, -0.02 * H), 0.52 * H + 0.3


def _key2d(H):
    """slender heart-bow key, standing up: heart bow (holds the stone) at the top, shaft, two bits."""
    hb = heart(H * 0.62)
    bb = hb.bounds
    hb = sa.translate(hb, 0, -(bb[1] + bb[3]) / 2)
    sw = max(0.95, 0.15 * H)  # shaft width
    shaft = sg.box(-sw / 2, -1.05 * H, sw / 2, -0.1 * H)
    bit1 = sg.box(0, -1.05 * H, 0.32 * H, -1.05 * H + 0.17 * H)
    bit2 = sg.box(0, -0.8 * H, 0.24 * H, -0.8 * H + 0.15 * H)
    collar = sg.box(-0.17 * H, -0.36 * H, 0.17 * H, -0.36 * H + 0.12 * H)
    g = so.unary_union([hb, shaft, bit1.buffer(0.1), bit2.buffer(0.1), collar.buffer(0.08)])
    g = _clean(g, 0.3)
    # re-centre so the charm's middle is at the origin (the stone sits high in the bow)
    b = g.bounds
    dy = -(b[1] + b[3]) / 2
    g = sa.translate(g, 0, dy)
    return g, (0.0, 0.05 * H + dy), g.bounds[3] - 0.08 * H


def _castle2d(H):
    """three towers: the middle one tallest with a pointed roof, crenellated sides, arched door."""
    W = H * 1.05
    base = sg.box(-W * 0.36, -H * 0.5, W * 0.36, H * 0.1)
    tw = W * 0.24
    side = []
    for sgn in (-1, 1):
        cx = sgn * (W * 0.5 - tw / 2)
        t = sg.box(cx - tw / 2, -H * 0.5, cx + tw / 2, H * 0.18)
        # two merlons on top
        m1 = sg.box(cx - tw / 2, H * 0.18, cx - tw / 2 + tw * 0.38, H * 0.3)
        m2 = sg.box(cx + tw / 2 - tw * 0.38, H * 0.18, cx + tw / 2, H * 0.3)
        side += [t, m1, m2]
    mw = W * 0.42
    mid = sg.box(-mw / 2, -H * 0.1, mw / 2, H * 0.22)
    roof = sg.Polygon([(-mw / 2 - 0.05 * H, H * 0.2), (mw / 2 + 0.05 * H, H * 0.2), (0, H * 0.52)])
    g = so.unary_union([base, mid, roof] + side)
    door = sg.box(-0.09 * H, -H * 0.5 - 1, 0.09 * H, -H * 0.36).union(sg.Point(0, -H * 0.36).buffer(0.09 * H, 24))
    if H >= 6.0:
        g = g.difference(door)
    g = _clean(g, 0.3)
    return g, (0.0, 0.03 * H), H * 0.52 - 0.06 * H


OUTLINES = dict(heart=_heart2d, bow=_bow2d, flower=_flower2d, butterfly=_butterfly2d, key=_key2d, castle=_castle2d)


# ------------------------------------------------------------------ 3D charm

def _puffed(g, t, puff, soft=None):
    """plate of outline g, thickness t, top raised by `puff` towards the middle (pillow), base flat."""
    m = plate(g, t, refine=None).refine_to_length(0.3)
    soft = soft or max(1.0, 0.45 * math.sqrt(g.area / math.pi))
    ring_ = g.boundary

    def f(P):
        P = P.copy()
        dist = shapely.distance(shapely.points(P[:, 0], P[:, 1]), ring_)
        k = np.clip(dist / soft, 0, 1)
        k = np.sin(k * np.pi / 2)
        P[:, 2] = P[:, 2] + puff * k * np.clip(P[:, 2] / t, 0, 1)
        return P
    return m.warp_batch(f)


def charm_parts(kind, size='M', color='pink', loop=True, loop_axis='z', stone=True, extra_seats=()):
    """one charm in its own frame (stone at the origin side, loop at +y). Returns (metal, seats, loop_top_y)."""
    s = SCALE[size]
    g, (sx, sy), ytop = OUTLINES[kind](s['H'])
    puff = s['puff'] * PUFF.get(kind, 1.0)
    metal = [_puffed(g, s['t'], puff)]
    seats = []
    d = s['d']
    if kind == 'castle':
        d = {4.0: 3.5, 3.0: 2.5}.get(d, d)
    if stone:
        surf = s['t'] + puff
        seats.append(dict(kind='bezel', d=d, pos=(sx, sy, surf + 0.12 * d + 0.05), color=color))
    for (kx, ky, kd, kc) in extra_seats:
        seats.append(dict(kind='bezel', d=kd, pos=(kx, ky, s['t'] + 0.5 * puff + 0.12 * kd + 0.05), color=kc))
    top = ytop
    if loop:
        lr, lw = s['lr'], s['lw']
        cy = ytop + lr - lw * 0.6
        if loop_axis == 'z':
            metal.append(jump_loop(0, cy, lw, lr, lw))
        else:  # standing loop, hole along x (hangs flat against the skin from a bar)
            metal.append(jump_loop(0, cy, lw + 0.05, lr, lw, axis='y'))
        top = cy + lr
    return union(metal), seats, top


def charm(L, kind, size='M', x=0.0, y=0.0, rot=0.0, color='pink', loop=True, **kw):
    m, seats, top = charm_parts(kind, size, color, loop, **kw)
    L.put(m, seats, x=x, y=y, rot=rot)
    return top


def hang(L, kinds, xs, bar_y=0.0, sizes='M', colors=None, bar_r=0.55, drop=0.0):
    """charms hanging from a cast bar at y = bar_y by their own loops (loops overlap the bar)."""
    if isinstance(sizes, str):
        sizes = [sizes] * len(kinds)
    colors = colors or ['pink'] * len(kinds)
    for k, x, s, c in zip(kinds, xs, sizes, colors):
        m, seats, top = charm_parts(k, s, c, True)
        lr = SCALE[s]['lr']
        y = bar_y - top + lr * 0.55 - drop
        L.put(m, seats, x=x, y=y)
    L.put(capsule_chain([[min(xs) - 1.0, bar_y, bar_r], [max(xs) + 1.0, bar_y, bar_r]], bar_r, 12))


# ------------------------------------------------------------------ rings (6)

@set_piece('s41-ring-heart-charm', 'Pink Heart Charm Ring', 'ring', SET,
           'Statement ring: a big puffed heart charm with a 4 mm pink stone, its loop on top, small bows on the shoulders.')
def build_s41_ring_heart_charm(size=6.0):
    def lay(L):
        charm(L, 'heart', 'XL', 0, -0.9)
        charm(L, 'bow', 'S', 8.4, -0.3, -90, 'blush', loop=False)
        charm(L, 'bow', 'S', -8.4, -0.3, 90, 'blush', loop=False)
    return ring('s41-ring-heart-charm', lay, size, 'taper', w_top=3.0)


@set_piece('s41-ring-charm-cluster', 'Charm Cluster Ring', 'ring', SET,
           'Cluster of three charms on a split shank: a puffed heart between a flower and a butterfly.')
def build_s41_ring_charm_cluster(size=6.0):
    def lay(L):
        charm(L, 'flower', 'M', -6.4, -0.6, 14, 'blush', loop=False)
        charm(L, 'butterfly', 'M', 6.6, -0.6, -12, 'blush', loop=False)
        charm(L, 'heart', 'L', 0, -0.7)
    return ring('s41-ring-charm-cluster', lay, size, 'split', gap_top=4.0)


@set_piece('s41-ring-half-eternity', 'Charm Half Eternity Band', 'ring', SET,
           'Half eternity of seven little charms (hearts, flowers and bows) side by side, pink and blush.')
def build_s41_ring_half_eternity(size=6.0):
    def lay(L):
        seq = ['heart', 'flower', 'bow', 'heart', 'bow', 'flower', 'heart']
        for i, k in enumerate(seq):
            x = (i - 3) * 4.6
            charm(L, k, 'S', x, 0, 0, 'pink' if i % 2 == 0 else 'blush', loop=False)
    return ring('s41-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.5, t_top=1.5)


@set_piece('s41-ring-stacker', 'Little Heart Charm Stacker', 'ring', SET,
           'Dainty stacking band with one small puffed heart charm, loop and all.')
def build_s41_ring_stacker(size=6.0):
    def lay(L):
        charm(L, 'heart', 'S', 0, -0.8)
    return ring('s41-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s41-ring-bypass', 'Butterfly and Bow Bypass Ring', 'ring', SET,
           'Open bypass ring: a butterfly charm on one end, a bow charm on the other.')
def build_s41_ring_bypass(size=6.0):
    def end_a():
        m, s, _ = charm_parts('butterfly', 'L', 'pink', loop=False)
        return m, s

    def end_b():
        m, s, _ = charm_parts('bow', 'M', 'blush', loop=False)
        return m, s
    return bypass('s41-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s41-ring-key-castle', 'Key to the Castle Ring', 'ring', SET,
           'Toi et moi: a little castle charm beside a heart-bow key lying across the finger.')
def build_s41_ring_key_castle(size=6.0):
    def lay(L):
        charm(L, 'castle', 'L', -5.0, -0.2, 0, 'pink', loop=False)
        charm(L, 'key', 'M', 5.4, 0.2, 90, 'blush', loop=False)
    return ring('s41-ring-key-castle', lay, size, 'taper', w_top=2.8)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s41-cuff-charms', 'Charm Parade Cuff', 'bracelet', SET,
           'Cuff with a row of seven charms across the top, a castle in the middle.')
def build_s41_cuff_charms(size=None):
    def lay(L):
        row = [('flower', 'M', -26.0, 'blush'), ('bow', 'M', -19.0, 'pink'), ('heart', 'L', -10.6, 'pink'),
               ('castle', 'XL', 0.0, 'pink'),
               ('heart', 'L', 10.6, 'pink'), ('bow', 'M', 19.0, 'pink'), ('flower', 'M', 26.0, 'blush')]
        for k, s, x, c in row:
            charm(L, k, s, x, -0.8 if s != 'M' else 0.0, 0, c, loop=(s != 'M'))
    return cuff('s41-cuff-charms', lay, w=4.0, t=1.7)


@set_piece('s41-bangle-charms', 'Charm Bangle', 'bracelet', SET,
           'Slim closed bangle with eight charms spaced round it: heart, bow, flower, butterfly in turn.')
def build_s41_bangle_charms(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        seq = ['heart', 'bow', 'flower', 'butterfly']
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            charm(L, seq[i % 4], 'M', x, 0, 0, 'pink' if i % 2 == 0 else 'blush', loop=False)
    return bangle('s41-bangle-charms', lay, w=2.6, t=1.6)


@set_piece('s41-chain-bracelet', 'Charm Bracelet', 'bracelet', SET,
           'Chain bracelet with a cast charm station: five charms (heart, bow, flower, butterfly, castle) hanging '
           'from a bar by their own loops (one casting on a 7 in chain).', bom=BOM['chain_bracelet'])
def build_s41_chain_bracelet(size=None):
    def lay(L):
        hang(L, ['flower', 'bow', 'heart', 'butterfly', 'castle'], [-15.2, -7.6, 0, 7.6, 15.2], 0, 'M',
             ['blush', 'pink', 'pink', 'pink', 'blush'])
    return station('s41-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s41-pendant', 'Castle Charm Pendant', 'necklace', SET,
           'Large castle charm with a 4 mm pink stone in the tower and blush stones in the side towers, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s41_pendant(size=None):
    H = SCALE['XL']['H']
    return pendant('s41-pendant', lambda L: charm(
        L, 'castle', 'XL', loop=False,
        extra_seats=[(-0.39 * H, -0.08 * H, 1.8, 'blush'), (0.39 * H, -0.08 * H, 1.8, 'blush')]))


@set_piece('s41-station-necklace', 'Charm Station Necklace', 'necklace', SET,
           'Bar station with a key, a puffed heart and a butterfly hanging from it, on a 16 in chain.',
           bom=BOM['necklace16'])
def build_s41_station_necklace(size=None):
    return station('s41-station-necklace', 'necklace',
                   lambda L: hang(L, ['key', 'heart', 'butterfly'], [-7.6, 0, 7.6], 0, ['M', 'L', 'M'],
                                  ['blush', 'pink', 'blush']))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s41-studs', 'Heart Charm Studs', 'earrings', SET,
           'Puffed heart charm studs (pair) with a pink stone and a little loop.', bom=BOM['stud'], qty=2)
def build_s41_studs(size=None):
    return earring('s41-studs', lambda L: charm(L, 'heart', 'M'), 'stud')


@set_piece('s41-drops', 'Butterfly Charm Drops', 'earrings', SET,
           'Butterfly charm drops (pair) on ear wires.', bom=BOM['drop'], qty=2)
def build_s41_drops(size=None):
    return earring('s41-drops', lambda L: charm(L, 'butterfly', 'L', loop=False), 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s41-anklet', 'Charm Anklet', 'anklet', SET,
           'Anklet station with three little charms (heart, flower, bow) hanging from a bar (9 in chain, 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s41_anklet(size=None):
    return station('s41-anklet', 'anklet',
                   lambda L: hang(L, ['flower', 'heart', 'bow'], [-5.6, 0, 5.6], 0, 'S', ['blush', 'pink', 'blush']))


@set_piece('s41-tiara', 'Charm Tiara', 'tiara', SET,
           'Tiara of linked charms rising to a castle: hearts, bows and flowers on posts, their loops linked by a '
           'festoon wire, for a stock tiara band.', bom=BOM['tiara'])
def build_s41_tiara(size=None):
    def lay(L):
        spec = [(0, 'castle', 'XL', 'pink'), (11.5, 'heart', 'L', 'pink'), (22, 'butterfly', 'L', 'blush'),
                (33, 'bow', 'L', 'pink'), (43, 'flower', 'M', 'blush'), (50, 'heart', 'M', 'pink'),
                (57, 'bow', 'S', 'blush'), (62.5, 'flower', 'S', 'pink')]
        tops = []
        for ax, k, s, c in spec:
            H = SCALE[s]['H']
            base = 2.8 + max(0.0, 5.0 - ax / 10.0)
            for sgn in ((1,) if ax == 0 else (-1, 1)):
                x = sgn * ax
                g, _, _ = OUTLINES[k](H)
                yc = base + max(0.0, -g.bounds[1])
                top = charm(L, k, s, x, yc, 0, c)
                L.put(capsule_chain([[x, 1.6, 0.55], [x, yc + g.bounds[1] + 1.2, 0.55]], 0.6, 10))
                tops.append((x, yc + top - SCALE[s]['lr']))
        tops.sort()
        pts = []
        for (x0, y0), (x1, y1) in zip(tops[:-1], tops[1:]):
            pts.append([x0, y0, 0.5])
            pts.append([(x0 + x1) / 2, min(y0, y1) - 1.6, 0.5])
        pts.append([tops[-1][0], tops[-1][1], 0.5])
        L.put(capsule_chain(pts, 0.5, 10))
    return tiara('s41-tiara', lay)
