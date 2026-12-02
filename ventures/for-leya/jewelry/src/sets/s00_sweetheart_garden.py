"""Reference set s00, "Sweetheart Garden": the template every set follows.

Theme: heart-petal blossoms (five notched petals) with pink centres, blush accents and small leaves.
One motif family at a ladder of scales, so every piece reads as the same garden:
  XL  blossom 5.0 mm petals, 4 mm centre   (statement ring, pendant, tiara centre)
  L   blossom 4.0 mm petals, 3 mm centre   (cluster, cuff, tiara)
  M   blossom 3.0 mm petals, 2 mm centre   (bands, studs, stations)
  S   blossom 2.3 mm petals, 1.5 mm centre (stackers, eternity, chain stations)
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's00'
THEME = 'Sweetheart Garden'
SCALE = dict(XL=(5.0, 4.4, 4.0), L=(4.0, 3.6, 3.0), M=(3.0, 2.7, 2.0), S=(2.3, 2.1, 1.5))


def bloom(L, size='M', x=0.0, y=0.0, rot=0.0, color='pink', kind=None, z=0.0):
    pl, pw, d = SCALE[size]
    k = kind or ('prong4' if d >= 2.5 else 'bezel')
    if size in ('S', 'M'):
        b, bs = floret(d, k, color, 5, pl, pw)          # flat at small sizes: casts cleanly
    else:
        b, bs = blossom(d, k, color, 5, pl, pw, HEART, 12)
    L.put(b, bs, x=x, y=y, z=z, rot=rot)


def sprig(L, x, y, rot, length=3.6):
    L.put(leaf(length, length * 0.52), x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s00-ring-statement', 'Sweetheart Statement Ring', 'ring', SET,
           'One big heart-petal blossom with a 4 mm pink centre and a leaf on each shoulder.')
def build_s00_ring_statement(size=6.0):
    def lay(L):
        bloom(L, 'XL')
        sprig(L, 6.2, 0.4, 10); sprig(L, -6.2, -0.4, 190)
    return ring('s00-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s00-ring-trio', 'Sweetheart Trio Ring', 'ring', SET, 'Three blossoms, large between two medium.')
def build_s00_ring_trio(size=6.0):
    def lay(L):
        bloom(L, 'L', 0, 0.3)
        bloom(L, 'M', -5.6, -0.6, 20, 'blush'); bloom(L, 'M', 5.6, -0.6, -20, 'blush')
    return ring('s00-ring-trio', lay, size, 'split', gap_top=4.0)


@set_piece('s00-ring-eternity', 'Sweetheart Eternity Band', 'ring', SET, 'Small blossoms all the way round, pink and blush.')
def build_s00_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        n = 12
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            bloom(L, 'S', x, 0, i * 29, 'pink' if i % 2 else 'blush')
    return ring('s00-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s00-ring-stacker', 'Sweetheart Stacker', 'ring', SET, 'Dainty band with one small blossom and two leaves.')
def build_s00_ring_stacker(size=6.0):
    def lay(L):
        bloom(L, 'S')
        sprig(L, 3.4, 0.2, 5, 2.8); sprig(L, -3.4, -0.2, 185, 2.8)
    return ring('s00-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s00-ring-bypass', 'Sweetheart Bypass Ring', 'ring', SET, 'Open bypass whose two ends each bloom.')
def build_s00_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); bloom(L, 'L', color='pink'); return union(L.parts), L.seats
    def end_b():
        L = Layout(); bloom(L, 'M', color='blush'); sprig(L, 2.6, -2.2, -60, 3.0); return union(L.parts), L.seats
    return bypass('s00-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s00-ring-garland', 'Sweetheart Garland Band', 'ring', SET, 'Half band of five graduated blossoms with leaves between.')
def build_s00_ring_garland(size=6.0):
    def lay(L):
        for i, (s, x) in enumerate([('S', -9.2), ('M', -4.8), ('L', 0), ('M', 4.8), ('S', 9.2)]):
            bloom(L, s, x, 0, i * 31, 'pink' if s != 'M' else 'blush')
    return ring('s00-ring-garland', lay, size, 'slim', w_top=2.2)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s00-cuff-garland', 'Sweetheart Garland Cuff', 'bracelet', SET, 'Cuff with a graduated garland of blossoms and leaves across the top.')
def build_s00_cuff_garland(size=None):
    def lay(L):
        for i, (s, x) in enumerate([('M', -22), ('L', -14), ('L', -6.5), ('XL', 1.5), ('L', 9.5), ('L', 17), ('M', 25)]):
            bloom(L, s, x, 0.4 * (i % 2) - 0.2, i * 23, 'blush' if s == 'M' else 'pink')
        for x in (-18, -10, 5.5, 13.5, 21):
            sprig(L, x, 2.8 if x > 0 else -2.8, 90 if x > 0 else -90, 3.4)
    return cuff('s00-cuff-garland', lay, w=4.0, t=1.7)


@set_piece('s00-bangle-dots', 'Sweetheart Bangle', 'bracelet', SET, 'Slim closed bangle with eight small blossoms spaced round it.')
def build_s00_bangle_dots(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            bloom(L, 'M', x, 0, i * 40, 'pink' if i % 2 else 'blush')
    return bangle('s00-bangle-dots', lay, w=2.6, t=1.6)


@set_piece('s00-chain-bracelet', 'Sweetheart Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a single blossom station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s00_chain_bracelet(size=None):
    return station('s00-chain-bracelet', 'bracelet', lambda L: (bloom(L, 'M'), sprig(L, 2.4, -2.0, -50, 2.6)))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s00-pendant', 'Sweetheart Pendant', 'necklace', SET, 'Blossom pendant with a leaf, on an 18 in chain.', bom=BOM['necklace18'])
def build_s00_pendant(size=None):
    return pendant('s00-pendant', lambda L: (bloom(L, 'XL'), sprig(L, 3.4, -4.2, -70, 4.0)))


@set_piece('s00-station-necklace', 'Sweetheart Station Necklace', 'necklace', SET,
           'Three-blossom bar on a 16 in chain (stations at each end).', bom=BOM['necklace16'])
def build_s00_station_necklace(size=None):
    return station('s00-station-necklace', 'necklace', lambda L: (bloom(L, 'M', -5.2, 0, 0, 'blush'), bloom(L, 'L'), bloom(L, 'M', 5.2, 0, 30, 'blush')))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s00-studs', 'Sweetheart Studs', 'earrings', SET, 'Blossom studs (pair) with pink centres.', bom=BOM['stud'], qty=2)
def build_s00_studs(size=None):
    return earring('s00-studs', lambda L: bloom(L, 'M'), 'stud')


@set_piece('s00-drops', 'Sweetheart Drops', 'earrings', SET, 'Blossom-and-leaf drops (pair) on ear wires.', bom=BOM['drop'], qty=2)
def build_s00_drops(size=None):
    return earring('s00-drops', lambda L: (bloom(L, 'L'), sprig(L, 0.4, -4.4, -95, 3.6)), 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s00-anklet', 'Sweetheart Anklet', 'anklet', SET, 'Anklet chain with one blossom station (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s00_anklet(size=None):
    return station('s00-anklet', 'anklet', lambda L: (bloom(L, 'S', -2.7, 0, 0, 'blush'), bloom(L, 'S', 2.7, 0, 36)))


@set_piece('s00-tiara', 'Sweetheart Tiara', 'tiara', SET, 'Blossom garland tiara rising to a large centre bloom, for a stock tiara band.', bom=BOM['tiara'])
def build_s00_tiara(size=None):
    def lay(L):
        for x in range(-56, 57, 8):
            ax = abs(x)
            s = 'XL' if ax == 0 else 'L' if ax <= 16 else 'M' if ax <= 40 else 'S'
            h = {'XL': 9.0, 'L': 6.5, 'M': 4.6, 'S': 3.3}[s] + (6 - ax / 10.0 if ax < 40 else 0)
            bloom(L, s, x, h, x * 7, 'pink' if s in ('XL', 'L') else 'blush')
            L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.0, h - 1.0), 0.5]], 0.55, 10))
        for x in (-28, 28):
            sprig(L, x, 9.5, 90, 4.2)
    return tiara('s00-tiara', lay)
