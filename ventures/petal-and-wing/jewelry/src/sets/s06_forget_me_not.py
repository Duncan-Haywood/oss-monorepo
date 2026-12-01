"""Set s06, "Forget-me-not": clusters of tiny five-petal florets, aqua stones, yellow eyes, sprigs of leaves.

Motif language: the forget-me-not's flat five-round-petal flower with a yellow eye, grown in little
clusters and sprays. Two kinds of bloom share one outline, so every piece reads as the same meadow:
  XL  gem bloom: five 3.0 mm aqua stones in touching bezels as the petals, 2.0 mm yellow eye (~10.7 mm)
  L   gem bloom: five 1.8 mm aqua stones pave set as the petals, 1.5 mm yellow eye          (~7.8 mm)
  M   metal floret: 2.8 mm round petals, 2.0 mm stone eye (aqua or yellow)                 (~5.9 mm)
  S   metal floret: 2.2 mm round petals, 1.5 mm stone eye (aqua or yellow)                 (~4.7 mm)
Leaves are narrow and oblong like the real plant's. Palette: aqua, yellow, a touch of white.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's06'
THEME = 'Forget-me-not'

# gem blooms: (petal stone d, eye d, petal ring radius, plate t)
GEM = dict(XL=(3.0, 2.0, 3.3, 1.0), L=(1.8, 1.5, 2.25, 1.4))
# metal florets: (petal length, petal width, eye d)
FLO = dict(M=(2.8, 2.6, 2.0), S=(2.2, 2.1, 1.5))


def gem_bloom_parts(size='XL', petal='aqua', eye='yellow'):
    """Five round stones as the petals around a yellow eye, on a scalloped five-petal plate.
    Returns (metal, seats) in the local frame (base at z=0)."""
    pd, ed, r, t = GEM[size]
    discs = [sg.Point(0, 0).buffer(ed / 2 + 0.7, 32)]
    seats = []
    kind = 'bezel'  # under 2.3 mm the library turns this into a bead (pave) seat
    for i in range(5):
        a = math.radians(90 + 72 * i)
        x, y = r * math.cos(a), r * math.sin(a)
        discs.append(sg.Point(x, y).buffer(pd / 2 + (0.55 if pd >= 2.3 else 0.75), 32))
        z = t + 0.43 * pd + 0.35 if pd >= 2.3 else t - 0.1   # pave stones sink into the thicker plate
        seats.append(dict(kind=kind, d=pd, pos=(x, y, z), color=petal))
    seats.append(dict(kind='bezel', d=ed, pos=(0, 0, t + 0.43 * ed + 0.55 if pd >= 2.3 else t - 0.05), color=eye))
    outline = so.unary_union(discs).buffer(0.25).buffer(-0.25)
    return plate(outline, t, refine=None), seats


def gem(L, size='XL', x=0.0, y=0.0, rot=0.0, petal='aqua', eye='yellow', z=0.0):
    m, s = gem_bloom_parts(size, petal, eye)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def flo(L, size='M', x=0.0, y=0.0, rot=0.0, eye='yellow', z=0.0):
    pl, pw, d = FLO[size]
    m, s = floret(d, 'bezel', eye, 5, pl, pw, shape=ROUND)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def sprig(L, x, y, rot, length=3.6):
    """narrow oblong forget-me-not leaf (base at the given point, pointing along rot)."""
    L.put(leaf(length, length * 0.42, tilt=2), x=x, y=y, rot=rot)  # near-flat: tilted sprigs read as spikes


# ------------------------------------------------------------------ rings (6)

@set_piece('s06-ring-statement', 'Forget-me-not Statement Ring', 'ring', SET,
           'One large forget-me-not of five 3 mm aqua stones round a yellow eye, a bud and a leaf on each shoulder.')
def build_s06_ring_statement(size=6.0):
    def lay(L):
        gem(L, 'XL')
        flo(L, 'S', 7.0, 1.4, 20, 'aqua'); flo(L, 'S', -7.0, -1.4, 200, 'aqua')
        sprig(L, 5.6, -1.6, -25, 3.4); sprig(L, -5.6, 1.6, 155, 3.4)
    return ring('s06-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s06-ring-posy', 'Forget-me-not Posy Ring', 'ring', SET,
           'Cocktail cluster: a pave aqua forget-me-not ringed by four little florets and two leaves.')
def build_s06_ring_posy(size=6.0):
    def lay(L):
        gem(L, 'L')
        for i, (x, y, e) in enumerate([(-5.4, 1.9, 'aqua'), (5.2, 2.2, 'yellow'), (-4.8, -3.2, 'yellow'), (5.0, -2.8, 'aqua')]):
            flo(L, 'S', x, y, i * 31, e)
        sprig(L, 7.0, -0.4, -8, 3.0); sprig(L, -7.0, 0.4, 172, 3.0)
    return ring('s06-ring-posy', lay, size, 'split', gap_top=4.2)


@set_piece('s06-ring-eternity', 'Forget-me-not Eternity Band', 'ring', SET,
           'Little florets all the way round, their eyes alternating aqua and yellow.')
def build_s06_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        circ = 2 * math.pi * R
        n = int(circ // 4.6)
        for i in range(n):
            x = (i * circ / n + math.pi * R) % circ - math.pi * R
            flo(L, 'S', x, 0, i * 23, 'aqua' if i % 2 else 'yellow')
    return ring('s06-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s06-ring-stacker', 'Forget-me-not Stacker', 'ring', SET,
           'Dainty band with one aqua-eyed floret between two slim leaves.')
def build_s06_ring_stacker(size=6.0):
    def lay(L):
        flo(L, 'M', eye='aqua')
        sprig(L, 2.6, 0.2, 8, 3.0); sprig(L, -2.6, -0.2, 188, 3.0)
    return ring('s06-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s06-ring-bypass', 'Forget-me-not Bypass Ring', 'ring', SET,
           'Open bypass: a pave aqua forget-me-not at one end, a floret and leaf at the other.')
def build_s06_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); gem(L, 'L'); return union(L.parts), L.seats
    def end_b():
        L = Layout(); flo(L, 'M', eye='aqua'); sprig(L, 2.6, 0.4, 10, 3.0); return union(L.parts), L.seats
    return bypass('s06-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s06-ring-spray', 'Forget-me-not Spray Ring', 'ring', SET,
           'A curling spray of florets across the finger, shrinking toward the tip as the real flower uncurls.')
def build_s06_ring_spray(size=6.0):
    def lay(L):
        gem(L, 'L', -4.4, -0.8, 12)
        flo(L, 'M', 1.6, 0.6, 30, 'aqua')
        flo(L, 'S', 6.2, 0.9, 60, 'yellow')
        flo(L, 'S', 10.2, -0.3, 90, 'aqua')
        sprig(L, -8.6, 1.2, 160, 3.4); sprig(L, -0.8, -2.5, -15, 2.8)
    return ring('s06-ring-spray', lay, size, 'slim', w_top=2.2)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s06-cuff-meadow', 'Forget-me-not Meadow Cuff', 'bracelet', SET,
           'Cuff with a garland of forget-me-nots, a large aqua bloom at the centre, florets and leaves trailing out.')
def build_s06_cuff_meadow(size=None):
    def lay(L):
        gem(L, 'XL', 0, 0)
        gem(L, 'L', -9.6, 0.4, 20); gem(L, 'L', 9.6, -0.4, -20)
        for i, (s, x) in enumerate([('M', -16.2), ('S', -21.8), ('S', -26.4), ('M', 16.2), ('S', 21.8), ('S', 26.4)]):
            flo(L, s, x, 0.5 if i % 2 else -0.5, i * 29, 'yellow' if s == 'M' else 'aqua')
        for x in (-12.6, -19.0, 12.6, 19.0):
            sprig(L, x, -1.0 if x > 0 else 1.0, -12 if x > 0 else 168, 3.0)
    return cuff('s06-cuff-meadow', lay, w=4.0, t=1.7)


@set_piece('s06-bangle', 'Forget-me-not Bangle', 'bracelet', SET,
           'Slim closed bangle with florets round it, aqua and yellow eyes, a leaf between each.')
def build_s06_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        circ = 2 * math.pi * R
        n = 10
        for i in range(n):
            x = (i * circ / n + math.pi * R) % circ - math.pi * R
            flo(L, 'M', x, 0, i * 37, 'aqua' if i % 2 else 'yellow')
            xl = x + circ / n / 2
            xl = (xl + math.pi * R) % circ - math.pi * R
            L.put(leaf(3.4, 1.4, tilt=2), x=xl - 1.7, y=0.3 if i % 2 else -0.3, rot=8 if i % 2 else -8)
    return bangle('s06-bangle', lay, w=2.6, t=1.6)


@set_piece('s06-chain-bracelet', 'Forget-me-not Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one forget-me-not cluster station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s06_chain_bracelet(size=None):
    def lay(L):
        gem(L, 'L', -1.2, 0)
        flo(L, 'S', 3.9, 1.2, 20, 'aqua')
        sprig(L, 3.0, -1.4, -30, 2.8)
    return station('s06-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s06-pendant', 'Forget-me-not Pendant', 'necklace', SET,
           'A posy pendant: the large aqua forget-me-not with two buds and a leaf, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s06_pendant(size=None):
    def lay(L):
        gem(L, 'XL')
        flo(L, 'S', -5.0, -4.2, 15, 'aqua'); flo(L, 'S', 3.8, -5.6, 50, 'yellow')
        sprig(L, 4.6, -2.0, -15, 3.6)
    return pendant('s06-pendant', lay)


@set_piece('s06-station-necklace', 'Forget-me-not Station Necklace', 'necklace', SET,
           'A short bar of three blooms with leaves, on a 16 in chain (loops at each end).', bom=BOM['necklace16'])
def build_s06_station_necklace(size=None):
    def lay(L):
        flo(L, 'M', -7.4, 0, 0, 'aqua'); gem(L, 'L'); flo(L, 'M', 7.4, 0, 36, 'aqua')
        sprig(L, -3.6, -1.5, 190, 2.6); sprig(L, 3.6, 1.5, 10, 2.6)
    return station('s06-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s06-studs', 'Forget-me-not Studs', 'earrings', SET,
           'Pave forget-me-not studs (pair): five aqua stones round a yellow eye.', bom=BOM['stud'], qty=2)
def build_s06_studs(size=None):
    return earring('s06-studs', lambda L: gem(L, 'L'), 'stud')


@set_piece('s06-drops', 'Forget-me-not Drops', 'earrings', SET,
           'A little cascade (pair): a floret above a pave aqua bloom, on ear wires.',
           bom=BOM['drop'], qty=2)
def build_s06_drops(size=None):
    def lay(L):
        flo(L, 'S', 0, 4.4, 0, 'aqua')
        gem(L, 'L', 0, -1.6, 36)
    return earring('s06-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s06-anklet', 'Forget-me-not Anklet', 'anklet', SET,
           'Anklet chain with a station of two florets and a leaf (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s06_anklet(size=None):
    def lay(L):
        flo(L, 'S', -2.3, 0, 0, 'aqua'); flo(L, 'S', 2.3, 0.3, 36, 'yellow')
        sprig(L, -1.0, -1.7, -8, 2.4)
    return station('s06-anklet', 'anklet', lay)


@set_piece('s06-tiara', 'Forget-me-not Tiara', 'tiara', SET,
           'A meadow of forget-me-nots rising to a large aqua bloom, florets and leaves on stems, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s06_tiara(size=None):
    H = {0: 22.0, 8: 18.0, 16: 14.5, 24: 11.5, 32: 9.0, 40: 7.0, 48: 5.4, 56: 4.4}
    def lay(L):
        for x in range(-56, 57, 8):
            ax = abs(x); h = H[ax]
            e = 'aqua' if (ax // 8) % 2 else 'yellow'
            if ax == 0:
                gem(L, 'XL', x, h)
            elif ax <= 16:
                gem(L, 'L', x, h, x * 5)
            elif ax <= 32:
                flo(L, 'M', x, h, x * 7, e)
            else:
                flo(L, 'S', x, h, x * 7, e)
            if h > 5.0:
                L.put(capsule_chain([[x, 0.8, 0.5], [x, h - 1.6, 0.5]], 0.55, 10))
        # leaves on the taller stems, pointing up and out like the real plant's
        for x, y in ((0.3, 8.0), (-0.3, 10.0), (8.3, 6.4), (16.3, 5.0), (24.3, 4.0)):
            for xx in ((x,) if abs(x) < 1 else (x, -x)):
                sprig(L, xx, y, 35 if xx > 0 else 145, 3.6)
    return tiara('s06-tiara', lay)
