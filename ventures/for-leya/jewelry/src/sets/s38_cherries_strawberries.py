"""Set s38, "Cherries & Strawberries": sweet summer fruit in silver and ruby.

Motif language (three motifs, one orchard):
  * cherry pair: two bezel-set ruby rounds (the cherries) hanging from two curved wire stems
    that meet under a single leaf;
  * strawberry: a domed metal berry, wide at the shoulders and soft at the tip, with a texture of
    teardrop seed dimples and a leafy five-sepal calyx and stalk laid over its top;
  * strawberry blossom: five round flat petals with a yellow centre, the filler between fruit.
Scale ladder, so the big and small pieces clearly match:
  XL  cherries 5 mm   strawberry 7.6 x 9.0 mm   (statement ring, pendant, tiara centre)
  L   cherries 4 mm   strawberry 6.0 x 7.2 mm   (cocktail, drops, cuff, tiara)
  M   cherries 3 mm   strawberry 4.6 x 5.4 mm   (bands, studs, stations)
  S   cherries 2.5 mm strawberry 3.6 x 4.2 mm   (stacker, anklet, bangle)
Palette: ruby (cherries), yellow (blossom centres), pink and blush accents, metal greenery.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's38'
THEME = 'Cherries & Strawberries'

CHERRY = dict(XL=5.0, L=4.0, M=3.0, S=2.5)                                  # ruby diameter
STRAW = dict(XL=(7.6, 9.0, 1.7), L=(6.0, 7.2, 1.45), M=(4.6, 5.4, 1.15), S=(3.6, 4.2, 0.9))  # w, h, dome
BLOOM = dict(L=(3.6, 3.3, 2.5), M=(3.0, 2.7, 2.0), S=(2.3, 2.1, 1.5))           # petal L, W, centre d
BASE_T = 0.8


# ------------------------------------------------------------------ motifs

def _bez(p0, p1, p2, n=9):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2 = (np.asarray(p, float) for p in (p0, p1, p2))
    return (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t ** 2 * p2


def cherry_pair(size='M', color='ruby', leaf_on=True, color2=None, stem=1.7):
    """Two ruby cherries on curved stems meeting at the top (+y) under a leaf. Origin = stem junction."""
    d = CHERRY[size]
    r = 0.5 if d >= 4 else 0.46
    zc = 0.43 * d + 0.35                      # girdle height: the bezel's base sits at z = 0
    sx = d / 2 + 0.55
    sy = -(stem * d + 1.2)
    pts = [(-sx, sy + 0.25), (sx, sy - 0.25 * d)]  # one cherry hangs a little lower: less stiff
    parts, seats = [], []
    for i, (x, y) in enumerate(pts):
        a = _bez([x * 0.92, y + 0.4 * d, r + 0.05], [x * 1.15, y * 0.45, r + 0.05], [0, 0, r + 0.05])
        parts.append(capsule_chain(a, r, 10))
        seats.append(dict(kind='bezel', d=d, pos=(x, y, zc), color=(color2 or color) if i else color))
    parts.append(M.sphere(r * 1.35, 16).scale([1, 1, 0.8]).translate([0, 0, r + 0.05]))
    if leaf_on:
        lf = leaf(max(3.0, 1.15 * d + 0.6), max(1.7, 0.6 * d + 0.3)).rotate([0, 0, 38]).translate([0.15, 0.1, 0])
        parts.append(lf)
        parts.append(capsule_chain([[0, 0, r + 0.05], [-0.5, 0.9, r + 0.05]], r, 8))  # little stalk nub
    return union(parts), seats


def _g(y0):
    """width factor along the berry: rounded shoulders at the top (+y), softer narrow tip at the bottom."""
    u = (np.asarray(y0, float) + 1) / 2
    return 0.5 + 0.5 * u ** 0.55


def strawberry(size='M', seeds=True, calyx=True):
    """Domed strawberry, flat back at z = 0, calyx at the top (+y). Origin = berry centre."""
    w, h, c = STRAW[size]
    a, b = w / 2 / 0.86, h / 2
    t = np.linspace(0, 2 * np.pi, 120, endpoint=False)
    x0, y0 = np.cos(t), np.sin(t)
    outline = sg.Polygon(np.stack([a * _g(y0) * x0, b * y0], 1)).buffer(0)
    slab = plate(outline, BASE_T + 0.05, refine=None)
    dome = (M.sphere(1.0, 96) - M.cube([4, 4, 2]).translate([-2, -2, -2])).refine_to_length(0.06)

    def wf(P):
        P = np.asarray(P, float)
        return np.stack([a * _g(P[:, 1]) * P[:, 0], b * P[:, 1], BASE_T + c * P[:, 2]], 1)
    body = union([slab, dome.warp_batch(wf)])

    def height(X, Y):
        yy = np.clip(Y / b, -1, 1)
        xx = X / (a * _g(yy))
        return BASE_T + c * np.sqrt(np.clip(1 - xx ** 2 - yy ** 2, 0, 1))

    if seeds:
        sr = 0.32 if size in ('XL', 'L') else 0.27
        pitch = {'XL': 1.35, 'L': 1.25, 'M': 1.12, 'S': 1.05}[size]
        cut = []
        gold = math.pi * (3 - math.sqrt(5))
        n = int(math.pi * a * b * 0.8 / pitch ** 2) + 1
        for i in range(n * 2):
            rr = math.sqrt((i + 0.5) / (n * 2))
            th = i * gold
            u, v = rr * math.cos(th), rr * math.sin(th)
            if rr > 0.74 or v > (0.42 if size in ('XL', 'L') else 0.25):        # keep the rim solid; none under the calyx
                continue
            X, Y = a * float(_g(v)) * u, b * v
            Z = float(height(np.array([X]), np.array([Y]))[0])
            cut.append(M.sphere(sr, 12).scale([0.8, 1.25, 1.0]).translate([X, Y, Z + 0.02]))
        if cut:
            body = body - union(cut)
    parts = [body]
    if calyx:
        yc = b * (0.7 if size in ('XL', 'L') else 0.56)
        ls = 0.42 * w
        polys = [sg.Point(0, 0).buffer(0.16 * w + 0.25)]
        sep = ((-168, 0.95), (-128, 1.0), (-90, 0.85), (-52, 1.0), (-12, 0.95)) if size in ('XL', 'L') else \
            ((-155, 0.9), (-122, 1.0), (-90, 0.85), (-58, 1.0), (-25, 0.9))
        if size in ('XL', 'L'):
            sep += ((150, 0.55), (30, 0.55))
        for ang, k in sep:
            p = petal_outline(ls * k, max(1.3, 0.36 * ls * k), a=0.6, b=0.7)
            polys.append(sa.rotate(p, ang, origin=(0, 0)))
        cal = plate(so.unary_union(polys).buffer(0.08).buffer(-0.08), 0.95, refine=None).refine_to_length(0.3)

        def cw(P):
            P = np.asarray(P, float)
            rr = np.hypot(P[:, 0], P[:, 1])
            big = size in ('XL', 'L')
            Z = height(P[:, 0], P[:, 1] + yc) - (0.2 if big else 0.45) + (0.6 if big else 0.25) * np.clip(rr / ls, 0, 1) ** 2  # tips curl up off the berry
            return np.stack([P[:, 0], P[:, 1] + yc, P[:, 2] + Z], 1)
        parts.append(cal.warp_batch(cw))
        zs = float(height(np.array([0.0]), np.array([yc]))[0]) + 0.35
        sr2 = 0.46 if size in ('S', 'M') else 0.52
        parts.append(capsule_chain(_bez([0, yc, zs], [0.1, yc + 0.18 * h, zs - 0.1], [0.55, yc + 0.3 * h, sr2 + 0.05]), sr2, 10))
    return union(parts), []


def bloom(size='M', color='yellow'):
    pl, pw, d = BLOOM[size]
    k = 'prong4' if d >= 2.5 else 'bezel'
    if size == 'L':
        return blossom(d, k, color, 5, pl, pw, ROUND, 12)
    return floret(d, k, color, 5, pl, pw, shape=ROUND)


def centred(motif):
    """shift a motif so its metal's x/y bounding box is centred on the origin."""
    m, s = motif
    bb = m.bounding_box()
    cx, cy = (bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2
    return m.translate([-cx, -cy, 0]), [dict(q, pos=(q['pos'][0] - cx, q['pos'][1] - cy, q['pos'][2])) for q in s]


def put(L, motif, x=0.0, y=0.0, rot=0.0, z=0.0):
    m, s = motif
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def as_end(*items):
    """bypass end: (metal, seats) from (motif, x, y, rot) items."""
    L = Layout()
    for mo, x, y, r in items:
        put(L, mo, x, y, r)
    return union(L.parts), L.seats


def sprig(L, x, y, rot, length=3.4):
    L.put(leaf(length, length * 0.52), x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s38-ring-statement', 'Cherry Pair Statement Ring', 'ring', SET,
           'Two 5 mm ruby cherries on curved stems under a single leaf, laid across the finger.')
def build_s38_ring_statement(size=6.0):
    def lay(L):
        put(L, cherry_pair('XL', stem=1.0), -2.4, 0.0, 90)
    return ring('s38-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s38-ring-cocktail', 'Strawberry Blossom Cocktail Ring', 'ring', SET,
           'A seed-textured strawberry between two strawberry blossoms with pink centres.')
def build_s38_ring_cocktail(size=6.0):
    def lay(L):
        put(L, strawberry('L'), 0, -0.3)
        put(L, bloom('M', 'pink'), -5.3, -0.4, 20); put(L, bloom('M', 'pink'), 5.3, -0.4, -20)
    return ring('s38-ring-cocktail', lay, size, 'split', gap_top=4.4)


@set_piece('s38-ring-half-eternity', 'Cherry Blossom Half-Eternity Band', 'ring', SET,
           'Half band of 2.5 mm bezel-set ruby cherries alternating with tiny strawberry blossoms.')
def build_s38_ring_half_eternity(size=6.0):
    def lay(L):
        n, pitch = 9, 4.0
        for i in range(n):
            x = (i - (n - 1) / 2) * pitch
            if i % 2 == 0:
                L.seat('bezel', 2.5, x, 0, 0.43 * 2.5 + 0.35, 'ruby')
            else:
                put(L, bloom('S', 'yellow'), x, 0, i * 31)
    return ring('s38-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.2, t_bot=1.5, t_top=1.6)


@set_piece('s38-ring-stacker', 'Little Cherries Stacker', 'ring', SET,
           'Dainty band with a tiny pair of 2.5 mm ruby cherries and a leaf.')
def build_s38_ring_stacker(size=6.0):
    def lay(L):
        put(L, centred(cherry_pair('S', stem=1.0)), 0, 0, 90)
    return ring('s38-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s38-ring-bypass', 'Strawberry & Cherry Bypass Ring', 'ring', SET,
           'Open bypass ring: a strawberry on one end, a pair of ruby cherries on the other.')
def build_s38_ring_bypass(size=6.0):
    def end_a():
        return as_end((strawberry('M'), 0, 0, 0))
    def end_b():
        return as_end((centred(cherry_pair('M', stem=1.0)), 0, 0, 180))
    return bypass('s38-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s38-ring-garland', 'Strawberry Patch Garland Band', 'ring', SET,
           'Half band of three little strawberries with blossoms and leaves between.')
def build_s38_ring_garland(size=6.0):
    def lay(L):
        for x in (-8.4, 0, 8.4):
            put(L, strawberry('S'), x, 0, 0)
        for i, x in enumerate((-4.2, 4.2)):
            put(L, bloom('S', 'pink'), x, 0.2, 20 + 30 * i)
    return ring('s38-ring-garland', lay, size, 'slim', w_top=2.2)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s38-cuff', 'Orchard Garland Cuff', 'bracelet', SET,
           'Cuff with a garland of fruit: a strawberry centre, ruby cherry pairs, blossoms and little strawberries.')
def build_s38_cuff(size=None):
    def lay(L):
        put(L, strawberry('L'), 0, 0)
        put(L, centred(cherry_pair('L', stem=1.0)), -10.5, 0, 90)
        put(L, centred(cherry_pair('L', stem=1.0)), 10.5, 0, -90)
        put(L, bloom('M', 'pink'), -19.5, 0, 10); put(L, bloom('M', 'pink'), 19.5, 0, -10)
        put(L, strawberry('S'), -25.5, 0, 90); put(L, strawberry('S'), 25.5, 0, -90)
    return cuff('s38-cuff', lay, w=4.0, t=1.7)


@set_piece('s38-bangle', 'Cherries & Strawberries Bangle', 'bracelet', SET,
           'Slim closed bangle with little strawberries and ruby cherry pairs spaced round it.')
def build_s38_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(12):
            x = (i * 2 * math.pi * R / 12 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            if i % 2:
                put(L, strawberry('M'), x, 0, 90)
            else:
                put(L, centred(cherry_pair('M', stem=1.0)), x, 0, 90)
    return bangle('s38-bangle', lay, w=2.6, t=1.6)


@set_piece('s38-chain-bracelet', 'Cherry Pair Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a pair of ruby cherries hanging from a cast bar station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s38_chain_bracelet(size=None):
    return station('s38-chain-bracelet', 'bracelet', lambda L: put(L, cherry_pair('M', stem=1.1), 0, 0, 0))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s38-pendant', 'Strawberry Pendant', 'necklace', SET,
           'Seed-textured strawberry with a leafy calyx and a strawberry blossom, on an 18 in chain.', bom=BOM['necklace18'])
def build_s38_pendant(size=None):
    def lay(L):
        put(L, strawberry('XL'), 0, -1.0)
        put(L, bloom('M'), -3.3, 3.4, 15)
    return pendant('s38-pendant', lay)


@set_piece('s38-station-necklace', 'Strawberry Blossom Station Necklace', 'necklace', SET,
           'Bar of two strawberries either side of a blossom, on a 16 in chain (stations at each end).',
           bom=BOM['necklace16'])
def build_s38_station_necklace(size=None):
    def lay(L):
        put(L, strawberry('M'), -6.4, 0, -90)
        put(L, bloom('L', 'yellow'), 0, 0)
        put(L, strawberry('M'), 6.4, 0, 90)
    return station('s38-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s38-studs', 'Strawberry Studs', 'earrings', SET,
           'Little seed-textured strawberry studs (pair).', bom=BOM['stud'], qty=2)
def build_s38_studs(size=None):
    return earring('s38-studs', lambda L: put(L, strawberry('M')), 'stud')


@set_piece('s38-drops', 'Cherry Drops', 'earrings', SET,
           'A pair of 4 mm ruby cherries hanging from each ear wire (pair).', bom=BOM['drop'], qty=2)
def build_s38_drops(size=None):
    return earring('s38-drops', lambda L: put(L, cherry_pair('L', leaf_on=False, stem=1.4)), 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s38-anklet', 'Cherries & Strawberry Anklet', 'anklet', SET,
           'Anklet chain with one station: a little strawberry beside a pair of ruby cherries (9 in chain).',
           bom=BOM['anklet'])
def build_s38_anklet(size=None):
    def lay(L):
        put(L, strawberry('S'), -3.6, -2.5, 0)
        put(L, cherry_pair('S', stem=1.0), 2.6, 0, 0)
    return station('s38-anklet', 'anklet', lay)


@set_piece('s38-tiara', 'Strawberry Patch Tiara', 'tiara', SET,
           'Tiara of strawberries, ruby cherry pairs and blossoms rising to a large centre strawberry, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s38_tiara(size=None):
    def lay(L):
        for x in range(-56, 57, 8):
            ax = abs(x)
            if ax == 0:
                h = 12.0; put(L, strawberry('XL'), x, h)
            elif ax in (8, 24):
                h = 9.5 if ax == 8 else 7.0
                put(L, cherry_pair('L' if ax == 8 else 'M', stem=1.0), x, h + 4.0, 0)
                h = h + 4.0
            elif ax in (16, 32, 48):
                h = {16: 9.0, 32: 6.0, 48: 4.2}[ax]
                put(L, strawberry('L' if ax == 16 else 'M' if ax == 32 else 'S'), x, h)
            else:
                h = {40: 5.0, 56: 3.6}[ax]
                put(L, bloom('M', 'pink'), x, h, x * 7)
            L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.0, h - 1.5), 0.5]], 0.55, 10))
        vy = lambda x: 3.6 + 1.3 * math.cos(math.pi * x / 8) + 3.0 * max(0.0, 1 - abs(x) / 40.0)
        xs = np.linspace(-58, 58, 117)
        L.put(capsule_chain([[x, vy(x), 0.5] for x in xs], 0.5, 10))     # a twining vine ties the patch together
        for i, x in enumerate(range(-52, 53, 8)):
            sprig(L, x, vy(x), 60 if i % 2 else 120, 3.4 if abs(x) < 30 else 2.9)
    return tiara('s38-tiara', lay)
