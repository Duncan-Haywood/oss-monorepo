"""Set s07, "Rose Garden": sculpted silver roses, rosebuds and veined leaves with dew-drop stones.

Theme: an English rose garden after rain. The metal does the work: every rose is grown from shell
petals on a golden-angle spiral round a furled heart (helper adapted from new/b10.py), with closed
rosebuds wrapped in sepals and veined, softly serrated leaves. Small pink and white stones sit on the
leaves and between the blooms like dew drops.
Scale ladder (rose scale s, ~13*s mm across):
  XL  rose s=0.78                     (statement ring, pendant, tiara centre)
  L   rose s=0.60                     (cluster centre, cuff, toi et moi, drops)
  M   rose s=0.46                     (bypass, studs, stations, tiara)
  S   rosebud (closed, ~4 mm)         (stacker, eternity, anklet, bangle, tiara ends)
Palette: polished silver, pink and white dew drops, a touch of blush.
"""
import math
import numpy as np
import shapely.affinity as sa
from pieces import *  # noqa: F401,F403

SET = 's07'
THEME = 'Rose Garden'
ROSE_S = dict(XL=0.78, L=0.60, M=0.46)


# ------------------------------------------------------------------ motifs

def _shell_petal(rk, span_deg, H, lean0, lean1, t=1.0, roll=0.5, z0=0.0, flare=0.0):
    """one rose petal as a curved shell laid on a cone round the centre (from new/b10.py)."""
    W = math.radians(span_deg) * rk
    ol = petal_outline(H, W, a=0.62, b=0.3)
    ol = sa.affine_transform(ol, [0, 1, 1, 0, 0, 0])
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
        R = R + z * np.cos(lean)
        Z = Z - z * np.sin(lean)
        phi = x / rk
        return np.stack([R * np.cos(phi), R * np.sin(phi), Z], 1)
    return m.warp_batch(f)


def rose_metal(s=0.6, n=13, phase=0.0, t=1.05, d=0.3, open_=0.85, seed=3, h0=4.0, l1=(-24, 96), l0=(-6, 32),
               bud_z=2.2, r_in=1.0, rollk=1.0, flarek=1.0, hub=1.3):
    """sculpted open garden rose, base z=0, about 13*s mm across (adapted from b10_rose2)."""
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
        roll = (0.25 + 0.8 * u) * s * rollk
        parts.append(_shell_petal(rk, span, H, lean0, lean1, t, roll, flare=0.7 * u * s * flarek)
                     .rotate([0, 0, phase + ga * k + 10 * rng.standard_normal()]))
    rh = (r_in + d * n) * s
    parts.append(M.sphere(1.0, 48).scale([rh, rh, hub * s]))
    bz = bud_z * s
    bud = M.sphere(1.25 * s, 32).scale([1, 1, 1.1]).translate([0, 0, bz])
    pts = [[1.18 * s * (1 - 0.8 * v) * math.cos(phase + 6.0 * v), 1.18 * s * (1 - 0.8 * v) * math.sin(phase + 6.0 * v),
            bz + 1.1 * s * (0.15 + 0.85 * v ** 0.7)] for v in np.linspace(0, 1, 36)]
    if s >= 0.55:
        bud = bud - capsule_chain(pts, 0.2, 8)
    parts.append(bud)
    parts.append(M.cylinder(bz, 1.0 * s, 1.0 * s, 24))
    return union(parts)


def _scroll(r0=0.45, pitch=1.75, turns=1.25, t=1.0, h_in=2.5, h_out=2.9, n=160, K=24):
    """furled heart: a wall wound on an Archimedean spiral, rim rounded (from new/b10.py b10_scroll)."""
    th = np.linspace(0, 2 * np.pi * turns, n)
    V = []
    for a in th:
        u = a / th[-1]
        r = r0 + pitch * a / (2 * np.pi)
        h = h_in + (h_out - h_in) * u
        prof = superellipse(0.0, h / 2, t / 2, h / 2, 5.0, K)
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
    return union([m, M.cylinder(h_in - 0.15, r0 + 0.55, r0 + 0.35, 32)])


def small_rose_metal(D=7.0, phase=0.0):
    """compact carved rose for small pieces: a furled spiral heart inside two rings of cupped petals.
    Thick, simple shapes that cast cleanly where the shell-petal rose would cast thin."""
    Lp = D * 0.42
    layers = [dict(n=5, L=Lp, W=Lp * 1.1, t=1.0, tilt=16, cup=0.12, cross=0.18, shape=ROUND, groove=False, rot=phase),
              dict(n=5, L=Lp * 0.78, W=Lp * 0.95, t=1.0, tilt=34, rot=phase + 36, z=0.45, cup=0.15, cross=0.25,
                   shape=ROUND, groove=False)]
    m, _ = flower3d(layers)
    sc = _scroll(r0=0.3, pitch=D * 0.1, turns=1.6, t=1.0, h_in=1.7 + D * 0.08, h_out=1.4 + D * 0.08, n=120, K=16)
    return union([m, sc.rotate([0, 0, phase]).translate([0, 0, 0.4]), M.cylinder(1.4, D * 0.22, D * 0.18, 32)])


def rose(L, size='L', x=0.0, y=0.0, rot=0.0, z=0.0, seed=3):
    if size in ('M', 'MS'):
        L.put(small_rose_metal(8.5 if size == 'M' else 7.0, rot), x=x, y=y, z=z)
        return
    s = ROSE_S[size]
    n = {'XL': 13, 'L': 12}[size]
    # no tip flare and half the edge roll of b10: the flared rims sheared the petal plates thin (5-7%)
    L.put(rose_metal(s, n=n, phase=rot, seed=seed, t=1.1, rollk=0.5, flarek=0.0), x=x, y=y, z=z)


def bud_metal(h=1.0, sepals=True):
    """closed rosebud ~4.2*h mm across: two rings of furled petals round a domed heart with a spiral seam,
    cupped by five slim sepals."""
    layers = [dict(n=5, L=2.4 * h, W=2.5 * h, t=0.95, tilt=30, cup=0.3, cross=0.6, shape=ROUND, groove=False),
              dict(n=4, L=1.9 * h, W=2.1 * h, t=0.95, tilt=60, rot=36, z=0.5 * h, cup=0.3, cross=0.7, shape=ROUND,
                   groove=False)]
    m, _ = flower3d(layers)
    hz = 1.45 * h
    dome = M.sphere(1.05 * h, 24).scale([1, 1, 1.15]).translate([0, 0, hz])
    if h >= 1.0:
        pts = [[0.95 * h * (1 - 0.8 * v) * math.cos(5.5 * v), 0.95 * h * (1 - 0.8 * v) * math.sin(5.5 * v),
                hz + 1.0 * h * (0.2 + 0.8 * v ** 0.7)] for v in np.linspace(0, 1, 30)]
        dome = dome - capsule_chain(pts, 0.17, 8)
    parts = [m, dome]
    if sepals:
        sep = petal3d(2.9 * h, 1.0 * max(h, 1.0), 0.95, dict(a=0.5, b=0.5), 4, 0.0, 0.0, False)
        for i in range(5):
            parts.append(sep.rotate([0, 0, 18 + 72 * i]))
    return union(parts)


def bud(L, x=0.0, y=0.0, rot=0.0, h=1.0, sepals=True, z=0.0):
    L.put(bud_metal(h, sepals), x=x, y=y, rot=rot, z=z)


def rleaf(L, length, x, y, rot, dew=None, color='pink', at=0.55, width=None):
    """veined, softly serrated rose leaf from (x, y) pointing along rot; optional dew-drop stone on it."""
    W = width or length * 0.54
    t = 0.95
    L.put(leaf3d(length, W, t, 0.12, 0, 0.22, True), x=x, y=y, rot=rot)
    if dew:
        lx, ly = at * length, 0.0
        h = 0.15 * length * at ** 2
        c, s_ = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        L.seat('bezel', dew, x + c * lx - s_ * ly, y + s_ * lx + c * ly, h + t + 0.43 * dew + 0.15, color)


def dew(L, d, x, y, color='pink', z=None):
    """a dew-drop stone on its own little bezel post between blooms."""
    zz = z if z is not None else 0.45 + 0.43 * d
    L.put(M.cylinder(zz, 0.45 * d + 0.55, 0.45 * d + 0.55, 24), x=x, y=y)
    L.seat('bezel', d, x, y, zz, color)


# ------------------------------------------------------------------ rings (6)

@set_piece('s07-ring-statement', 'Rose Garden Statement Ring', 'ring', SET,
           'One full sculpted garden rose, thirteen spiralling petals round a furled heart, on veined leaves '
           'holding pink and white dew drops.')
def build_s07_ring_statement(size=6.0):
    def lay(L):
        rose(L, 'XL', rot=20)
        rleaf(L, 6.4, 5.4, 1.6, 18, 2.0, 'pink', 0.62)
        rleaf(L, 6.0, -5.4, -1.6, 198, 1.5, 'white', 0.62)
        rleaf(L, 4.8, 5.2, -1.4, -24)
        rleaf(L, 4.6, -5.2, 1.4, 156)
    return ring('s07-ring-statement', lay, size, 'taper', w_top=3.2, t_top=1.8)


@set_piece('s07-ring-cluster', 'Rose Garden Posy Ring', 'ring', SET,
           'A posy: one open rose between two rosebuds, leaves tucked between, a pink dew drop at each side.')
def build_s07_ring_cluster(size=6.0):
    def lay(L):
        rose(L, 'L', rot=40, seed=5)
        bud(L, -6.4, -0.4, 90, 0.95)
        bud(L, 6.4, 0.4, -90, 0.95)
        rleaf(L, 4.4, 3.4, 2.6, 40)
        rleaf(L, 4.4, -3.4, -2.6, 220)
        dew(L, 1.8, 4.4, -2.6, 'pink')
        dew(L, 1.8, -4.4, 2.6, 'pink')
    return ring('s07-ring-cluster', lay, size, 'split', gap_top=3.6)


@set_piece('s07-ring-half-eternity', 'Rosebud Half Eternity', 'ring', SET,
           'Seven rosebuds across the top with small white and pink dew drops between them.')
def build_s07_ring_half_eternity(size=6.0):
    def lay(L):
        for i in range(7):
            x = (i - 3) * 4.6
            bud(L, x, 0, 90 + i * 31, 0.82, sepals=False)
        for i in range(6):
            x = (i - 2.5) * 4.6
            dew(L, 1.5, x, 0, 'white' if i % 2 else 'pink')
    return ring('s07-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.2, t_bot=1.5, t_top=1.6)


@set_piece('s07-ring-stacker', 'Rosebud Stacker', 'ring', SET, 'Dainty band with one rosebud on two veined leaves, a pink dew drop at each leaf tip.')
def build_s07_ring_stacker(size=6.0):
    def lay(L):
        bud(L, 0, 0, 90, 0.85, sepals=False)
        rleaf(L, 3.6, 1.6, 0.1, 4, width=1.9)
        rleaf(L, 3.6, -1.6, -0.1, 184, width=1.9)
        dew(L, 1.5, 5.4, 0.25, 'pink')
        dew(L, 1.5, -5.4, -0.25, 'pink')
    return ring('s07-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s07-ring-bypass', 'Rose and Bud Bypass Ring', 'ring', SET,
           'Open bypass stem: an open rose on one end, a closed rosebud on the other, a leaf with a dew drop between.')
def build_s07_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); rose(L, 'M', rot=10, seed=8); return union(L.parts), L.seats
    def end_b():
        L = Layout(); bud(L, 0, 0, 0, 1.05)
        rleaf(L, 4.4, -1.4, 0.4, 175, 1.5, 'pink', 0.6, width=2.6)
        return union(L.parts), L.seats
    return bypass('s07-ring-bypass', size, end_a, end_b, leaves=False, y_sep=3.2)


@set_piece('s07-ring-toi-et-moi', 'Rose and Dew Toi et Moi', 'ring', SET,
           'Toi et moi: a sculpted rose beside a pink pear dew drop, joined by a veined leaf.')
def build_s07_ring_toi_et_moi(size=6.0):
    def lay(L):
        rose(L, 'L', -3.6, 0.6, 70, seed=11)
        rleaf(L, 5.0, -0.6, -1.8, -30)
        L.put(M.cylinder(1.5, 1.6, 1.6, 24), x=4.6, y=-0.6)
        L.seats.append(dict(kind='prong', shape='pear', d=(6, 4), pos=(4.6, -0.6, 1.9), rot=-60, color='pink'))
    return ring('s07-ring-toi-et-moi', lay, size, 'taper', w_top=3.0, t_top=1.8)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s07-cuff-rambler', 'Rambling Rose Cuff', 'bracelet', SET,
           'Cuff with a rambling stem across the top: three open roses, rosebuds at the ends, leaves with dew drops.')
def build_s07_cuff_rambler(size=None):
    def lay(L):
        xs = np.linspace(-30, 30, 80)
        L.put(capsule_chain([[x, 1.4 * math.sin(x / 5.0), 0.25] for x in xs], 0.5, 10))
        rose(L, 'L', 0, 0, 30, seed=4)
        for sg_ in (-1, 1):
            rose(L, 'M', sg_ * 13.5, 1.4 * math.sin(sg_ * 13.5 / 5.0), 70 * sg_, seed=6 + sg_)
            bud(L, sg_ * 25.5, 1.4 * math.sin(sg_ * 25.5 / 5.0), 90, 1.0)
            rleaf(L, 5.4, sg_ * 6.0, 1.2, 90 - 60 * sg_, 1.8, 'pink', 0.6)
            rleaf(L, 4.6, sg_ * 7.2, -1.2, -90 + 60 * sg_)
            rleaf(L, 4.4, sg_ * 19.5, 0.0, 70 if sg_ > 0 else 250, 1.5, 'white', 0.6)
            rleaf(L, 4.0, sg_ * 20.5, 0.0, -60 if sg_ > 0 else 120)
    return cuff('s07-cuff-rambler', lay, w=4.2, t=1.6)


@set_piece('s07-bangle-buds', 'Rosebud Bangle', 'bracelet', SET,
           'Slim closed bangle with eight rosebuds round it, each on a pair of leaves, pink and white dew drops between.')
def build_s07_bangle_buds(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.5 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            bud(L, x, 0, 90 + i * 40, 0.9, sepals=False)
            rleaf(L, 3.4, x + 1.5, 0, 0, width=1.8)
            rleaf(L, 3.4, x - 1.5, 0, 180, width=1.8)
            xd = x + math.pi * R / 8
            if xd > math.pi * R: xd -= 2 * math.pi * R
            dew(L, 1.5, xd, 0, 'pink' if i % 2 else 'white')
    return bangle('s07-bangle-buds', lay, w=2.8, t=1.6)


@set_piece('s07-chain-bracelet', 'Rose Garden Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one rose station on a leaf with a pink dew drop (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s07_chain_bracelet(size=None):
    def lay(L):
        rose(L, 'M', rot=30, seed=9)
        rleaf(L, 4.4, 1.6, -2.0, -40, 1.5, 'pink', 0.62)
    return station('s07-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s07-pendant', 'Rose Garden Pendant', 'necklace', SET,
           'Full sculpted garden rose on two veined leaves, a pink dew drop on one, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s07_pendant(size=None):
    def lay(L):
        rose(L, 'XL', rot=50, seed=13)
        rleaf(L, 6.0, 2.4, -3.6, -55, 2.0, 'pink', 0.62)
        rleaf(L, 5.4, -2.4, -3.6, -125, 1.5, 'white', 0.62)
    return pendant('s07-pendant', lay)


@set_piece('s07-station-necklace', 'Rose Garden Bar Necklace', 'necklace', SET,
           'A bar of rose, bud, rose with leaves and dew drops, on a 16 in chain.', bom=BOM['necklace16'])
def build_s07_station_necklace(size=None):
    def lay(L):
        rose(L, 'M', -6.4, 0, 20, seed=2)
        bud(L, 0, 0, 90, 1.0)
        rose(L, 'M', 6.4, 0, 120, seed=3)
        dew(L, 1.5, -3.2, -2.1, 'pink'); dew(L, 1.5, 3.2, -2.1, 'white')
    return station('s07-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s07-studs', 'Rose Garden Studs', 'earrings', SET, 'Small sculpted rose studs (pair).',
           bom=BOM['stud'], qty=2)
def build_s07_studs(size=None):
    return earring('s07-studs', lambda L: rose(L, 'M', rot=15, seed=21), 'stud')


@set_piece('s07-drops', 'Rose Garden Drops', 'earrings', SET,
           'Rosebud above a carved rose with a pink dew-drop leaf, on ear wires (pair).', bom=BOM['drop'], qty=2)
def build_s07_drops(size=None):
    def lay(L):
        rose(L, 'M', 0, -3.2, 40)
        bud(L, 0, 2.6, 0, 0.95, sepals=False)
        rleaf(L, 4.2, 1.0, 0.4, 25, 1.5, 'pink', 0.62, width=2.6)
    return earring('s07-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s07-anklet', 'Rosebud Anklet', 'anklet', SET,
           'Anklet chain with a station of two rosebuds and a pink dew drop (9 in chain, 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s07_anklet(size=None):
    def lay(L):
        bud(L, -2.6, 0, 90, 1.0, sepals=False)
        bud(L, 2.6, 0, 30, 1.0, sepals=False)
        dew(L, 1.8, 0, -1.4, 'pink')
    return station('s07-anklet', 'anklet', lay)


@set_piece('s07-tiara', 'Rose Garden Tiara', 'tiara', SET,
           'A rose garland rising to a full centre rose: open roses, rosebuds and leaves with dew drops, '
           'for a stock tiara band.', bom=BOM['tiara'])
def build_s07_tiara(size=None):
    def lay(L):
        # scrolling stem along the top of the rail
        xs = np.linspace(-60, 60, 160)
        top = lambda x: 4.0 + 6.0 * max(0.0, 1 - abs(x) / 40.0) ** 1.5
        for x in range(-56, 57, 8):
            ax = abs(x)
            h = top(x) + (3.0 if ax == 0 else 0.0)
            if ax == 0:
                rose(L, 'XL', x, h, 0, seed=1)
            elif ax <= 16:
                rose(L, 'L', x, h, x * 9, seed=ax)
            elif ax <= 32:
                rose(L, 'M', x, h, x * 9, seed=ax)
            else:
                bud(L, x, h, 90, 1.0)
            L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.0, h - 1.0), 0.5]], 0.6, 10))
        for x in (-12, -4, 4, 12, -28, -20, 20, 28, -44, 44):
            sg_ = 1 if x > 0 else -1
            h = top(x) - 1.6
            rleaf(L, 5.0 if abs(x) < 30 else 4.4, x, h, 90 - 50 * sg_,
                  1.5 if abs(x) in (12, 28) else None, 'pink' if abs(x) == 12 else 'white', 0.6)
    return tiara('s07-tiara', lay)
