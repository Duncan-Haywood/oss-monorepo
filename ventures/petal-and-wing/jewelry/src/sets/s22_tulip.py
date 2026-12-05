"""Set s22, "Tulip": spring tulip cups, closed buds and open blooms, on slim stems with long leaves.

Theme: fresh and simple. Two forms of one flower, at a ladder of scales:
  bud    a closed tulip: a pear stone standing point-up in a cup of two cast petals that hug its sides
  bloom  an open tulip: three cast cup petals (two flaring sides, one centre) round a pink or peach round
Slim wire stems and long, narrow leaves join them. Palette: pink and peach.
Scale ladder (bud pear / bloom round and petal L x W):
  XL  pear 8x5   bloom 5 mm, petals 7.0 x 4.0   (statement ring, pendant, tiara centre)
  L   pear 7x5   bloom 4 mm, petals 6.0 x 3.4   (cluster, cuff, drops, tiara)
  M   pear 6x4   bloom 3 mm, petals 4.8 x 2.8   (most pieces)
  S   pear 5x3   bloom 2 mm, petals 3.6 x 2.2   (stackers, half-eternity, anklet; flat bloom petals)
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import math
import shapely.affinity as sa
import shapely.geometry as sg
from pieces import *  # noqa: F401,F403

SET = 's22'
THEME = 'Tulip'
PLATE_T = 0.95
CUP = dict(a=0.8, b=0.75)  # tulip petal: full at the middle, soft point at the tip
DROP = 0.65  # seat pears low so the head's base sits inside the plate
BUD = dict(XL=(8, 5, 7.0, 3.4), L=(7, 5, 6.3, 3.2), M=(6, 4, 5.4, 2.7), S=(5, 3, 4.4, 2.2))  # pear L, W, petal L, W
BLOOM = dict(XL=(5.0, 7.0, 4.0), L=(4.0, 6.0, 3.4), M=(3.0, 4.8, 2.8), S=(2.0, 3.6, 2.2))  # stone, petal L, W


def _petal(Lp, Wp, flat, low=False):
    if low:  # bud petals: kept below the pear's seat cone so it never shaves them thin
        return petal3d(Lp, Wp, PLATE_T, CUP, tilt=5, cup=0.08, cross=0.12, groove=False)
    if flat:
        return petal3d(Lp, Wp, PLATE_T, CUP, tilt=0, cup=0.0, cross=0.05, groove=False)
    return petal3d(Lp, Wp, PLATE_T, CUP, tilt=12, cup=0.16, cross=0.22, groove=False)


def bud_parts(size='M', color='pink', back=False):
    """closed tulip pointing +y, cup base at the origin. returns (metal, seats).
    back: on flat pieces, a boss behind the pear wraps the bottom of its prong head (no thin light-hole tube)."""
    pl, pw, Lp, Wp = BUD[size]
    flat = False
    cy = pl / 2 + 0.3
    parts = []
    for s in (-1, 1):
        p = _petal(Lp, Wp, flat, low=True).rotate([0, 0, 90 + s * 6]).translate([s * pw * 0.44, 0.1, 0])
        parts.append(p)
    out = sa.translate(sa.rotate(sa.scale(fancy_outline('pear', pl, pw), 0.6, 0.6, origin=(0, 0)), 90, origin=(0, 0)), 0, cy)
    base = out.buffer(0.55).union(sg.Point(0, 0.4).buffer(1.0))
    parts.append(plate(base, PLATE_T, refine=None))
    parts.append(M.sphere(0.95, 18).scale([1, 1, 0.8]).translate([0, 0.1, 0.5]))  # calyx knot
    if back:
        foot = sa.translate(sa.rotate(sa.scale(fancy_outline('pear', pl, pw), 0.45, 0.45, origin=(0, 0)), 90, origin=(0, 0)), 0, cy)
        dz = 0.43 * pw + 2.4 - (PLATE_T + fz(pw) - DROP) + 0.1  # head base reaches 0.43m + 2.4 below the girdle
        if dz > 0:
            parts.append(plate(foot.buffer(prong_radius(pw) + 0.5), dz + 0.5, -dz, refine=None))
    seats = [dict(kind='prong', shape='pear', d=(pl, pw), pos=(0, cy, PLATE_T + fz(pw) - DROP), rot=90, color=color)]
    return union(parts), seats


def bloom_parts(size='M', color='pink'):
    """open tulip pointing +y, cup base at the origin: three cup petals and a round stone in the heart."""
    d, Lp, Wp = BLOOM[size]
    flat = size == 'S'
    parts = []
    for s in (-1, 1):
        parts.append(_petal(Lp, Wp, flat).rotate([0, 0, 90 - s * 24]).translate([s * 0.3, 0, 0]))
    parts.append(_petal(Lp * 1.05, Wp * 1.05, flat).rotate([0, 0, 90]).translate([0, -0.1, 0.15 if flat else 0.3]))
    parts.append(M.sphere(0.9, 18).scale([1, 1, 0.8]).translate([0, 0.0, 0.5]))
    cy = Lp * 0.3
    kind = 'prong4' if d >= 2.5 else 'bezel'
    z = (1.25 if flat else 1.6) + 0.43 * d * (0.6 if flat else 0.75)
    parts.append(M.cylinder(z - 0.1, 0.5 * d + 0.45, 0.5 * d + 0.3, 40).translate([0, cy, 0]))  # pedestal holds the whole seat cone
    seats = [dict(kind=kind, d=d, pos=(0, cy, z), color=color)]
    return union(parts), seats


def bud(L, size='M', x=0.0, y=0.0, rot=0.0, color='pink', back=False):
    """rot: degrees counter-clockwise from pointing +y."""
    m, s = bud_parts(size, color, back)
    L.put(m, s, x=x, y=y, rot=rot)


def bloom(L, size='M', x=0.0, y=0.0, rot=0.0, color='pink'):
    m, s = bloom_parts(size, color)
    L.put(m, s, x=x, y=y, rot=rot)


def stem(L, pts, r=0.5, z=0.5):
    L.put(capsule_chain([[px, py, z] for px, py in pts], r, 10))


def blade(L, x, y, rot, length=7.0, width=2.0):
    """a long tulip leaf: rot is the direction its tip points (deg, 0 = +x)."""
    L.put(leaf(length, width, 0.0, 4), x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s22-ring-statement', 'Tulip Statement Ring', 'ring', SET,
           'One tall closed tulip, a pink 8x5 pear cupped in two cast petals, with a long leaf sweeping round each shoulder.')
def build_s22_ring_statement(size=6.0):
    def lay(L):
        bud(L, 'XL', 0, -4.6, 0, 'pink')
        blade(L, -0.6, -3.6, 188, 7.5, 2.2)
        blade(L, 0.6, -3.6, -8, 7.5, 2.2)
    return ring('s22-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s22-ring-bouquet', 'Tulip Bouquet Ring', 'ring', SET,
           'A small bunch: one open pink tulip between two peach buds leaning out, tied at the base.')
def build_s22_ring_bouquet(size=6.0):
    def lay(L):
        bud(L, 'M', -2.7, -4.0, 38, 'peach')
        bud(L, 'M', 2.7, -4.0, -38, 'peach')
        bloom(L, 'L', 0, -3.6, 0, 'pink')
        stem(L, [(-2.7, -4.0), (0, -4.6), (2.7, -4.0)], 0.5)
    return ring('s22-ring-bouquet', lay, size, 'split', gap_top=4.0)


@set_piece('s22-ring-row', 'Tulip Row Half Eternity', 'ring', SET,
           'Half band of seven tiny open tulips standing in a row, pink and peach.')
def build_s22_ring_row(size=6.0):
    def lay(L):
        for i in range(7):
            x = (i - 3) * 3.5
            bloom(L, 'S', x, -1.6, 0, 'pink' if i % 2 == 0 else 'peach')
    return ring('s22-ring-row', lay, size, 'slim', w_top=2.0)


@set_piece('s22-ring-stacker', 'Tulip Bud Stacker', 'ring', SET,
           'Dainty band with one small peach bud lying along it on a short stem with a slim leaf.')
def build_s22_ring_stacker(size=6.0):
    def lay(L):
        bud(L, 'S', -1.4, 0, -90, 'peach', True)
        stem(L, [(-1.4, 0), (-5.6, -0.3)], 0.5)
        blade(L, -2.2, 0.3, 164, 5.2, 1.8)
    return ring('s22-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s22-ring-bypass', 'Tulip Bypass Ring', 'ring', SET,
           'Open bypass wire: a pink bud on one end and an open peach tulip on the other.')
def build_s22_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); bud(L, 'M', 2.6, 0, 90, 'pink'); return union(L.parts), L.seats
    def end_b():
        L = Layout(); bloom(L, 'M', -2.0, 0, -90, 'peach'); return union(L.parts), L.seats
    return bypass('s22-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s22-ring-toi-et-moi', 'Tulip Toi et Moi', 'ring', SET,
           'Two buds, pink and peach, leaning apart from crossed stems with a leaf.')
def build_s22_ring_toi_et_moi(size=6.0):
    def lay(L):
        bud(L, 'M', -1.6, -1.6, 28, 'pink')
        bud(L, 'M', 1.6, -1.6, -28, 'peach')
        stem(L, [(-1.6, -1.6), (0, -3.6), (1.6, -1.6)], 0.5)
        blade(L, 0.2, -3.6, 190, 5.0, 1.8)
        blade(L, -0.2, -3.6, -10, 5.0, 1.8)
    return ring('s22-ring-toi-et-moi', lay, size, 'split', gap_top=3.6)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s22-cuff-tulip-bed', 'Tulip Bed Cuff', 'bracelet', SET,
           'Cuff with a row of buds and open tulips standing across the top, rising to a big centre bloom.')
def build_s22_cuff_tulip_bed(size=None):
    def lay(L):
        spec = [('bud', 'M', -24, 'peach'), ('bloom', 'L', -16, 'pink'), ('bud', 'L', -8, 'peach'),
                ('bloom', 'XL', 0, 'pink'), ('bud', 'L', 8, 'peach'), ('bloom', 'L', 16, 'pink'), ('bud', 'M', 24, 'peach')]
        for kind, s, x, c in spec:
            (bud if kind == 'bud' else bloom)(L, s, x, -3.0, 0, c)
        for x in (-20, -12, -4, 4, 12, 20):  # a leaf rising between each pair of tulips, leaning outward
            sg_ = 1 if x > 0 else -1
            blade(L, x - sg_ * 1.6, -3.4, 90 - sg_ * 38, 5.6, 1.8)
    return cuff('s22-cuff-tulip-bed', lay, w=4.0, t=1.7)


@set_piece('s22-bangle', 'Tulip Bangle', 'bracelet', SET,
           'Slim closed bangle set round with five small open pink tulips and five peach buds lying along it.')
def build_s22_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(10):
            x = (i * 2 * math.pi * R / 10 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            if i % 2:
                bud(L, 'M', x - 3.0, 0, -90, 'peach')
            else:
                bloom(L, 'M', x, -1.9, 0, 'pink')
    return bangle('s22-bangle', lay, w=2.6, t=1.6)


@set_piece('s22-chain-bracelet', 'Tulip Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one tulip-bud station lying along the chain (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s22_chain_bracelet(size=None):
    def lay(L):
        bud(L, 'M', -1.6, 0, -90, 'pink', True)
        stem(L, [(-1.6, 0), (-4.6, 0)])
        blade(L, -2.4, 0.4, 160, 3.6, 1.5)
    return station('s22-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s22-pendant', 'Tulip Pendant', 'necklace', SET,
           'Large pink tulip bud on a short stem between two long leaves, on an 18 in chain.', bom=BOM['necklace18'])
def build_s22_pendant(size=None):
    def lay(L):
        bud(L, 'XL', 0, 0, 0, 'pink', True)
        stem(L, [(0, 0.2), (0, -5.0)], 0.55)
        blade(L, 0, -4.6, 128, 6.4, 2.0)
        blade(L, 0, -4.6, 52, 6.4, 2.0)
    return pendant('s22-pendant', lay)


@set_piece('s22-station-necklace', 'Tulip Bed Necklace', 'necklace', SET,
           'Three tulips (peach bud, pink bloom, peach bud) standing on a slim bar, on a 16 in chain.', bom=BOM['necklace16'])
def build_s22_station_necklace(size=None):
    def lay(L):
        bud(L, 'S', -5.0, 1.0, 12, 'peach', True)
        bloom(L, 'M', 0, 1.2, 0, 'pink')
        bud(L, 'S', 5.0, 1.0, -12, 'peach', True)
        for x in (-5.0, 0.0, 5.0):
            stem(L, [(x, 0.0), (x, 1.2)], 0.5)
    return station('s22-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s22-studs', 'Tulip Studs', 'earrings', SET, 'Open tulip studs (pair) with pink centres.', bom=BOM['stud'], qty=2)
def build_s22_studs(size=None):
    return earring('s22-studs', lambda L: bloom(L, 'M', 0, -2.0, 0, 'pink'), 'stud')


@set_piece('s22-drops', 'Tulip Bud Drops', 'earrings', SET,
           'Peach tulip buds hanging point-down from a short stem and leaf, on ear wires (pair).', bom=BOM['drop'], qty=2)
def build_s22_drops(size=None):
    def lay(L):
        bud(L, 'L', 0, 0, 180, 'peach', True)
        stem(L, [(0, -0.2), (0, 3.0)], 0.5)
        blade(L, 0.2, 1.2, 40, 3.4, 1.5)
    return earring('s22-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s22-anklet', 'Tulip Anklet', 'anklet', SET,
           'Anklet station of two small buds, pink and peach, pointing apart from a leafy middle (9 in chain).', bom=BOM['anklet'])
def build_s22_anklet(size=None):
    def lay(L):
        bud(L, 'S', -0.8, 0, 90, 'pink', True)
        bud(L, 'S', 0.8, 0, -90, 'peach', True)
        stem(L, [(-0.8, 0), (0.8, 0)], 0.5)
    return station('s22-anklet', 'anklet', lay)


@set_piece('s22-tiara', 'Tulip Tiara', 'tiara', SET,
           'A row of tulips on slim stems, buds and blooms in pink and peach, rising to a tall centre bud, with long leaves.',
           bom=BOM['tiara'])
def build_s22_tiara(size=None):
    def lay(L):
        xs = [i * 7.5 for i in range(-8, 9)]
        for i, x in enumerate(xs):
            ax = abs(x)
            s = 'XL' if ax == 0 else 'L' if ax <= 15 else 'M' if ax <= 38 else 'S'
            h = 3.2 + 13.0 * (1 - (ax / 64.0) ** 1.4)
            c = 'pink' if i % 2 == 0 else 'peach'
            if i % 2 == 0:  # buds on the even stems, the tall centre one included
                bud(L, s, x, h, 0, c, True)
            else:
                bloom(L, s, x, h, 0, c)
            stem(L, [(x, 0.8), (x, h + 0.3)], 0.6)
        for i, x in enumerate(xs[:-1]):  # a long leaf leaning from each stem to the next ties the row together
            x2 = x + 7.5
            sgn = 1 if x < 0 else -1
            x0 = x if sgn > 0 else x2
            blade(L, x0, 1.8, 90 - sgn * 42, 8.6 if abs(x + 3.75) < 30 else 7.2, 2.1)
    return tiara('s22-tiara', lay)
