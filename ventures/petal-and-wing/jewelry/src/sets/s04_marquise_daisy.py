"""Set s04, "Marquise Daisy": fresh, sunny daisies.

Theme: daisies whose petals are white marquise-cut stones radiating round a sunny yellow centre,
echoed at small sizes by slim metal-petal daisies (ten narrow petals, yellow centre) and slender
daisy leaves. One motif family at a ladder of scales, so every piece reads as the same meadow:
  XL  stone daisy: 8 white marquise 6x3 round a 3.5 mm yellow centre   (statement, pendant, tiara)
  L   stone daisy: 8 white marquise 5x2.5 round a 3 mm yellow centre   (bouquet, cuff, drops)
  M   stone daisy: 6 white marquise 4x2 round a 2.5 mm yellow centre   (studs, stations, toi et moi)
  S   metal daisy: 10 slim metal petals (2.4 mm) round a 1.5 mm yellow centre (bands, stackers, chains)
  XS  metal daisy: 8 slim petals (1.9 mm) round a 1.5 mm yellow centre (eternity)
Palette: white and yellow, with a touch of champagne. Original design.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's04'
THEME = 'Marquise Daisy'
# stone daisies: (marquise length, width, ring radius, centre round, petal count)
STONE = dict(XL=(6.0, 3.0, 4.15, 3.5, 8), L=(5.0, 2.5, 3.2, 3.0, 8), M=(4.0, 2.0, 2.6, 2.5, 6))
# metal daisies: (petal length, petal width, centre round, petal count)
METAL = dict(S=(2.4, 1.05, 1.5, 10), XS=(1.9, 1.0, 1.5, 8))
DAISY_PETAL = dict(a=0.45, b=0.3)
PT = 0.95  # plate thickness under the stone daisies


def stone_daisy_part(size='L', petal='white', centre='yellow'):
    pl, pw, r, cd, n = STONE[size]
    sub = Layout()
    stone_flower(sub, 'marquise', n, pl, pw, r, [petal], cd, centre, plate_t=PT)
    return union(sub.parts), sub.seats


def metal_daisy_part(size='S', centre='yellow'):
    pl, pw, d, n = METAL[size]
    return floret(d, 'bezel', centre, n, pl, pw, shape=DAISY_PETAL)


def daisy(L, size='L', x=0.0, y=0.0, rot=0.0, centre='yellow', z=0.0):
    """Place a daisy of the given ladder size: stone petals at M and up, slim metal petals at S/XS."""
    m, s = stone_daisy_part(size, centre=centre) if size in STONE else metal_daisy_part(size, centre)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def blade(L, x, y, rot, length=3.8):
    """Slim daisy leaf."""
    L.put(leaf(length, length * 0.42), x=x, y=y, rot=rot)


def petal_stone(L, x, y, rot, size=(4, 2), color='white', z=None):
    """A lone marquise 'fallen petal' on a small metal plate."""
    pl, pw = size
    base = plate(sa.scale(fancy_outline('marquise', pl, pw), 0.75, 0.75, origin=(0, 0)).buffer(0.55), PT, refine=None)
    seat = dict(kind='prong', shape='marquise', d=(pl, pw), pos=(0, 0, PT + fz(min(pl, pw))), rot=0, color=color)
    L.put(base, [seat], x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s04-ring-statement', 'Marquise Daisy Statement Ring', 'ring', SET,
           'One big daisy of eight white 6x3 marquise petals round a 3.5 mm yellow centre, a leaf on each shoulder.')
def build_s04_ring_statement(size=6.0):
    def lay(L):
        daisy(L, 'XL')
        blade(L, 8.4, 0.3, 6, 3.8); blade(L, -8.4, -0.3, 186, 3.8)
    return ring('s04-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s04-ring-bouquet', 'Marquise Daisy Bouquet Ring', 'ring', SET,
           'Cluster: a marquise-petal daisy with two slim metal daisies tucked at its sides.')
def build_s04_ring_bouquet(size=6.0):
    def lay(L):
        daisy(L, 'L', 0, 0.4)
        daisy(L, 'S', -5.6, -1.4, 18); daisy(L, 'S', 5.6, -1.4, -14)
        blade(L, 4.6, 2.4, 40, 3.2); blade(L, -4.6, 2.4, 140, 3.2)
    return ring('s04-ring-bouquet', lay, size, 'split', gap_top=4.0)


@set_piece('s04-ring-half-eternity', 'Daisy Chain Half Eternity', 'ring', SET,
           'Half band of seven slim metal daisies with yellow centres, petal tip to petal tip.')
def build_s04_ring_half_eternity(size=6.0):
    def lay(L):
        step = 5.1
        for i in range(7):
            daisy(L, 'S', (i - 3) * step, 0, i * 17)
    return ring('s04-ring-half-eternity', lay, size, 'slim', w_top=2.2)


@set_piece('s04-ring-stacker', 'Marquise Daisy Stacker', 'ring', SET,
           'Dainty band: one slim metal daisy flanked by two white 4x2 marquise petals.')
def build_s04_ring_stacker(size=6.0):
    def lay(L):
        daisy(L, 'S')
        petal_stone(L, 4.6, 0, 0); petal_stone(L, -4.6, 0, 0)
    return ring('s04-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s04-ring-bypass', 'Marquise Daisy Bypass Ring', 'ring', SET,
           'Open bypass ring: a marquise daisy on one end, a slim metal daisy and leaf on the other.')
def build_s04_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); daisy(L, 'M'); return union(L.parts), L.seats
    def end_b():
        L = Layout(); daisy(L, 'S'); blade(L, 2.0, -2.0, -60, 3.0); return union(L.parts), L.seats
    return bypass('s04-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s04-ring-toi-et-moi', 'Marquise Daisy Toi et Moi', 'ring', SET,
           'Two marquise daisies side by side, one yellow-hearted and one champagne-hearted, on a split shank.')
def build_s04_ring_toi_et_moi(size=6.0):
    def lay(L):
        daisy(L, 'M', -3.7, -0.8, 0)
        daisy(L, 'M', 3.7, 0.8, 30, centre='champagne')
    return ring('s04-ring-toi-et-moi', lay, size, 'split', gap_top=3.6)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s04-cuff-meadow', 'Marquise Daisy Meadow Cuff', 'bracelet', SET,
           'Cuff with a graduated garland: marquise daisies at the centre, slim metal daisies and leaves outward.')
def build_s04_cuff_meadow(size=None):
    def lay(L):
        for i, (s, x) in enumerate([('S', -23), ('M', -16), ('L', -8.0), ('XL', 1.0), ('L', 10.0), ('M', 18), ('S', 25)]):
            daisy(L, s, x, 0.3 * (i % 2) - 0.15, i * 19)
        for x, sgn in ((-12.2, -1), (-3.6, 1), (5.6, -1), (14.2, 1)):
            blade(L, x, 2.6 * sgn, 90 * sgn, 3.4)
    return cuff('s04-cuff-meadow', lay, w=4.0, t=1.7)


@set_piece('s04-bangle', 'Daisy Chain Bangle', 'bracelet', SET,
           'Slim closed bangle: eight slim metal daisies spaced round it, a white marquise petal between each.')
def build_s04_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n = 8
        C = 2 * math.pi * R
        for i in range(n):
            x = (i * C / n + math.pi * R) % C - math.pi * R
            daisy(L, 'S', x, 0, i * 23)
            xm = ((i + 0.5) * C / n + math.pi * R) % C - math.pi * R
            petal_stone(L, xm, 0, 0)
    return bangle('s04-bangle', lay, w=2.6, t=1.6)


@set_piece('s04-chain-bracelet', 'Marquise Daisy Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a single marquise-daisy station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s04_chain_bracelet(size=None):
    return station('s04-chain-bracelet', 'bracelet', lambda L: daisy(L, 'M'))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s04-pendant', 'Marquise Daisy Pendant', 'necklace', SET,
           'Big marquise daisy with a slim leaf, on an 18 in chain.', bom=BOM['necklace18'])
def build_s04_pendant(size=None):
    return pendant('s04-pendant', lambda L: (daisy(L, 'XL'), blade(L, 3.6, -5.2, -65, 4.2)))


@set_piece('s04-station-necklace', 'Marquise Daisy Station Necklace', 'necklace', SET,
           'Daisy bar: a marquise daisy between two slim metal daisies, on a 16 in chain.', bom=BOM['necklace16'])
def build_s04_station_necklace(size=None):
    return station('s04-station-necklace', 'necklace',
                   lambda L: (daisy(L, 'S', -6.6, 0, 0), daisy(L, 'L'), daisy(L, 'S', 6.6, 0, 18)))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s04-studs', 'Marquise Daisy Studs', 'earrings', SET,
           'Marquise daisy studs (pair): six white petals round a yellow centre.', bom=BOM['stud'], qty=2)
def build_s04_studs(size=None):
    return earring('s04-studs', lambda L: daisy(L, 'M'), 'stud')


@set_piece('s04-drops', 'Marquise Daisy Drops', 'earrings', SET,
           'Drops (pair) on ear wires: a slim metal daisy above a marquise daisy.', bom=BOM['drop'], qty=2)
def build_s04_drops(size=None):
    def lay(L):
        daisy(L, 'S', 0, 0, 0)
        daisy(L, 'L', 0, -7.2, 0)
    return earring('s04-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s04-anklet', 'Daisy Chain Anklet', 'anklet', SET,
           'Anklet chain with a station of two slim metal daisies (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s04_anklet(size=None):
    return station('s04-anklet', 'anklet', lambda L: (daisy(L, 'S', -2.6, 0, 0), daisy(L, 'S', 2.6, 0, 18)))


@set_piece('s04-tiara', 'Marquise Daisy Tiara', 'tiara', SET,
           'Daisy meadow tiara rising to a big marquise daisy, slim metal daisies at the sides, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s04_tiara(size=None):
    def lay(L):
        for x in range(-56, 57, 8):
            ax = abs(x)
            s = 'XL' if ax == 0 else 'L' if ax <= 8 else 'M' if ax <= 24 else 'S'
            h = {'XL': 10.0, 'L': 7.0, 'M': 5.2, 'S': 3.4}[s] + (6 - ax / 10.0 if ax < 40 else 0)
            daisy(L, s, x, h, x * 7)
            L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.0, h - 1.0), 0.5]], 0.55, 10))
        for x in (-20, 20):
            blade(L, x, 11.0, 90 + (8 if x < 0 else -8), 4.2)
    return tiara('s04-tiara', lay)
