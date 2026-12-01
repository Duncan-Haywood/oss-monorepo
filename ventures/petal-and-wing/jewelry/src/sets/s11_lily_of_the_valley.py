"""Set s11, "Lily of the Valley": nodding bell flowers on arching stems with long leaves.

Theme: fresh, bridal, delicate. Every piece is built from one motif: a solid cast lily-of-the-valley bell
(globular body, six rolled-back petal tips, engraved seams) hung by a short curved pedicel from an arching
stem, its mouth turned outward and up so a small white stone sits in it like the bell's clapper. Long
lanceolate leaves lie along the stems. All stones white; the metal does the rest.
Scale ladder (bell height, body radius, mouth radius, stone):
  XL  4.7 / 2.35 / 2.95 mm, 3.0 mm stone   (tiara centre, pendant)
  L   4.3 / 2.15 / 2.70 mm, 2.5 mm stone   (statement ring, cuff, drops, pendant)
  M   3.9 / 1.95 / 2.45 mm, 2.0 mm stone   (most pieces)
  S   3.3 / 1.65 / 2.10 mm, 1.5 mm stone   (stackers, half-eternity, anklet, tips of sprays)
  bud a closed metal bead at the tip of each stem
Bell helpers adapted from new/b07.py (copied, so this file stands alone).
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import math
import numpy as np
import shapely.geometry as sg
from pieces import *  # noqa: F401,F403

SET = 's11'
THEME = 'Lily of the Valley'
BELL = dict(XL=(5.0, 2.75, 2.3, 2.65, 3.0), L=(4.5, 2.45, 2.05, 2.4, 2.5), M=(4.0, 2.2, 1.85, 2.15, 2.0),
            S=(3.4, 1.85, 1.6, 1.85, 1.5))  # H, globe r, waist r, mouth r, stone
IDENT = lambda P: np.asarray(P, float)  # noqa: E731  (flat pieces: no warp)


# ------------------------------------------------------------------ the bell (adapted from new/b07.py)

def _s11_profile(H, Rg, Rw, Rm, n=48):
    """outer (z, r) of a lily bell: round globe, a soft waist, then the flared mouth."""
    zs = np.linspace(0, H, n)
    rs = []
    for z in zs:
        u = z / H
        if u <= 0.5:
            r = Rg * math.sqrt(max(0.0, 1 - (1 - u / 0.5) ** 2))
        elif u <= 0.8:
            s = (u - 0.5) / 0.3
            r = Rg + (Rw - Rg) * (3 * s * s - 2 * s ** 3)
        else:
            s = (u - 0.8) / 0.2
            r = Rw + (Rm - Rw) * s * s
        rs.append(max(r, 0.0))
    rs[0] = 0.0
    return zs, np.array(rs)


def _s11_bell(H, Rg, Rw, Rm, d, lobes=6):
    """solid bell, crown at z=0, mouth at z=H; the flared mouth is a flush bezel for the stone, and six
    recurved petal tips curl back from the rim."""
    zs, rs = _s11_profile(H, Rg, Rw, Rm)
    pts = [(0.0, 0.0)] + [(float(r), float(z)) for z, r in zip(zs[1:], rs[1:])] + [(0.0, float(H))]
    m = CS([np.array(pts)]).revolve(72)
    lip = 0.1 * d + 0.35 if d else 0.6
    zg = H - lip
    r_in = (d / 2 + 0.03) if d else 0.0
    lip_t = 0.7
    half = [(float(r), float(z)) for z, r in zip(zs, rs)] + [(float(rs[-1]) + 0.6, H + 3.0)]
    full = sg.Polygon([(-r, z) for r, z in half[::-1]] + half)
    shell = full.difference(full.buffer(-lip_t, join_style=1)).intersection(sg.box(-20, -1, 20, H))
    cut = sg.box(0, zg + 0.12, 20, H + 2.0).difference(shell).intersection(sg.box(0, -1, 20, H + 3))
    cut = cut.union(sg.box(0, zg + 0.12, r_in, H + 2.0)) if r_in else cut
    geoms = list(cut.geoms) if hasattr(cut, 'geoms') else [cut]
    for g in geoms:
        if g.area < 0.05:
            continue
        g = sg.Polygon([(max(x, 0.0), y) for x, y in g.exterior.coords])
        g = sg.polygon.orient(g, 1.0)
        m = m - CS([np.array(g.exterior.coords[:-1])]).revolve(72)
    if not d:
        m = union([m, M.sphere(0.75, 20).translate([0, 0, zg + 0.25])])
    rc = float(np.interp(H - 0.3, zs, rs)) - lip_t * 0.45
    tor = CS([superellipse(rc, H - 0.3, 0.46, 0.46, 2, 20)]).revolve(72)
    m = m - M.cube([40, 40, 10]).translate([-20, -20, H - 0.3])
    tips = []
    for i in range(lobes):
        b = math.degrees(2 * math.pi * i / lobes)
        # a petal tip: an oval pad pointing outward, tipped back toward the crown (recurved)
        tip = M.sphere(0.55, 18).scale([1.45, 1.05, 0.88]).translate([0.55, 0, 0]).rotate([0, 28, 0])
        tips.append(tip.translate([rc + 0.05, 0, H - 0.32]).rotate([0, 0, b]))
    m = union([m, tor] + tips)
    seams = []
    for i in range(lobes):
        a = 2 * math.pi * (i + 0.5) / lobes
        pp = []
        for z in np.linspace(H * 0.25, H * 0.78, 7):
            r = float(np.interp(z, zs, rs))
            pp.append([(r + 0.1) * math.cos(a), (r + 0.1) * math.sin(a), z])
        seams.append(capsule_chain(pp, 0.16, 8))
    return m - union(seams), zg


def _s11_rot(yaw, elev):
    e, y = math.radians(elev), math.radians(yaw)
    ax = np.array([math.cos(e) * math.cos(y), math.cos(e) * math.sin(y), math.sin(e)])
    up = np.array([0.0, 0.0, 1.0])
    xx = up - ax * up.dot(ax)
    if np.linalg.norm(xx) < 1e-6:
        xx = np.array([1.0, 0, 0])
    xx /= np.linalg.norm(xx)
    yy = np.cross(ax, xx)
    return np.stack([xx, yy, ax], 1)


class Bells:
    """collects bells in the flat local frame; their tilted flush seats are added after the warp."""

    def __init__(self):
        self.metal, self.seats = [], []

    def bell(self, attach, yaw, elev, size, color='white', sink=0.35):
        H, Rg, Rw, Rm, d = BELL[size]
        m, zg = _s11_bell(H, Rg, Rw, Rm, d)
        R = _s11_rot(yaw, elev)
        T = np.concatenate([R, np.zeros((3, 1))], 1)
        mm = m.transform(T)
        zmin = mm.bounding_box()[2]
        off = np.array([attach[0], attach[1], -zmin - sink])
        mm = mm.translate(off.tolist())
        self.metal.append(mm)
        self.seats.append(dict(d=d, pos=R @ np.array([0, 0, zg]) + off, R=R, color=color))
        return R @ np.array([0, 0, 0.6]) + off

    def shift(self, dx, dy):
        for s in self.seats:
            s['pos'] = s['pos'] + np.array([dx, dy, 0.0])

    def add_to(self, p, f):
        for s in self.seats:
            pos = s['pos']
            ex, ez = s['R'][:, 0], s['R'][:, 2]
            q = f(np.stack([pos, pos + 1e-3 * ex, pos + 1e-3 * ez]))
            fr = mat_from_frame(q[0], q[1] - q[0], q[2] - q[0])
            p.seats.append(Seat('flush', s['d'], fr, s['color'], None, None))


def bells_layout(fn):
    """wrap fn(L, B) as a plain layout(L); the last-built Bells is kept so its seats can be added after the
    warp (builders like station/pendant call the layout twice: once for bounds, once for real)."""
    hold = {}

    def lay(L):
        B = Bells()
        fn(L, B)
        L.parts.extend(B.metal)
        hold['B'] = B
    return lay, hold


def finish(p, hold, f):
    hold['B'].add_to(p, f)
    return p


# ------------------------------------------------------------------ motif vocabulary

def arc(p0, p1, bulge, n=16, z=0.5):
    """quadratic arc p0 -> p1 bowed sideways (left of travel) by bulge mm."""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    dv = p1 - p0
    nrm = np.array([-dv[1], dv[0]]) / (np.linalg.norm(dv) + 1e-9)
    c = (p0 + p1) / 2 + nrm * bulge
    return [[*((1 - t) ** 2 * p0 + 2 * t * (1 - t) * c + t ** 2 * p1), z] for t in np.linspace(0, 1, n)]


def stem(L, pts, r=0.5):
    L.parts.append(capsule_chain(pts, r, 12))


def at(pts, x):
    """stem point nearest x."""
    return pts[int(np.argmin([abs(q[0] - x) for q in pts]))]


def at_y(pts, y):
    return pts[int(np.argmin([abs(q[1] - y) for q in pts]))]


def hang(L, B, sp, size, yaw=-90, elev=24, drop=1.1, color='white'):
    """a bell nodding from stem point sp on a short curved pedicel."""
    a = math.radians(yaw)
    ca, sa_ = math.cos(a), math.sin(a)
    crown = B.bell((sp[0] + drop * ca, sp[1] + drop * sa_), yaw, elev, size, color)
    L.parts.append(capsule_chain([[sp[0], sp[1], 0.5], [sp[0] + 0.55 * drop * ca, sp[1] + 0.55 * drop * sa_, 0.9],
                                  [float(crown[0]), float(crown[1]), float(crown[2])]], 0.45, 10))


def bud(L, sp, yaw=-90, drop=0.9, r=0.95):
    """a closed bud at the end of a stem."""
    a = math.radians(yaw)
    c = [sp[0] + drop * math.cos(a), sp[1] + drop * math.sin(a), 0.75]
    L.parts.append(capsule_chain([[sp[0], sp[1], 0.5], c], 0.45, 8))
    L.parts.append(M.sphere(r, 20).scale([1.0, 1.0, 0.85]).rotate([0, 0, yaw + 90]).scale([1.0, 1.0, 1.0])
                   .translate(c))


def blade(L, x, y, rot, length, w=None):
    """long lanceolate leaf, base at (x, y), pointing along rot."""
    L.put(leaf(length, w or max(1.6, length * 0.24), 0.0, 2), x=x, y=y, rot=rot)


def raceme(L, B, pts, spec, yaw=-90, elev=24, tip=True):
    """bells along a stem: spec = [(x, size), ...]; a bud on the end."""
    stem(L, pts)
    for x, s in spec:
        hang(L, B, at(pts, x), s, yaw, elev)
    if tip:
        bud(L, pts[-1], yaw)


def quad(p0, c, p1, n=16, z=0.5):
    """quadratic Bezier p0 -> p1 pulled toward control point c."""
    p0, c, p1 = (np.array(q, float) for q in (p0, c, p1))
    return [[*((1 - t) ** 2 * p0 + 2 * t * (1 - t) * c + t ** 2 * p1), z] for t in np.linspace(0, 1, n)]


# ------------------------------------------------------------------ rings (6)
# ring frame: x runs round the finger, y along it; bells nod toward -y from a stem on the +y side so they
# sit over the band rather than hanging off its edge.

@set_piece('s11-ring-spray', 'Lily of the Valley Spray Ring', 'ring', SET,
           'Statement ring: an arching stem across the top with four graduated nodding bells holding white '
           'stones, a bud at the tip and two long leaves.')
def build_s11_ring_spray(size=6.0):
    def body(L, B):
        pts = arc((-9.6, 2.4), (8.8, 1.8), 1.3, 18)
        raceme(L, B, pts, [(-6.4, 'L'), (-1.6, 'M'), (2.8, 'M'), (6.4, 'S')], tip=True)
        blade(L, -10.4, 2.8, -4, 10.0, 2.4)
        blade(L, -2.0, 3.6, -9, 7.5, 2.1)
    lay, hold = bells_layout(body)
    p = ring('s11-ring-spray', lay, size, 'slim', w_top=2.6, t_top=1.6)
    return finish(p, hold, Wrap(p.Rtop - 0.35))


@set_piece('s11-ring-posy', 'Lily of the Valley Posy Ring', 'ring', SET,
           'Cluster ring: three bells fanning from one knot of stems, framed by a pair of leaves.')
def build_s11_ring_posy(size=6.0):
    def body(L, B):
        k = [0.0, 3.0, 0.5]
        for (sx, yaw, s) in ((-2.4, -132, 'M'), (0.0, -90, 'L'), (2.4, -48, 'M')):
            sp = [sx, 1.8 if sx else 2.0, 0.5]
            stem(L, [k, [sx * 0.5, 2.5, 0.55], sp], 0.45)
            hang(L, B, sp, s, yaw, 22, drop=0.9)
        blade(L, -0.6, 3.2, 168, 7.5, 2.2)
        blade(L, 0.6, 3.2, 12, 7.5, 2.2)
        L.parts.append(M.sphere(0.9, 20).scale([1.2, 1.0, 0.8]).translate([0, 3.1, 0.7]))
    lay, hold = bells_layout(body)
    p = ring('s11-ring-posy', lay, size, 'taper', w_top=3.0)
    return finish(p, hold, Wrap(p.Rtop - 0.35))


@set_piece('s11-ring-half-eternity', 'Lily of the Valley Half Eternity', 'ring', SET,
           'Half-eternity band: seven small bells in a row along a fine stem, a white stone in every mouth.')
def build_s11_ring_half_eternity(size=6.0):
    def body(L, B):
        n, step = 7, 4.2
        xs = [(i - (n - 1) / 2) * step for i in range(n)]
        pts = [[x, 2.0, 0.5] for x in np.linspace(xs[0] - 1.6, xs[-1] + 1.6, 20)]
        stem(L, pts, 0.5)
        for x in xs:
            hang(L, B, [x, 2.0, 0.5], 'S', -90, 24, drop=0.6)
    lay, hold = bells_layout(body)
    p = ring('s11-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.5, t_top=1.5)
    return finish(p, hold, Wrap(p.Rtop - 0.35))


@set_piece('s11-ring-stacker', 'Lily of the Valley Stacker', 'ring', SET,
           'Dainty stacking band with one small bell on a curl of stem, a bud and a single leaf.')
def build_s11_ring_stacker(size=6.0):
    def body(L, B):
        pts = arc((-3.4, 2.0), (2.4, 2.0), 0.8, 10)
        stem(L, pts, 0.45)
        hang(L, B, pts[5], 'S', -90, 24, drop=0.7)
        bud(L, pts[-1], -30, 0.7, 0.75)
        blade(L, -3.2, 1.8, 182, 5.0, 1.6)
    lay, hold = bells_layout(body)
    p = ring('s11-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)
    return finish(p, hold, Wrap(p.Rtop - 0.35))


@set_piece('s11-ring-twin', 'Lily of the Valley Twin Bells', 'ring', SET,
           'Toi et moi: two bells nodding apart from one bowed stem with a bud between, a leaf sweeping down '
           'each shoulder.')
def build_s11_ring_twin(size=6.0):
    def body(L, B):
        pts = arc((-3.4, 1.8), (3.4, 1.8), 1.4, 14)
        stem(L, pts, 0.5)
        hang(L, B, pts[2], 'L', -125, 22, drop=1.0)
        hang(L, B, pts[-3], 'L', -55, 22, drop=1.0)
        L.parts.append(M.sphere(0.85, 20).scale([1.0, 1.15, 0.8]).translate([0, 3.4, 0.7]))
        blade(L, -2.8, 2.4, 176, 7.5, 2.0)
        blade(L, 2.8, 2.4, 4, 7.5, 2.0)
    lay, hold = bells_layout(body)
    p = ring('s11-ring-twin', lay, size, 'taper', w_top=2.8)
    return finish(p, hold, Wrap(p.Rtop - 0.35))


def _s11_bypass_R(size, wire_r=0.85):
    return us_size_to_inner_d(size) / 2 + wire_r + wire_r - 0.4


@set_piece('s11-ring-bypass', 'Lily of the Valley Bypass', 'ring', SET,
           'Open bypass: one end a nodding bell with a leaf, the other a smaller bell with a bud.')
def build_s11_ring_bypass(size=6.0):
    holds = []

    def end(big):
        def fn():
            L, B = Layout(), Bells()
            if big:
                pts = arc((-1.6, 1.4), (1.6, 1.2), 0.6, 8)
                stem(L, pts, 0.5)
                hang(L, B, pts[4], 'M', -95, 24, drop=0.8)
                blade(L, -1.4, 1.4, 165, 5.5, 1.8)
            else:
                pts = arc((1.6, -1.4), (-1.6, -1.2), 0.6, 8)
                stem(L, pts, 0.5)
                hang(L, B, pts[4], 'M', 85, 24, drop=0.7)
                bud(L, pts[-1], 150, 0.7, 0.8)
                blade(L, 1.4, -1.4, -15, 4.5, 1.6)
            holds.append(B)
            return union(L.parts + B.metal), []
        return fn
    p = bypass('s11-ring-bypass', size, end(True), end(False), leaves=False, color='white')
    R = _s11_bypass_R(size)
    xa = -math.radians(40) * R * 0.92
    holds[0].shift(xa, 1.4)
    holds[1].shift(-xa, -1.4)
    for B in holds:
        B.add_to(p, Wrap(R))
    return p


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s11-cuff-spray', 'Lily of the Valley Cuff', 'bracelet', SET,
           'Cuff with a long arching stem across the top: nine graduated nodding bells, a bud at each end and '
           'long leaves lying along the stem.')
def build_s11_cuff_spray(size=None):
    def body(L, B):
        xs = np.linspace(-30, 30, 60)
        pts = [[x, 1.6 + 0.5 * math.sin(x / 6.0), 0.5] for x in xs]
        stem(L, pts, 0.55)
        spec = [(-24, 'S'), (-18, 'M'), (-12, 'M'), (-6, 'L'), (0, 'L'), (6, 'L'), (12, 'M'), (18, 'M'), (24, 'S')]
        for x, s in spec:
            hang(L, B, at(pts, x), s, -90, 24, drop=0.9)
        bud(L, pts[0], -150, 0.8, 0.85); bud(L, pts[-1], -30, 0.8, 0.85)
        for x, r in ((-28, 4), (-15, -4), (-3, 3), (9, -3), (21, 4)):
            blade(L, x, at(pts, x)[1] + 0.8, r, 8.0, 2.0)
    lay, hold = bells_layout(body)
    p = cuff('s11-cuff-spray', lay, w=4.0, t=1.7)
    return finish(p, hold, cuff_wrap(p))


@set_piece('s11-bangle', 'Lily of the Valley Bangle', 'bracelet', SET,
           'Slim closed bangle with eight nodding bells spaced round it, each on a short stem with a leaf.')
def build_s11_bangle(size=None):
    t = 1.6

    def body(L, B):
        R = SIZES['bangle_inner_d'] / 2 + t - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            pts = arc((x - 2.4, 1.9), (x + 2.4, 1.9), 0.5, 8)
            stem(L, pts, 0.45)
            hang(L, B, pts[4], 'M', -90, 24, drop=0.7)
            blade(L, x + 2.2, 2.0, 8, 4.5, 1.6)
    lay, hold = bells_layout(body)
    p = bangle('s11-bangle', lay, w=3.0, t=t)
    return finish(p, hold, Wrap(SIZES['bangle_inner_d'] / 2 + t - 0.35))


@set_piece('s11-chain-bracelet', 'Lily of the Valley Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one cast spray station: two bells and a bud under a leaf (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s11_chain_bracelet(size=None):
    def body(L, B):
        pts = arc((-5.0, 0.4), (4.8, 0.2), 1.0, 14)
        raceme(L, B, pts, [(-2.4, 'M'), (2.2, 'M')])
        blade(L, -4.6, 1.0, 8, 6.5, 1.8)
    lay, hold = bells_layout(body)
    return finish(station('s11-chain-bracelet', 'bracelet', lay), hold, IDENT)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s11-pendant', 'Lily of the Valley Pendant', 'necklace', SET,
           'A curved spray of four graduated bells with white stones, a bud at the tip and two long leaves '
           'sweeping from the top, on an 18 in chain.', bom=BOM['necklace18'])
def build_s11_pendant(size=None):
    def body(L, B):
        pts = quad((0.0, 5.0), (6.0, 4.0), (4.0, -10.0), 22)
        stem(L, pts, 0.55)
        for i, s, yaw in ((4, 'XL', -62), (10, 'L', -40), (15, 'M', -28), (19, 'S', -20)):
            hang(L, B, pts[i], s, yaw, 28, drop=1.1)
        bud(L, pts[-1], -110, 0.8, 0.9)
        blade(L, -0.2, 4.6, 215, 10.0, 2.5)
        blade(L, 0.2, 4.4, 250, 8.0, 2.1)
    lay, hold = bells_layout(body)
    return finish(pendant('s11-pendant', lay), hold, IDENT)


@set_piece('s11-station-necklace', 'Lily of the Valley Station Necklace', 'necklace', SET,
           'An arching stem bar with five graduated bells and a leaf, on a 16 in chain (stations at each end).',
           bom=BOM['necklace16'])
def build_s11_station_necklace(size=None):
    def body(L, B):
        pts = arc((-12.0, -0.6), (12.0, -0.6), 2.6, 28)
        stem(L, pts, 0.55)
        for x, s, yaw in ((-8.6, 'M', -100), (-4.0, 'L', -94), (1.0, 'L', -86), (5.8, 'M', -80), (9.6, 'S', -74)):
            hang(L, B, at(pts, x), s, yaw, 26, drop=1.0)
        blade(L, -11.6, 0.6, 10, 9.0, 2.0)
    lay, hold = bells_layout(body)
    return finish(station('s11-station-necklace', 'necklace', lay), hold, IDENT)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s11-studs', 'Lily of the Valley Studs', 'earrings', SET,
           'A single bell turned to show its white stone, tucked against a short leaf (pair).', bom=BOM['stud'], qty=2)
def build_s11_studs(size=None):
    def body(L, B):
        pts = arc((-0.4, 2.2), (0.6, 0.4), 0.4, 6)
        stem(L, pts, 0.45)
        hang(L, B, pts[-1], 'M', -90, 45, drop=0.5)
        blade(L, 0.0, 2.0, 25, 4.2, 1.6)
    lay, hold = bells_layout(body)
    return finish(earring('s11-studs', lay, 'stud'), hold, IDENT)


@set_piece('s11-drops', 'Lily of the Valley Drops', 'earrings', SET,
           'Drops on ear wires: a stem curving down from the wire with three graduated bells nodding to one side, '
           'a bud at the tip and a long leaf on the other side (pair).', bom=BOM['drop'], qty=2)
def build_s11_drops(size=None):
    def body(L, B):
        pts = quad((0.0, 0.0), (-1.2, -8.0), (1.0, -15.0), 22)
        stem(L, pts, 0.5)
        for i, s, yaw in ((4, 'L', -22), (11, 'M', -40), (17, 'S', -55)):
            hang(L, B, pts[i], s, yaw, 28, drop=1.0)
        bud(L, pts[-1], -70, 0.7, 0.85)
        blade(L, -0.4, -1.0, -108, 10.0, 2.2)
    lay, hold = bells_layout(body)
    return finish(earring('s11-drops', lay, 'drop'), hold, IDENT)


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s11-anklet', 'Lily of the Valley Anklet', 'anklet', SET,
           'Anklet chain with one small cast spray: two little bells and a bud (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s11_anklet(size=None):
    def body(L, B):
        pts = arc((-3.8, 0.3), (3.8, 0.3), 0.8, 12)
        raceme(L, B, pts, [(-1.9, 'S'), (1.8, 'S')])
    lay, hold = bells_layout(body)
    return finish(station('s11-anklet', 'anklet', lay), hold, IDENT)


@set_piece('s11-tiara', 'Lily of the Valley Tiara', 'tiara', SET,
           'Bridal tiara: arching stems rise from the band and fall away like a fountain, hung with graduated '
           'nodding bells and white stones between tall leaves, a large bell under the centre bud. '
           'For a stock tiara band.', bom=BOM['tiara'])
def build_s11_tiara(size=None):
    def body(L, B):
        top = 24.0
        stem(L, [[0, 1.2, 0.5], [0, top, 0.5]], 0.65)
        L.parts.append(M.sphere(1.25, 20).scale([1.0, 1.3, 0.85]).translate([0, top + 1.0, 0.8]))
        hang(L, B, [0, top - 4.0, 0.5], 'XL', -90, 40, drop=0.8)
        for sg_ in (-1, 1):
            # the main arch from the centre stem, falling outward with four bells
            pts = quad((0, top - 1.5), (sg_ * 12.0, top + 2.0), (sg_ * 20.0, 8.0), 26)
            raceme(L, B, pts[3:], [(sg_ * 6.5, 'L'), (sg_ * 11.5, 'L'), (sg_ * 15.5, 'M'), (sg_ * 18.6, 'M')])
            # outer sprays: each rises from the rail and arches outward
            for x0, h, w, spec in ((24.0, 18.0, 13.0, (('M', 0.45), ('M', 0.68), ('S', 0.88))),
                                   (44.0, 12.0, 11.0, (('S', 0.5), ('S', 0.8)))):
                pts = quad((sg_ * x0, 1.2), (sg_ * (x0 + 1.0), h + 5.0), (sg_ * (x0 + w), h - 5.0), 24)
                stem(L, pts, 0.55)
                for s, f in spec:
                    hang(L, B, pts[int(f * 23)], s, -90, 30, drop=1.0)
                bud(L, pts[-1], -90, 0.8, 0.9)
            # tall leaves standing up from the rail between the sprays
            for x0, ln, lean in ((9.0, 13.0, 6), (20.0, 17.0, -4), (36.0, 14.0, -6), (56.0, 9.0, -8)):
                blade(L, sg_ * x0, 1.4, 90 + sg_ * lean, ln, 2.8)
    lay, hold = bells_layout(body)
    return finish(tiara('s11-tiara', lay), hold, HeadArc(SIZES['head_front_r']))
