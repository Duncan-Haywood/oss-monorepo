"""Set s26, "Wildflower Meadow": a loose, sunny handful of meadow flowers.

Theme: three wildflowers mixed casually, as if picked on a walk, with slim grass-blade leaves between:
  poppy       four broad ruffled petals round a peach / pink / blush centre (the big flower of the set)
  cornflower  nine flared, fringe-tipped petals round an aqua or lavender centre (the mid flower)
  daisy       ten to twelve slim petals round a sunny yellow centre (the little flower)
One motif family at a ladder of scales, so every piece reads as the same meadow:
  XL  poppy 5.2 mm petals, two layers, 4 mm centre       (statement ring, pendant, tiara centre)
  L   poppy 4.2 mm petals, 3 mm centre                   (cluster, bypass, cuff, drops, tiara)
  M   poppy 3.2 / cornflower 3.0 / daisy 3.0 mm, 2 mm centres (bands, studs, stations)
  S   cornflower 2.4 / daisy 2.4 mm petals, 1.5 mm centres  (stackers, eternity, anklet, accents)
Flowers are mixed loosely (slight offsets, varied turns), never in a strict repeat. Small flowers are flat
florets (they cast cleanly); only the L and XL poppies have tilted, cupped petals.
Palette: multicolour pastels on bright metal: peach, pink, blush, aqua, lavender, yellow, with mint buds.
Original design. Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's26'
THEME = 'Wildflower Meadow'

POPPY = dict(a=0.5, b=0.2, ruffle=0.1, ruffle_n=3)      # broad, full-tipped, softly ruffled petal
CORN = dict(a=1.0, b=0.2, notch=0.32)                   # flared, with a fringed (notched) tip
DAISY_P = dict(a=0.45, b=0.3)                           # slim, rounded tip

POPPY_COLORS = ('peach', 'pink', 'blush')
CORN_COLORS = ('aqua', 'lavender')


def poppy(L, size='L', x=0.0, y=0.0, rot=0.0, color='peach', z=0.0):
    if size == 'XL':
        b, bs = blossom(4.0, 'prong4', color, 4, 5.4, 5.8, POPPY, 16)
        b = union([b, stamen_ring(3.05, 14, 0.42, 1.35)])
    elif size == 'L':
        b, bs = blossom(3.0, 'prong4', color, 4, 4.3, 4.7, POPPY, 14)
        b = union([b, stamen_ring(2.45, 11, 0.38, 1.25)])
    else:  # M: flat
        b, bs = floret(2.0, 'bezel', color, 4, 3.2, 3.1, POPPY)
    L.put(b, bs, x=x, y=y, z=z, rot=rot)


def stamen_ring(r, n, br, z):
    """the poppy's ring of stamens: little beads round the centre stone, fused to its stem"""
    parts = [M.cylinder(z, r + 0.1, r - 0.25, 40)]
    for i in range(n):
        a = 2 * math.pi * i / n
        parts.append(M.sphere(br, 12).translate([r * math.cos(a), r * math.sin(a), z]))
    return union(parts)


def cornflower(L, size='M', x=0.0, y=0.0, rot=0.0, color='aqua', z=0.0):
    if size == 'M':
        b, bs = floret(2.0, 'bezel', color, 9, 3.1, 1.65, CORN)
    else:
        b, bs = floret(1.5, 'bezel', color, 9, 2.5, 1.4, CORN)
    L.put(b, bs, x=x, y=y, z=z, rot=rot)


def daisy(L, size='S', x=0.0, y=0.0, rot=0.0, color='yellow', z=0.0):
    if size == 'M':
        b, bs = floret(2.0, 'bezel', color, 12, 3.0, 1.15, DAISY_P)
    else:
        b, bs = floret(1.5, 'bezel', color, 10, 2.4, 1.0, DAISY_P)
    L.put(b, bs, x=x, y=y, z=z, rot=rot)


def grass(L, x, y, rot, length=3.6, w=None):
    """slim grass-blade leaf"""
    L.put(leaf(length, w or max(1.45, length * 0.36)), x=x, y=y, rot=rot)


def bud(L, x, y, color='mint'):
    """a tiny round bud: a 1.5 mm stone on a little dome"""
    L.put(M.cylinder(1.0, 1.15, 1.0, 24), [dict(kind='bezel', d=1.5, pos=(0, 0, 1.3), color=color)], x=x, y=y)


# ------------------------------------------------------------------ rings (6)

@set_piece('s26-ring-statement', 'Wildflower Meadow Statement Ring', 'ring', SET,
           'A big two-layer poppy with a peach centre, a cornflower and a daisy tucked at its shoulders.')
def build_s26_ring_statement(size=6.0):
    def lay(L):
        poppy(L, 'XL', 0, 0, 45, 'peach')
        cornflower(L, 'S', 7.0, 1.2, 15, 'aqua')
        daisy(L, 'S', -7.2, -1.0, 40)
        grass(L, 6.2, -1.8, -25, 3.2); grass(L, -6.2, 1.9, 155, 3.2)
    return ring('s26-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s26-ring-cluster', 'Wildflower Meadow Posy Ring', 'ring', SET,
           'A casual posy: pink poppy, lavender cornflower and a yellow daisy bunched with grass and a mint bud.')
def build_s26_ring_cluster(size=6.0):
    def lay(L):
        poppy(L, 'L', -1.6, 0.6, 20, 'pink')
        cornflower(L, 'M', 4.0, -1.3, 10, 'lavender')
        daisy(L, 'S', 4.3, 2.4, 30)
        bud(L, -5.6, -1.9)
        grass(L, -5.0, 2.0, 160, 3.0); grass(L, 7.2, -0.2, -10, 2.8)
    return ring('s26-ring-cluster', lay, size, 'split', gap_top=4.0)


@set_piece('s26-ring-eternity', 'Wildflower Meadow Half-Eternity Band', 'ring', SET,
           'Half band of little daisies and cornflowers in turn, yellow, aqua and lavender.')
def build_s26_ring_eternity(size=6.0):
    def lay(L):
        for i in range(7):
            x = (i - 3) * 3.25
            if i % 2:
                cornflower(L, 'S', x, 0, i * 23, CORN_COLORS[(i // 2) % 2])
            else:
                daisy(L, 'S', x, 0, i * 17)
    return ring('s26-ring-eternity', lay, size, 'slim', w_bot=1.7, w_top=2.0, t_bot=1.4, t_top=1.5)


@set_piece('s26-ring-stacker', 'Wildflower Meadow Daisy Stacker', 'ring', SET,
           'Dainty band with one little daisy and a blade of grass either side.')
def build_s26_ring_stacker(size=6.0):
    def lay(L):
        daisy(L, 'S')
        grass(L, 2.9, 0.3, 12, 2.8); grass(L, -2.9, -0.3, 192, 2.8)
    return ring('s26-ring-stacker', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.5, t_top=1.6)


@set_piece('s26-ring-bypass', 'Wildflower Meadow Bypass Ring', 'ring', SET,
           'Open bypass ring: a peach poppy at one end, an aqua cornflower and grass blade at the other.')
def build_s26_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); poppy(L, 'L', color='peach', rot=30); return union(L.parts), L.seats
    def end_b():
        L = Layout(); cornflower(L, 'M', color='aqua'); grass(L, 2.0, -1.3, -15, 3.0); return union(L.parts), L.seats
    return bypass('s26-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s26-ring-garland', 'Wildflower Meadow Garland Band', 'ring', SET,
           'A loose garland across the top: daisies, cornflowers and a small poppy with grass between.')
def build_s26_ring_garland(size=6.0):
    def lay(L):
        daisy(L, 'S', -9.0, 0.3, 10)
        cornflower(L, 'S', -5.6, -0.3, 30, 'lavender')
        poppy(L, 'M', -1.6, 0.2, 20, 'blush')
        daisy(L, 'M', 2.6, -0.2, 5)
        cornflower(L, 'S', 6.3, 0.3, 0, 'aqua')
        daisy(L, 'S', 9.4, -0.2, 40)
    return ring('s26-ring-garland', lay, size, 'slim', w_top=2.2)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s26-cuff-meadow', 'Wildflower Meadow Cuff', 'bracelet', SET,
           'Cuff strewn with a loose meadow: a big poppy at the centre, cornflowers, daisies and grass.')
def build_s26_cuff_meadow(size=None):
    def lay(L):
        poppy(L, 'L', 0, 0, 30, 'peach')
        cornflower(L, 'M', -6.2, 0.7, 10, 'aqua'); cornflower(L, 'M', 6.4, -0.6, 25, 'lavender')
        daisy(L, 'M', -11.6, -0.6, 0); daisy(L, 'M', 11.8, 0.5, 15)
        poppy(L, 'M', -17.0, 0.4, 20, 'pink'); poppy(L, 'M', 17.2, -0.4, 60, 'blush')
        cornflower(L, 'S', -21.8, -0.5, 0, 'lavender'); cornflower(L, 'S', 21.8, 0.5, 15, 'aqua')
        daisy(L, 'S', -25.4, 0.4, 0); daisy(L, 'S', 25.4, -0.4, 0)
        for x, y, r in [(-9.0, 2.6, 110), (9.2, -2.6, -70), (-14.4, -2.6, -110), (14.6, 2.5, 70), (-3.0, -3.0, -80)]:
            grass(L, x, y, r, 3.0)
    return cuff('s26-cuff-meadow', lay, w=4.0, t=1.7)


@set_piece('s26-bangle', 'Wildflower Meadow Bangle', 'bracelet', SET,
           'Slim closed bangle with nine little flowers round it: daisies, cornflowers and poppies in turn.')
def build_s26_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n = 12
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            k = i % 3
            if k == 0:
                poppy(L, 'M', x, 0, i * 20, POPPY_COLORS[(i // 3) % 3])
            elif k == 1:
                cornflower(L, 'M', x, 0, i * 20, CORN_COLORS[(i // 3) % 2])
            else:
                daisy(L, 'M', x, 0, i * 20)
    return bangle('s26-bangle', lay, w=2.6, t=1.6)


@set_piece('s26-chain-bracelet', 'Wildflower Meadow Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a little posy station: a poppy and a daisy (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s26_chain_bracelet(size=None):
    return station('s26-chain-bracelet', 'bracelet',
                   lambda L: (poppy(L, 'M', -1.6, 0, 15, 'pink'), daisy(L, 'S', 2.6, 0.4, 0)))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s26-pendant', 'Wildflower Meadow Pendant', 'necklace', SET,
           'A big peach poppy with a cornflower, a daisy and grass gathered beneath, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s26_pendant(size=None):
    def lay(L):
        poppy(L, 'XL', 0, 0, 45, 'peach')
        cornflower(L, 'S', 3.3, -4.9, 10, 'aqua')
        daisy(L, 'S', -3.4, -4.7, 0)
        grass(L, 0.0, -4.4, -92, 3.6)
    return pendant('s26-pendant', lay)


@set_piece('s26-station-necklace', 'Wildflower Meadow Station Necklace', 'necklace', SET,
           'A little bar of meadow flowers, daisy, poppy and cornflower, on a 16 in chain.',
           bom=BOM['necklace16'])
def build_s26_station_necklace(size=None):
    return station('s26-station-necklace', 'necklace',
                   lambda L: (daisy(L, 'S', -5.6, 0.3, 0), poppy(L, 'M', -1.2, 0, 20, 'blush'),
                              cornflower(L, 'M', 3.6, -0.2, 10, 'lavender')))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s26-studs', 'Wildflower Meadow Daisy Studs', 'earrings', SET,
           'Daisy studs (pair) with sunny yellow centres.', bom=BOM['stud'], qty=2)
def build_s26_studs(size=None):
    return earring('s26-studs', lambda L: daisy(L, 'M'), 'stud')


@set_piece('s26-drops', 'Wildflower Meadow Drops', 'earrings', SET,
           'Drops (pair) on ear wires: a cornflower above a pink poppy, with a blade of grass.', bom=BOM['drop'], qty=2)
def build_s26_drops(size=None):
    def lay(L):
        cornflower(L, 'M', 0, 0, 0, 'aqua')
        poppy(L, 'L', 0.3, -6.4, 20, 'pink')
        grass(L, 1.4, -2.2, -60, 2.6)
    return earring('s26-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s26-anklet', 'Wildflower Meadow Anklet', 'anklet', SET,
           'Anklet chain with a daisy-and-cornflower station (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s26_anklet(size=None):
    return station('s26-anklet', 'anklet',
                   lambda L: (daisy(L, 'S', -2.9, 0.2, 0), cornflower(L, 'M', 2.7, -0.2, 20, 'aqua')))


@set_piece('s26-tiara', 'Wildflower Meadow Tiara', 'tiara', SET,
           'A meadow of poppies, cornflowers and daisies on stems with grass, rising to a big poppy, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s26_tiara(size=None):
    def lay(L):
        wobs = (1.0, -0.7, 0.3, -1.0, 0.8, -0.3)          # loose, uneven heights: a meadow, not a row
        for i, x in enumerate(range(-54, 55, 6)):
            ax = abs(x)
            wob = wobs[i % 6]
            if ax == 0:
                h = 13.5; poppy(L, 'XL', x, h, 45, 'peach')
            elif ax <= 12:
                h = 9.6 + wob; poppy(L, 'L', x, h, x * 5, 'pink' if x < 0 else 'blush')
            elif ax <= 36:
                h = 7.0 + wob * 1.2
                k = (ax // 6) % 3
                if k == 0:
                    poppy(L, 'M', x, h, x * 5, POPPY_COLORS[(ax // 18) % 3])
                elif k == 1:
                    cornflower(L, 'M', x, h, x * 9, CORN_COLORS[int(x > 0)])
                else:
                    daisy(L, 'M', x, h, x * 7)
            else:
                h = 4.4 + wob * 0.5
                if (ax // 6) % 2:
                    daisy(L, 'S', x, h, x * 7)
                else:
                    cornflower(L, 'S', x, h, x * 5, CORN_COLORS[int(x < 0)])
            if h > 4.0:
                L.put(capsule_chain([[x, 0.8, 0.5], [x + wob * 0.3, h - 1.5, 0.5]], 0.55, 10))
        # grass blades rising from the rail between the flowers, leaning this way and that
        for i, x in enumerate(range(-51, 52, 6)):
            if abs(x) < 4:
                continue
            ln = 5.6 if abs(x) < 38 else 4.0
            L.put(leaf(ln, 1.6), x=x, y=1.2, rot=90 + (14 if i % 2 else -14) + (6 if x > 0 else -6))
    return tiara('s26-tiara', lay)
