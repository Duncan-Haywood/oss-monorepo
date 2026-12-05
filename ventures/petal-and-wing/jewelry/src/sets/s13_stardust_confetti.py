"""Set s13, "Stardust Confetti": organic scattered clusters of round stones.

Theme: playful sparkle. Every piece is built from the same confetti cluster: pastel rounds of mixed sizes
(1.5-4 mm) packed loosely at staggered heights on an organic plate, with granulated silver dots (0.9 mm)
packed in between the stones as if they were stones too. One motif at a ladder of scales:
  XL  13 stones 1.5-4 mm + 9 dots, about 16 x 13 mm   (statement ring, pendant, tiara centre)
  L    8 stones 1.5-3.5 mm + 6 dots, about 11 x 9 mm  (bypass, cuff centre, tiara)
  M    5 stones 1.5-3 mm + 4 dots, about 8 x 7 mm     (toi et moi, studs, stations, cuff)
  S    3 stones 1.5-2.5 mm + 3 dots, about 6 x 5 mm   (stacker, bangle, anklet)
Palette: pink, lavender, aqua, mint, peach, yellow, blush, with white sparks.
The stone packer is a relaxed (repel + pull) packing adapted from overrides/confetti-cluster.py,
extended with granule particles so the dots fill the gaps organically.
"""
from pieces import *  # noqa: F401,F403

SET = 's13'
THEME = 'Stardust Confetti'

LEADS = ['pink', 'aqua', 'lavender', 'peach', 'mint', 'yellow']
PAL = ['pink', 'lavender', 'aqua', 'mint', 'peach', 'yellow', 'blush', 'white']
GRAN_D = 0.9          # granulated dot diameter
GAP_SS = 0.95         # girdle-to-girdle clearance between stones (prong tips sit ~0.6 mm out)
GAP_SG = 0.45         # stone to dot
GAP_GG = 0.25         # dot to dot

LADDER = dict(
    XL=([4.0, 3.0, 3.0, 2.5, 2.5, 2.5, 2.0, 2.0, 2.0, 1.8, 1.8, 1.5, 1.5], 9),
    L=([3.5, 3.0, 2.5, 2.5, 2.0, 1.8, 1.5, 1.5], 6),
    M=([3.0, 2.5, 2.0, 1.8, 1.5], 4),
    S=([2.5, 2.0, 1.5], 3),
)

_PACK = {}


def relax_pack(sizes, n_gran, aspect=1.25, seed=1, iters=1500):
    """Pack round stones and granule dots: pairwise repulsion to the required clearance, a pull toward
    an elliptical centre (aspect = x/y stretch). Returns centres (n,2) and diameters, stones first."""
    key = (tuple(sizes), n_gran, aspect, seed)
    if key in _PACK:
        return _PACK[key]
    rng = np.random.default_rng(seed)
    d = np.array(list(sizes) + [GRAN_D] * n_gran, float)
    is_g = np.array([False] * len(sizes) + [True] * n_gran)
    n = len(d)
    P = rng.normal(0, 2.5, (n, 2)) * np.array([aspect, 1.0])
    P[0] = 0
    gap = np.where(is_g[:, None] & is_g[None, :], GAP_GG,
                   np.where(is_g[:, None] | is_g[None, :], GAP_SG, GAP_SS))
    need = (d[:, None] + d[None, :]) / 2 + gap
    np.fill_diagonal(need, 0)
    for it in range(iters):
        D = P[None, :, :] - P[:, None, :]           # D[i,j] = P[j]-P[i]
        dist = np.hypot(D[..., 0], D[..., 1]) + 1e-9
        over = np.clip(need - dist, 0, None)
        np.fill_diagonal(over, 0)
        push = (over / dist * 0.5)[..., None] * D
        F = -push.sum(1)
        if it < iters - 300:
            F -= 0.02 * P * np.array([1.0 / aspect, aspect])
        F[0] -= 0.15 * P[0]
        P = P + F
    P -= P[: len(sizes)].mean(0)
    _PACK[key] = (P, d, is_g)
    return _PACK[key]


def min_gap(sizes, n_gran, aspect, seed):
    P, d, g = relax_pack(sizes, n_gran, aspect, seed)
    out = []
    for i in range(len(d)):
        for j in range(i + 1, len(d)):
            out.append(np.hypot(*(P[i] - P[j])) - (d[i] + d[j]) / 2
                       - (GAP_GG if g[i] and g[j] else GAP_SG if g[i] or g[j] else GAP_SS))
    return min(out)


def confetti(sizes, n_gran, seed=1, aspect=1.25, colors=None, flat=False, plate_t=0.95, stagger=0.55, rim=1.3, lead='pink'):
    """One confetti cluster as (metal, seats) in a local frame. flat=True (pendants, studs, stations, tiara)
    raises the stones so the prong heads stay above the plate's flat back."""
    P, d, is_g = relax_pack(sizes, n_gran, aspect, seed)
    rng = np.random.default_rng(seed + 77)
    cols = colors or PAL
    off = int(rng.integers(0, len(cols)))
    L = Layout()
    discs, dots = [], []
    ns = len(sizes)
    ext = np.abs(P).max(0) + 1.0
    for i in range(len(d)):
        x, y = float(P[i, 0]), float(P[i, 1])
        if is_g[i]:
            dots.append(M.sphere(GRAN_D / 2, 14).translate([x, y, plate_t - 0.05]))
            discs.append(sg.Point(x, y).buffer(GRAN_D / 2 + 0.05, 24))
            continue
        di = d[i]
        dome = max(0.0, 1 - (x / ext[0]) ** 2 - (y / ext[1]) ** 2)
        st = float(rng.uniform(0, stagger))
        extra = 0.35 * dome + st
        if flat and di >= 2.3:
            extra = max(extra, 1.75 - plate_t)        # prong head stub stays above the back
        col = lead if (i == 0 and lead and not colors) else cols[(off + 3 * i) % len(cols)]
        L.seat('prong4' if di < 3.5 else 'prong6', di, x, y, plate_t + fz(di) + extra, col, 'dome_gran')
        discs.append(sg.Point(x, y).buffer(di / 2 + 0.1, 32))
    base = so.unary_union(discs).buffer(rim, 32).buffer(-(rim - 0.15), 32)
    if flat:
        pl = plate(base, plate_t, refine=None)
    else:
        pl = plate(base, plate_t + 0.5, z0=-0.5, refine=None)
    L.put(union([pl] + dots))
    return union(L.parts), L.seats


def cl(L, size='M', x=0.0, y=0.0, rot=0.0, seed=1, aspect=1.25, flat=False, colors=None, **kw):
    sizes, ng = LADDER[size]
    m, s = confetti(sizes, ng, seed, aspect, colors, flat, **kw)
    L.put(m, s, x=x, y=y, rot=rot)


def scatter(L, sizes, n_gran, aspect, seed, x=0.0, y=0.0, rot=0.0, flat=False, colors=None, **kw):
    m, s = confetti(sizes, n_gran, seed, aspect, colors, flat, **kw)
    L.put(m, s, x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s13-ring-statement', 'Stardust Confetti Statement Ring', 'ring', SET,
           'A big organic cluster of thirteen pastel rounds (1.5-4 mm) at staggered heights, '
           'with granulated silver dots sprinkled between them.')
def build_s13_ring_statement(size=6.0):
    return ring('s13-ring-statement', lambda L: cl(L, 'XL', seed=3, aspect=1.2), size, 'taper', w_top=3.4, t_top=1.8)


@set_piece('s13-ring-toi-et-moi', 'Stardust Confetti Toi et Moi', 'ring', SET,
           'Two small confetti clusters side by side on a split shank, one pink-led, one aqua-led.')
def build_s13_ring_toi_et_moi(size=6.0):
    def lay(L):
        cl(L, 'M', -3.9, 1.9, 15, seed=5, colors=['pink', 'peach', 'lavender', 'white', 'yellow'])
        cl(L, 'M', 3.9, -1.9, -15, seed=9, colors=['aqua', 'mint', 'lavender', 'white', 'blush'])
    return ring('s13-ring-toi-et-moi', lay, size, 'split', gap_top=4.2)


@set_piece('s13-ring-half-eternity', 'Stardust Confetti Half Eternity', 'ring', SET,
           'A low trail of small pastel stones and silver dots scattered across the top half of a slim band.')
def build_s13_ring_half_eternity(size=6.0):
    def lay(L):
        scatter(L, [2.5, 2.0, 2.0, 2.0, 1.8, 1.8, 1.8, 1.5, 1.5, 1.5, 1.5], 9, 3.6, 21, stagger=0.4)
    return ring('s13-ring-half-eternity', lay, size, 'slim', w_top=2.4)


@set_piece('s13-ring-stacker', 'Stardust Confetti Stacker', 'ring', SET,
           'Dainty band with a tiny cluster of three stones and three silver dots.')
def build_s13_ring_stacker(size=6.0):
    return ring('s13-ring-stacker', lambda L: cl(L, 'S', seed=4, aspect=1.4), size, 'slim',
                w_bot=1.6, w_top=1.9, t_bot=1.4, t_top=1.5)


@set_piece('s13-ring-bypass', 'Stardust Confetti Bypass Ring', 'ring', SET,
           'Open bypass wire ending in two confetti clusters, a larger and a smaller.')
def build_s13_ring_bypass(size=6.0):
    def end_a():
        return confetti(LADDER['M'][0], 4, 12, 1.2)
    def end_b():
        return confetti(LADDER['S'][0], 3, 13, 1.2)
    return bypass('s13-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s13-ring-sprinkles', 'Stardust Sprinkles Eternity', 'ring', SET,
           'Full eternity of 2.5 mm pastel stones at alternating heights, each pair split by two silver dots.')
def build_s13_ring_sprinkles(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        C = 2 * math.pi * R
        n = int(C // 5.1)
        cols = ['pink', 'aqua', 'peach', 'lavender', 'mint', 'yellow', 'blush']
        for i in range(n):
            x = (i * C / n + math.pi * R) % C - math.pi * R
            L.seat('prong4', 2.5, x, 0, 0.35 + fz(2.5) - 0.2 + (0.3 if i % 2 else 0.0), cols[i % len(cols)], 'dome_gran')
            xg = x + C / n / 2
            for dy in (-0.5, 0.5):
                L.put(M.sphere(0.45, 14).translate([xg, dy, 0.45]))
    return ring('s13-ring-sprinkles', lay, size, 'slim', w_bot=1.9, w_top=2.0, t_bot=1.5, t_top=1.5)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s13-cuff', 'Stardust Confetti Cuff', 'bracelet', SET,
           'Cuff with a trail of confetti clusters across the top, largest in the middle.')
def build_s13_cuff(size=None):
    def lay(L):
        for i, (s, x) in enumerate([('S', -27), ('M', -18.5), ('M', -9.5), ('L', 0.5), ('M', 10.5), ('M', 19.5), ('S', 28)]):
            cl(L, s, x, 0.6 * (1 if i % 2 else -1), i * 37, seed=30 + i, aspect=1.15, lead=LEADS[(i + 3) % 6])
    return cuff('s13-cuff', lay, w=4.4, t=1.7)


@set_piece('s13-bangle', 'Stardust Confetti Bangle', 'bracelet', SET,
           'Slim closed bangle with eight small confetti clusters spaced round it, each led by a different pastel.')
def build_s13_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            cl(L, 'M', x, 0, 0, seed=40 + i, aspect=1.6, lead=LEADS[i % 6])
    return bangle('s13-bangle', lay, w=3.0, t=1.6)


@set_piece('s13-chain-bracelet', 'Stardust Confetti Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one confetti cluster station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s13_chain_bracelet(size=None):
    return station('s13-chain-bracelet', 'bracelet', lambda L: cl(L, 'M', seed=50, aspect=1.4, flat=True))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s13-pendant', 'Stardust Confetti Pendant', 'necklace', SET,
           'Big confetti cluster pendant, thirteen pastel stones and silver dots, on an 18 in chain.', bom=BOM['necklace18'])
def build_s13_pendant(size=None):
    return pendant('s13-pendant', lambda L: cl(L, 'XL', seed=26, aspect=0.85, flat=True))


@set_piece('s13-station-necklace', 'Stardust Confetti Bar Necklace', 'necklace', SET,
           'A scattered bar of pastel stones and silver dots on a 16 in chain.', bom=BOM['necklace16'])
def build_s13_station_necklace(size=None):
    return station('s13-station-necklace', 'necklace',
                   lambda L: scatter(L, [3.0, 2.5, 2.0, 2.0, 1.8, 1.8, 1.5, 1.5], 7, 3.0, 70, flat=True))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s13-studs', 'Stardust Confetti Studs', 'earrings', SET,
           'Tiny confetti cluster studs (pair).', bom=BOM['stud'], qty=2)
def build_s13_studs(size=None):
    return earring('s13-studs', lambda L: cl(L, 'S', seed=80, aspect=1.1, flat=True), 'stud')


@set_piece('s13-drops', 'Stardust Confetti Drops', 'earrings', SET,
           'Tall confetti cluster drops (pair) on ear wires.', bom=BOM['drop'], qty=2)
def build_s13_drops(size=None):
    return earring('s13-drops', lambda L: cl(L, 'M', seed=87, aspect=0.6, flat=True), 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s13-anklet', 'Stardust Confetti Anklet', 'anklet', SET,
           'Anklet chain with one small scattered station (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s13_anklet(size=None):
    return station('s13-anklet', 'anklet', lambda L: scatter(L, [2.5, 2.0, 1.8, 1.5], 4, 2.2, 100, flat=True,
                                                      colors=['aqua', 'pink', 'lavender', 'yellow']))


@set_piece('s13-tiara', 'Stardust Confetti Tiara', 'tiara', SET,
           'Confetti clusters rising on slender wires to a big centre cluster, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s13_tiara(size=None):
    def lay(L):
        spots = [(0, 'XL', 15.0), (-15, 'L', 11.0), (15, 'L', 11.5), (-29, 'M', 8.0), (29, 'M', 7.5),
                 (-42, 'M', 6.0), (42, 'M', 6.5), (-54, 'S', 4.5), (54, 'S', 4.8)]
        for i, (x, s, h) in enumerate(spots):
            cl(L, s, x, h, i * 41, seed=110 + i, aspect=1.1, flat=True)
            L.put(capsule_chain([[x, 1.0, 0.5], [x, h - 1.0, 0.5]], 0.55, 10))
        # loose silver dots and a few sparks rising between the clusters
        for x, h in [(-8, 5.0), (8, 5.5), (-22, 4.0), (22, 4.2), (-35.5, 3.6), (35.5, 3.4), (-48, 3.0), (48, 3.1)]:
            L.put(capsule_chain([[x, 1.0, 0.5], [x, h - 0.6, 0.5]], 0.5, 10))
            L.put(M.sphere(0.75, 16).translate([x, h, 0.75]))
    return tiara('s13-tiara', lay)


if __name__ == '__main__':
    for k, (s, g) in LADDER.items():
        P, d, _ = relax_pack(s, g)
        print(k, 'min gap', round(min_gap(s, g, 1.25, 1), 3), 'extent', np.round(np.ptp(P, 0) + 2, 1))
