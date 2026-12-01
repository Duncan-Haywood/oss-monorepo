"""Set s32, "Wreath": circular garlands of small leaves and tiny blossoms, the classic wreath.

Every piece is built from one motif, the wreath: a fine round wire with leaves laid along it,
alternately splayed out and in about 30 deg off the wire, and tiny blossoms tucked into the garland.
Two arrangements of the same wreath:
  round    all leaves run the same way round (rings, bands, studs, stations)
  laurel   two branches rise from a blossom knot at the bottom and meet at the top (pendant,
           drops, statement ring, tiara centre): the classic wreath with its tie at the base
Scale ladder (wreath radius to the wire, leaf length x width, wire radius, leaves, blossom size):
  XL  r 5.8 mm, leaf 3.3 x 1.75, 14 leaves, M blossoms   (statement, pendant, tiara centre)
  L   r 4.6 mm, leaf 2.9 x 1.55, 12 leaves, S blossoms   (drops, cuff centre, tiara)
  M   r 3.5 mm, leaf 2.4 x 1.2,  12 leaves, XS blossoms  (toi et moi, studs, stations, bypass, tiara)
  S   r 2.6 mm, leaf 2.1 x 1.15,  8 leaves, XS blossoms  (stacker, anklet, station ends)
Blossoms (petal length, petal width, centre stone): L 4.0/3.6/3 mm, M 3.0/2.7/2 mm, S 2.3/2.1/1.5 mm,
XS 1.9/1.8/1.5 mm; flat florets below 3.5 mm petals, and flat leaves under 3 mm and on free-hanging
pieces (curled leaves overlapping there cast in thin wedges).
Palette: green and blush: blush blossom centres (the 7x5 oval and 3 mm stones on the statement pieces),
mint stones as leaf-green accents, a few pink florets on the cocktail ring and bangle.
"""
from pieces import *  # noqa: F401,F403

SET = 's32'
THEME = 'Wreath'
WREATH = dict(XL=dict(r=5.8, leaf=(3.3, 1.75), wr=0.5, n=14, bloom='M'),
              L=dict(r=4.6, leaf=(2.9, 1.55), wr=0.48, n=12, bloom='S'),
              M=dict(r=3.5, leaf=(2.4, 1.2), wr=0.45, n=12, bloom='XS'),
              S=dict(r=2.6, leaf=(2.1, 1.15), wr=0.42, n=8, bloom='XS'))
BLOOM = dict(L=(4.0, 3.6, 3.0), M=(3.0, 2.7, 2.0), S=(2.3, 2.1, 1.5), XS=(1.9, 1.8, 1.5))


def bloom(L, size='M', x=0.0, y=0.0, rot=0.0, color='blush', z=0.0):
    pl, pw, d = BLOOM[size]
    if size == 'L':
        b, bs = blossom(d, 'prong4', color, 5, pl, pw, ROUND, 12)
    else:
        b, bs = floret(d, 'bezel', color, 5, pl, pw)   # flat florets at small sizes: cast cleanly
    L.put(b, bs, x=x, y=y, z=z, rot=rot)


def sprig(L, x, y, rot, l=2.9, w=None, z=0.05, flat=False):
    w = w or l * 0.53
    if flat or l < 3.0:   # small leaves lie flat (no curl): curled small leaves overlap in thin wedges, like small petals
        m = leaf3d(l, w * 0.88, 0.95, 0.0, tilt=0, curl=0.0, veins=False)
    else:
        m = leaf(l, w, 0.0, 4)
    L.put(m, x=x, y=y, z=z, rot=rot)


def wreath(L, size='M', x=0.0, y=0.0, laurel=False, blooms=(), centre=None, spin=0.0, splay=30.0,
           skip=(), z=0.0, flat=False):
    """a wreath centred at (x, y). blooms: [(angle_deg, bloom size or None, colour)] tucked on the wire.
    centre: (bloom size, colour) for a stone-set blossom in the middle (the inward leaves hold it).
    laurel: two branches rising from the bottom (-90 deg) and meeting at the top.
    flat: flat leaves (no curl), for free-hanging pieces where curled leaves overlap in thin wedges.
    skip: leaf indices left out (to make room for blossoms)."""
    w = WREATH[size]
    r, (ll, lw), wr, n = w['r'], w['leaf'], w['wr'], w['n']
    m = max(48, int(2 * math.pi * r / 0.35))
    pts = [[x + r * math.cos(2 * math.pi * i / m), y + r * math.sin(2 * math.pi * i / m), z + wr] for i in range(m)]
    L.put(capsule_chain(pts, wr, 10, closed=True))
    for i in range(n):
        if i in skip:
            continue
        side = 1 if i % 2 else -1          # +1 splays inward, -1 outward
        if laurel:
            half = n // 2
            k = i % half
            a = -90 + 14 + (k + 0.5) * (180 - 22) / half       # from the knot up to the top
            if i >= half:                                       # left branch: mirror image
                a = 180 - a
                tang = a - 90
                side = -side            # mirror image of the right branch's leaf
            else:
                tang = a + 90
        else:
            a = spin + 360.0 * i / n
            tang = a + 90
        px, py = x + r * math.cos(math.radians(a)), y + r * math.sin(math.radians(a))
        # pull the leaf base back along the wire so the leaf straddles it
        tb = math.radians(tang)
        px -= 0.2 * ll * math.cos(tb); py -= 0.2 * ll * math.sin(tb)
        sprig(L, px, py, tang + side * splay, ll, lw, z + 0.05, flat)
    for (a, bs, col) in blooms:
        bloom(L, bs or w['bloom'], x + r * math.cos(math.radians(a)), y + r * math.sin(math.radians(a)), a * 1.7,
              col, z + 0.1)
    if centre:
        bloom(L, centre[0], x, y, 18, centre[1], z)


def garland(L, x0, x1, leaf_lw=(2.6, 1.4), pitch=2.0, splay=32, y=0.0, blooms_every=0, bloom_size='XS',
            colors=('blush', 'mint'), z=0.0, wire=0.0):
    """a straight run of wreath leaves (the wreath opened out flat), alternate sides, all one way."""
    xs = np.arange(x0, x1 + 1e-6, pitch)
    if wire:
        L.put(capsule_chain([[x0, y, z + wire], [x1, y, z + wire]], wire, 10))
    ci = 0
    for i, xx in enumerate(xs):
        if blooms_every and i % blooms_every == blooms_every // 2:
            bloom(L, bloom_size, xx, y, xx * 23, colors[ci % len(colors)], z + 0.05)
            ci += 1
            continue
        side = 1 if i % 2 else -1
        sprig(L, xx - 0.25 * leaf_lw[0], y, side * splay, leaf_lw[0], leaf_lw[1], z + 0.05)


# ------------------------------------------------------------------ rings (6)

@set_piece('s32-ring-statement', 'Wreath Statement Ring', 'ring', SET,
           'A laurel wreath of fourteen leaves around a 3 mm blush blossom, tied at the base with a mint-centred bloom.')
def build_s32_ring_statement(size=6.0):
    def lay(L):
        wreath(L, 'XL', laurel=True, blooms=[(-90, 'M', 'mint')], centre=('L', 'blush'))
    return ring('s32-ring-statement', lay, size, 'taper', w_top=3.2)


@set_piece('s32-ring-cocktail', 'Wreath Halo Cocktail Ring', 'ring', SET,
           'A 7x5 mm blush oval held in a wreath halo of leaves with four mint-and-pink florets.')
def build_s32_ring_cocktail(size=6.0):
    def lay(L):
        L.put(M.cylinder(0.9, 2.9, 2.6, 40).scale([1.25, 1, 1]),
              [dict(kind='prong', shape='oval', d=(7, 5), pos=(0, 0, 0.9 + fz(5) - 0.2), rot=90, color='blush')])
        wreath(L, 'XL', blooms=[(0, 'S', 'mint'), (90, 'S', 'pink'), (180, 'S', 'mint'), (270, 'S', 'pink')],
               skip=(0, 4, 7, 11), spin=6)
    return ring('s32-ring-cocktail', lay, size, 'taper', w_top=3.4)


@set_piece('s32-ring-eternity', 'Wreath Eternity Band', 'ring', SET,
           'The band itself is the wreath: leaves all the way round with tiny blush and mint blossoms.')
def build_s32_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        circ = 2 * math.pi * R
        n = int(circ / 2.05)
        pitch = circ / n
        ci = 0
        for i in range(n):
            x = (i * pitch + circ / 2) % circ - circ / 2
            if i % 4 == 2:
                bloom(L, 'XS', x, 0, i * 37, ('blush', 'mint')[ci % 2], 0.05); ci += 1
                continue
            side = 1 if i % 2 else -1
            sprig(L, x - 0.55, 0, side * 32, 2.3, 1.25)
    return ring('s32-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s32-ring-stacker', 'Wreath Stacker', 'ring', SET,
           'Dainty band topped by a tiny round wreath with a 1.5 mm blush stone in its heart.')
def build_s32_ring_stacker(size=6.0):
    def lay(L):
        wreath(L, 'S', centre=('XS', 'blush'), spin=20)
    return ring('s32-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s32-ring-bypass', 'Wreath Bypass Ring', 'ring', SET,
           'Open bypass: one end a little wreath round a mint stone, the other a blush blossom with leaves.')
def build_s32_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); wreath(L, 'M', centre=('S', 'mint'), spin=10); return union(L.parts), L.seats
    def end_b():
        L = Layout(); bloom(L, 'L', color='blush')
        sprig(L, 2.4, -2.6, -55, 2.9); sprig(L, -2.6, 2.4, 125, 2.9)
        return union(L.parts), L.seats
    return bypass('s32-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s32-ring-toi-et-moi', 'Wreath Toi et Moi', 'ring', SET,
           'Two overlapping wreaths, one round a blush 2 mm stone and one round a mint, set on the diagonal.')
def build_s32_ring_toi_et_moi(size=6.0):
    def lay(L):
        wreath(L, 'M', -3.1, -1.4, centre=('M', 'blush'), spin=0)
        wreath(L, 'M', 3.1, 1.4, centre=('M', 'mint'), spin=18)
    return ring('s32-ring-toi-et-moi', lay, size, 'split', gap_top=4.0)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s32-cuff', 'Wreath Cuff', 'bracelet', SET,
           'Cuff with a row of wreaths, large to small, linked by a leaf garland across the top.')
def build_s32_cuff(size=None):
    def lay(L):
        wreath(L, 'L', 0, 0, laurel=True, blooms=[(-90, 'M', 'blush')], centre=('S', 'mint'))
        for sg_ in (-1, 1):
            wreath(L, 'M', sg_ * 9.6, 0, centre=('XS', 'blush'), spin=sg_ * 15)
            wreath(L, 'S', sg_ * 17.4, 0, centre=('XS', 'mint'), spin=sg_ * 10)
        garland(L, 20.6, 30, (2.4, 1.3), 1.9)
        garland(L, -30, -20.6, (2.4, 1.3), 1.9)
    return cuff('s32-cuff', lay, w=5.0, t=1.7)


@set_piece('s32-bangle', 'Wreath Bangle', 'bracelet', SET,
           'Closed bangle wrapped all the way round in wreath leaves with blush and mint florets.')
def build_s32_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        circ = 2 * math.pi * R
        n = int(circ / 2.5)
        pitch = circ / n
        ci = 0
        for i in range(n):
            x = (i * pitch + circ / 2) % circ - circ / 2
            if i % 6 == 3:
                bloom(L, 'S', x, 0, i * 41, ('blush', 'mint', 'pink')[ci % 3], 0.05); ci += 1
                continue
            side = 1 if i % 2 else -1
            sprig(L, x - 0.7, 0, side * 30, 2.8, 1.5)
    return bangle('s32-bangle', lay, w=2.6, t=1.6)


@set_piece('s32-chain-bracelet', 'Wreath Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one little wreath station round a blush stone (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s32_chain_bracelet(size=None):
    return station('s32-chain-bracelet', 'bracelet', lambda L: wreath(L, 'M', centre=('S', 'blush'), spin=9))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s32-pendant', 'Wreath Pendant', 'necklace', SET,
           'Open laurel wreath tied at the base with a 3 mm blush blossom and two trailing leaves, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s32_pendant(size=None):
    def lay(L):
        wreath(L, 'XL', laurel=True, blooms=[(-90, 'L', 'blush')], skip=(0, 7), flat=True)
        sprig(L, 1.4, -8.2, -62, 3.3, flat=True); sprig(L, -1.4, -8.2, -118, 3.3, flat=True)   # two leaf tails under the knot
    return pendant('s32-pendant', lay)


@set_piece('s32-station-necklace', 'Wreath Station Necklace', 'necklace', SET,
           'Three linked wreaths, small-medium-small, each round a stone, on a 16 in chain.', bom=BOM['necklace16'])
def build_s32_station_necklace(size=None):
    def lay(L):
        wreath(L, 'M', 0, 0, centre=('S', 'blush'), spin=9)
        wreath(L, 'S', -6.2, 0, centre=('XS', 'mint'), spin=0)
        wreath(L, 'S', 6.2, 0, centre=('XS', 'mint'), spin=22)
    return station('s32-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s32-studs', 'Wreath Studs', 'earrings', SET, 'Little round wreaths round a 1.5 mm blush stone (pair).',
           bom=BOM['stud'], qty=2)
def build_s32_studs(size=None):
    return earring('s32-studs', lambda L: wreath(L, 'M', centre=('S', 'blush'), spin=9), 'stud')


@set_piece('s32-drops', 'Wreath Drops', 'earrings', SET,
           'Open laurel wreath drops tied at the base with a blush blossom, on ear wires (pair).',
           bom=BOM['drop'], qty=2)
def build_s32_drops(size=None):
    return earring('s32-drops', lambda L: wreath(L, 'L', laurel=True, blooms=[(-90, 'M', 'blush')], skip=(0, 6)), 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s32-anklet', 'Wreath Anklet', 'anklet', SET,
           'Anklet chain with one tiny wreath station round a mint stone (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s32_anklet(size=None):
    return station('s32-anklet', 'anklet', lambda L: wreath(L, 'S', centre=('XS', 'mint'), spin=20))


@set_piece('s32-tiara', 'Wreath Crown Tiara', 'tiara', SET,
           'A crown of linked wreaths rising to a laurel wreath round a 3 mm blush blossom, on a leaf garland rail.',
           bom=BOM['tiara'])
def build_s32_tiara(size=None):
    def lay(L):
        garland(L, -63, 63, (2.6, 1.4), 2.1, y=1.6, blooms_every=6, bloom_size='XS', colors=('blush', 'mint'))
        W = WREATH
        spec = [(0, 'XL'), (13.6, 'L'), (25.4, 'L'), (36.2, 'M'), (45.0, 'M'), (53.0, 'S'), (59.4, 'S')]
        for x, s in spec:
            r = W[s]['r']
            yc = 1.6 + r + (2.5 if s == 'XL' else 1.4 if s == 'L' else 0.8) + max(0.0, 6.0 - 0.12 * x)  # rises to the centre
            for sg_ in ((1,) if x == 0 else (-1, 1)):
                xx = sg_ * x
                if s == 'XL':
                    wreath(L, 'XL', xx, yc, laurel=True, blooms=[(-90, 'M', 'mint'), (90, 'S', 'blush')],
                           centre=('L', 'blush'), skip=(6, 13))
                else:
                    col = 'blush' if s in ('L', 'S') else 'mint'
                    wreath(L, s, xx, yc, centre=(W[s]['bloom'], col), spin=xx * 3)
                L.put(capsule_chain([[xx, 0.8, 0.5], [xx, yc - r + 0.3, 0.5]], 0.55, 10))
                if yc - r > 5.0:   # a pair of leaves on the longer stems
                    ys = 2.4 + 0.45 * (yc - r - 2.4)
                    sprig(L, xx + 0.3, ys, 40, 2.8); sprig(L, xx - 0.3, ys, 140, 2.8)
    return tiara('s32-tiara', lay)
