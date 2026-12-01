"""Set s16, "Jewelled Peony": lush ruffled metal peonies and camellias whose petals carry tiny stones.

Every bloom is sculpted metal (cupped, ruffled petals); its outer petals carry a line of 1.5 mm stones
flush set into a raised midrib (peony) or an arc along the rim (camellia), tilted to follow the petal,
around a larger prong-set centre. Palette: blush and white with pink centres, on white metal or gold.
Scale ladder of one motif family:
  XL  peony     6 ruffled petals 8.0 mm, two stones each, 3 tiers, 5 mm pink centre (statement, pendant, cuff, tiara)
  L   camellia  5 broad petals 6.4 mm, a rim arc of three stones each, 4 mm blush centre
  M   peony bud 5 ruffled petals 4.8 mm, one stone each, 3 mm centre
  S   floret    6 flat petals 2.8 mm, 2 mm centre (bands, accents)
  XS  floret    5 flat petals 2.3 mm, 1.5 mm centre
The petal-stone geometry (stones seated square to a warped petal) follows new/b15.py's helpers, copied
here under s16 names so this file stands alone.
"""
import math
import numpy as np
import shapely.geometry as sg
from pieces import *  # noqa: F401,F403

SET = 's16'
THEME = 'Jewelled Peony'


# ------------------------------------------------------------------ petal-stone helpers (after new/b15.py)

def _s16_petal_map(L, W, t, tilt, cup, cross):
    """the petal3d warp (no twist) as a point map in the petal's own frame (x along the petal)."""
    tr = math.radians(tilt)

    def f(P):
        P = np.asarray(P, float)
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        xc = np.clip(x, 0, None)
        u = np.clip(x / L, 0, 1)
        gx = 2 * cup * xc / L + cross * W * (y / (W / 2)) ** 2 * 0.7 / L * ((x > 0) & (x < L))
        gy = cross * W * 2 * y / (W / 2) ** 2 * (0.3 + 0.7 * u)
        nn = np.sqrt(1 + gx ** 2 + gy ** 2)
        h = cup * L * (xc / L) ** 2 + cross * W * (y / (W / 2)) ** 2 * (0.3 + 0.7 * u)
        x = x - z * gx / nn
        y = y - z * gy / nn
        z2 = h + z / nn
        X = x * math.cos(tr) - z2 * math.sin(tr)
        Z = x * math.sin(tr) + z2 * math.cos(tr)
        return np.stack([X, y, Z], 1)
    return f


def _s16_rz(deg):
    a = math.radians(deg)
    return np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1.0]])


def _s16_edge_points(outline, inset, n, pitch):
    ring_ = outline.buffer(-inset).exterior
    tip = max(ring_.coords, key=lambda c: c[0])
    s0 = ring_.project(sg.Point(tip))
    out = []
    for i in range(n):
        pt = ring_.interpolate((s0 + (i - (n - 1) / 2) * pitch) % ring_.length)
        out.append((pt.x, pt.y))
    return out


class JFlower:
    """petals (metal) plus petal stones tilted to the petal surface, in the flower's own frame."""

    def __init__(self):
        self.metal, self.tilted, self.seats = [], [], []

    def tier(self, n, L, W, t=0.95, tilt=10, cup=0.18, cross=0.3, shape=None, rot=0.0, z=0.0,
             rib=None, rib_w=2.9, rib_h=0.85, stones=(), d=1.5, colors=('white',), grains=True):
        outline = petal_outline(L, W, **(shape or {}))
        m = plate(outline, t, 0.0, refine=None)
        if rib == 'edge':
            band = outline.buffer(-0.1).difference(outline.buffer(-0.1 - rib_w))
            rg = band.intersection(sg.LineString(stones).buffer(1.3, 24)).buffer(0.2).buffer(-0.2)
            m = union([m, plate(rg, rib_h + 0.3, t - 0.3, refine=None)])
        elif rib:
            line = sg.LineString(rib) if len(rib) > 1 else sg.Point(rib[0])
            rg = line.buffer(rib_w / 2, 24).intersection(outline.buffer(-0.05))
            m = union([m, plate(rg, rib_h + 0.3, t - 0.3, refine=None)])
        if grains and len(stones) > 1:
            gs = []
            for (a, b) in zip(stones[:-1], stones[1:]):
                gx, gy = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
                dx, dy = b[0] - a[0], b[1] - a[1]
                nl = math.hypot(dx, dy)
                for sgn in (-1, 1):
                    gs.append(M.sphere(0.36, 12).scale([1, 1, 0.8]).translate(
                        [gx - sgn * dy / nl * 0.95, gy + sgn * dx / nl * 0.95, t + rib_h]))
            m = union([m] + gs)
        m = m.refine_to_length(0.4)
        fmap = _s16_petal_map(L, W, t, tilt, cup, cross)
        p = m.warp_batch(fmap)
        ztop = t + (rib_h if rib else 0.0)
        k = 0
        for i in range(n):
            a = rot + 360.0 * i / n
            R = _s16_rz(a)
            self.metal.append(p.translate([0, 0, z]).rotate([0, 0, a]))
            for (sx, sy) in stones:
                e = 1e-3
                q = fmap(np.array([[sx, sy, ztop], [sx + e, sy, ztop], [sx, sy + e, ztop]]))
                tx, ty = q[1] - q[0], q[2] - q[0]
                nz = np.cross(tx, ty); nz /= np.linalg.norm(nz)
                pos = q[0] - nz * 0.12 + np.array([0, 0, z])
                self.tilted.append(dict(pos=R @ pos, ex=R @ (tx / np.linalg.norm(tx)), ez=R @ nz, d=d,
                                        color=colors[k % len(colors)]))
                k += 1
        return self

    def centre(self, d, zc, color, kind='prong6'):
        self.metal.append(M.cylinder(zc, 0.36 * d + 0.4, 0.36 * d + 0.4, 32))
        self.seats.append(dict(kind=kind, d=d, pos=(0, 0, zc), color=color))
        return self


def peony_xl(rot=0.0, color='pink'):
    F = JFlower()
    F.tier(6, 8.0, 6.0, tilt=10, cup=0.16, cross=0.25, shape=RUFFLE, rot=rot,
           rib=[(2.8, 0.0), (6.55, 0.0)], stones=[(4.0, 0.0), (5.85, 0.0)], colors=('blush', 'white'))
    F.tier(6, 5.0, 4.4, tilt=22, cup=0.2, cross=0.35, shape=RUFFLE, rot=rot + 30, z=0.5)
    F.tier(6, 3.3, 3.0, tilt=40, cup=0.22, cross=0.45, shape=RUFFLE, rot=rot, z=1.0)
    d = 5.0
    return F.centre(d, 1.0 + 0.43 * d + 1.0, color)


def camellia_l(rot=0.0, color='blush'):
    F = JFlower()
    Lp, Wp = 6.4, 6.2
    BROAD = dict(a=0.5, b=0.22)
    pts = _s16_edge_points(petal_outline(Lp, Wp, **BROAD), 1.4, 3, 1.85)
    F.tier(5, Lp, Wp, tilt=9, cup=0.15, cross=0.22, shape=BROAD, rot=rot,
           rib='edge', stones=pts, colors=('white', 'blush', 'white'))
    F.tier(5, 3.7, 3.4, tilt=36, cup=0.26, cross=0.5, shape=ROUND, rot=rot + 36, z=0.6)
    d = 4.0
    return F.centre(d, 0.6 + 0.43 * d + 1.1, color)


def bud_m(rot=0.0, color='pink', petal_color='white'):
    F = JFlower()
    F.tier(5, 4.8, 4.3, tilt=10, cup=0.16, cross=0.25, shape=RUFFLE, rot=rot,
           rib=[(2.1, 0.0), (4.1, 0.0)], rib_w=2.5, stones=[(3.15, 0.0)], colors=(petal_color,))
    F.tier(5, 2.9, 2.7, tilt=26, cup=0.15, cross=0.3, shape=ROUND, rot=rot + 36, z=0.5)
    d = 3.0
    return F.centre(d, 0.5 + 0.43 * d + 0.9, color, 'prong4')


MOTIF = dict(XL=peony_xl, L=camellia_l, M=bud_m)


class Garden:
    """Places jewelled flowers into a Layout and later seats their petal stones through the piece's map."""

    def __init__(self):
        self.items = []

    def reset(self):
        self.items = []

    def put(self, L, size, x=0.0, y=0.0, rot=0.0, color=None, **kw):
        if size in ('S', 'XS'):
            return floret_s(L, size, x, y, rot, color or 'blush')
        F = MOTIF[size](rot, color, **kw) if color else MOTIF[size](rot, **kw)
        L.put(union(F.metal), F.seats, x=x, y=y)
        self.items.append((F, x, y))

    def seat(self, p, f):
        for F, x, y in self.items:
            for s in F.tilted:
                pos = np.asarray(s['pos']) + [x, y, 0]
                q = f(np.stack([pos, pos + 1e-3 * s['ex'], pos + 1e-3 * s['ez']]))
                fr = mat_from_frame(q[0], q[1] - q[0], q[2] - q[0])
                p.seats.append(Seat('flush', s['d'], fr, s['color'], None, None))
        return p


def floret_s(L, size, x, y, rot, color):
    if size == 'S':
        b, bs = floret(2.0, 'bezel', color, 6, 2.8, 2.4)
    else:
        b, bs = floret(1.5, 'bezel', color, 5, 2.3, 2.1)
    L.put(b, bs, x=x, y=y, rot=rot)


def flat_map(P):
    return np.asarray(P, float)


def g_lay(G, fn):
    def lay(L):
        G.reset()
        fn(L)
    return lay


def jring(slug, fn, size, shank, **kw):
    G = Garden()
    p = ring(slug, g_lay(G, lambda L: fn(L, G)), size, shank, **kw)
    return G.seat(p, Wrap(p.Rtop - 0.35))


def band_x(i, n, size, t=1.5, off=0.0):
    R = us_size_to_inner_d(size) / 2 + t - 0.35
    return (i * 2 * math.pi * R / n + math.pi * R + off) % (2 * math.pi * R) - math.pi * R


# ------------------------------------------------------------------ rings (6)

@set_piece('s16-ring-statement', 'Jewelled Peony Statement Ring', 'ring', SET,
           'One three-tier ruffled peony; each outer petal carries two 1.5 mm stones (blush and white) up its midrib, '
           'around a 5 mm pink centre.')
def build_s16_ring_statement(size=6.0):
    return jring('s16-ring-statement', lambda L, G: G.put(L, 'XL'), size, 'split', gap_top=5.0, t_top=1.8)


@set_piece('s16-ring-cluster', 'Jewelled Camellia Cluster Ring', 'ring', SET,
           'Cocktail cluster: a jewelled-rim camellia with small blush florets tucked at its four corners.')
def build_s16_ring_cluster(size=6.0):
    def lay(L, G):
        G.put(L, 'L')
        for i, (x, y) in enumerate([(-6.4, 3.2), (6.4, 3.2), (-6.4, -3.2), (6.4, -3.2)]):
            G.put(L, 'S', x, y, i * 17, 'blush' if i in (0, 3) else 'white')
    return jring('s16-ring-cluster', lay, size, 'taper', w_top=3.4, t_top=1.8)


@set_piece('s16-ring-toi-et-moi', 'Jewelled Peony Toi et Moi', 'ring', SET,
           'Two peony buds set on the diagonal, one pink-centred and one white-centred, their stone-lined petals almost touching.')
def build_s16_ring_toi_et_moi(size=6.0):
    def lay(L, G):
        G.put(L, 'M', -2.9, 2.0, 0, 'pink')
        G.put(L, 'M', 2.9, -2.0, 36, 'white', petal_color='blush')
    return jring('s16-ring-toi-et-moi', lay, size, 'split', gap_top=4.0)


@set_piece('s16-ring-eternity', 'Jewelled Peony Eternity Band', 'ring', SET,
           'Six-petal florets all the way round, alternating pink and white 2 mm centres.')
def build_s16_ring_eternity(size=6.0):
    def lay(L, G):
        for i in range(11):
            G.put(L, 'S', band_x(i, 11, size), 0, i * 23, 'pink' if i % 2 else 'white')
    return jring('s16-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s16-ring-stacker', 'Jewelled Peony Stacker', 'ring', SET,
           'Dainty band with one blush floret between two tiny white ones.')
def build_s16_ring_stacker(size=6.0):
    def lay(L, G):
        G.put(L, 'S', 0, 0, 0, 'blush')
        G.put(L, 'XS', -3.9, 0, 20, 'white'); G.put(L, 'XS', 3.9, 0, 50, 'white')
    return jring('s16-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s16-ring-bypass', 'Jewelled Peony Bypass Ring', 'ring', SET,
           'Open bypass ending in a jewelled-rim camellia and a peony bud.')
def build_s16_ring_bypass(size=6.0):
    G = Garden()
    wire_r, ov, ysep = 0.85, 40, 2.8
    R = us_size_to_inner_d(size) / 2 + 2 * wire_r - 0.4
    xa, xb = -math.radians(ov) * R * 0.92, math.radians(ov) * R * 0.92

    def end(sz, x, y, color):
        def fn():
            L = Layout()
            G.put(L, sz, 0, 0, 0, color)
            G.items[-1] = (G.items[-1][0], x, y)
            return union(L.parts), L.seats
        return fn
    p = bypass('s16-ring-bypass', size, end('L', xa, ysep / 2, 'blush'), end('M', xb, -ysep / 2, 'pink'),
               wire_r=wire_r, overlap_deg=ov, y_sep=ysep, color='white', leaves=False)
    return G.seat(p, Wrap(R))


@set_piece('s16-ring-garland', 'Jewelled Peony Garland Band', 'ring', SET,
           'Half band: three peony buds with blush florets between and tiny florets at the ends.')
def build_s16_ring_garland(size=6.0):
    def lay(L, G):
        G.put(L, 'M', 0, 0, 0, 'pink')
        G.put(L, 'S', -6.6, 0, 10, 'blush'); G.put(L, 'S', 6.6, 0, 40, 'blush')
        G.put(L, 'M', -13.0, 0, 18, 'white', petal_color='blush'); G.put(L, 'M', 13.0, 0, -18, 'white', petal_color='blush')
    return jring('s16-ring-garland', lay, size, 'slim', w_top=2.4)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s16-cuff', 'Jewelled Peony Cuff', 'bracelet', SET,
           'Cuff crowned by a jewelled peony between two camellias, with peony buds and florets trailing out.')
def build_s16_cuff(size=None):
    G = Garden()

    def lay(L):
        G.reset()
        G.put(L, 'XL', 0, 0)
        G.put(L, 'L', -14.5, 0, 10); G.put(L, 'L', 14.5, 0, -10)
        G.put(L, 'M', -25.5, 0, 0, 'white', petal_color='blush'); G.put(L, 'M', 25.5, 0, 0, 'white', petal_color='blush')
        G.put(L, 'S', -32.5, 0, 0, 'blush'); G.put(L, 'S', 32.5, 0, 0, 'blush')
    p = cuff('s16-cuff', lay, w=4.2, t=1.7)
    return G.seat(p, cuff_wrap(p))


@set_piece('s16-bangle', 'Jewelled Peony Bangle', 'bracelet', SET,
           'Slim closed bangle (64 mm, slips over the hand) with six peony buds and six florets spaced round it.')
def build_s16_bangle(size=None):
    G = Garden()
    t = 1.6
    Ri = SIZES['bangle_inner_d'] / 2

    def lay(L):
        G.reset()
        R = Ri + t - 0.35
        C = 2 * math.pi * R
        for i in range(12):
            x = (i * C / 12 + math.pi * R) % C - math.pi * R
            if i % 2 == 0:
                G.put(L, 'M', x, 0, i * 15, 'pink' if i % 4 == 0 else 'white', petal_color='white' if i % 4 == 0 else 'blush')
            else:
                G.put(L, 'S', x, 0, i * 15, 'blush')
    p = bangle('s16-bangle', lay, w=2.6, t=t)
    return G.seat(p, Wrap(Ri + t - 0.35))


def flat(G, fn):
    return g_lay(G, lambda L: fn(L, G))


@set_piece('s16-chain-bracelet', 'Jewelled Peony Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one station: a peony bud between two florets (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s16_chain_bracelet(size=None):
    G = Garden()
    p = station('s16-chain-bracelet', 'bracelet', flat(G, lambda L, G: (
        G.put(L, 'M'), G.put(L, 'S', -6.2, 0, 0, 'blush'), G.put(L, 'S', 6.2, 0, 30, 'blush'))))
    return G.seat(p, flat_map)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s16-pendant', 'Jewelled Peony Pendant', 'necklace', SET,
           'The full jewelled peony with a camellia below it, on an 18 in chain.', bom=BOM['necklace18'])
def build_s16_pendant(size=None):
    G = Garden()
    p = pendant('s16-pendant', flat(G, lambda L, G: (G.put(L, 'XL', 0, 0, 30), G.put(L, 'S', 0, -9.6, 0, 'blush'))))
    return G.seat(p, flat_map)


@set_piece('s16-station-necklace', 'Jewelled Peony Station Necklace', 'necklace', SET,
           'A camellia between two peony buds as a bar station on a 16 in chain.', bom=BOM['necklace16'])
def build_s16_station_necklace(size=None):
    G = Garden()
    p = station('s16-station-necklace', 'necklace', flat(G, lambda L, G: (
        G.put(L, 'L'), G.put(L, 'M', -10.6, 0, 0, 'white', petal_color='blush'),
        G.put(L, 'M', 10.6, 0, 36, 'white', petal_color='blush'))))
    return G.seat(p, flat_map)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s16-studs', 'Jewelled Peony Studs', 'earrings', SET,
           'Peony bud studs (pair): five stone-lined petals round a 3 mm pink centre.', bom=BOM['stud'], qty=2)
def build_s16_studs(size=None):
    G = Garden()
    p = earring('s16-studs', flat(G, lambda L, G: G.put(L, 'M')), 'stud')
    return G.seat(p, flat_map)


@set_piece('s16-drops', 'Jewelled Camellia Drops', 'earrings', SET,
           'Drops (pair) on ear wires: a small floret over a jewelled-rim camellia.', bom=BOM['drop'], qty=2)
def build_s16_drops(size=None):
    G = Garden()
    p = earring('s16-drops', flat(G, lambda L, G: (G.put(L, 'L', 0, 0, 18), G.put(L, 'S', 0, 7.6, 0, 'white'))), 'drop')
    return G.seat(p, flat_map)


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s16-anklet', 'Jewelled Peony Anklet', 'anklet', SET,
           'Anklet chain (9 in, for a 7.5 in ankle) with one station: a peony bud between two tiny florets.',
           bom=BOM['anklet'])
def build_s16_anklet(size=None):
    G = Garden()
    p = station('s16-anklet', 'anklet', flat(G, lambda L, G: (
        G.put(L, 'M', 0, 0, 0, 'white', petal_color='blush'), G.put(L, 'XS', -5.6, 0, 0, 'blush'),
        G.put(L, 'XS', 5.6, 0, 36, 'blush'))))
    return G.seat(p, flat_map)


@set_piece('s16-tiara', 'Jewelled Peony Tiara', 'tiara', SET,
           'Tiara front rising to a jewelled peony, flanked by camellias and a garland of peony buds and florets, '
           'for a stock tiara band.', bom=BOM['tiara'])
def build_s16_tiara(size=None):
    G = Garden()

    def lay(L):
        G.reset()
        spec = [(0, 'XL', 14.0), (16, 'L', 11.0), (29, 'M', 8.2), (39, 'S', 6.2), (48, 'M', 6.4), (57, 'S', 4.4)]
        for ax, s, h in spec:
            for sg_ in ((1,) if ax == 0 else (-1, 1)):
                x = sg_ * ax
                G.put(L, s, x, h, x * 3, 'pink' if s in ('XL', 'M') else 'blush')
                L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.0, h - 2.0), 0.5]], 0.55, 10))
        for x in (-8.5, 8.5):  # arches tying the centre trio together
            L.put(capsule_chain([[x * 1.9, 3.0, 0.5], [x, 6.0, 0.5], [0, 7.0, 0.5]], 0.5, 10))
    p = tiara('s16-tiara', lay)
    return G.seat(p, HeadArc(SIZES['head_front_r']))
