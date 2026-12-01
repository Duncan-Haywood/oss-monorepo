"""Set s25, "Lotus & Water Lily": floating lotus blooms and water lilies resting on round, notched lily pads.

Theme: serene pond flowers. A lotus is two tiers of pointed petals (a low open outer ring and a raised
inner cup) around a pink or white prong-set centre; a water lily is a flat star of pointed petals; the
lily pad is a round disc with its signature V notch and fine radial veins, often carrying a small mint
"dewdrop". Palette: pink and white lotus centres, blush accents, mint dewdrops on the pads.
Scale ladder of one motif family:
  XL  lotus      8 outer petals 5.4 mm + 6 inner 4.0 mm, 4 mm pink centre   (statement, pendant, tiara)
  L   lotus      8 outer petals 4.4 mm + 6 inner 3.6 mm, 3 mm pink centre   (cluster, cuff, drops)
  M   water lily 8 flat pointed petals 3.0 mm, 2 mm centre                 (bands, studs, stations)
  S   water lily 8 flat pointed petals 2.3 mm, 1.5 mm centre               (stackers, eternity, accents)
  pad  round notched lily pad, 4-9 mm across, optional 1.5-2 mm mint dewdrop
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import math
import shapely.geometry as sg
from pieces import *  # noqa: F401,F403

SET = 's25'
THEME = 'Lotus & Water Lily'

LOTUS_PETAL = dict(a=0.62, b=0.85)       # broad belly, drawn to a soft point
# size: (outer L, outer W, inner L, inner W, centre d)
LOTUS = dict(XL=(5.4, 3.0, 4.0, 2.6, 4.0), L=(4.4, 2.6, 3.6, 2.3, 3.0))
LILY = dict(M=(3.0, 1.7, 2.0), S=(2.3, 1.45, 1.5))
LILY_S_PETAL = dict(a=0.6, b=0.6)      # blunter tip at the flat small sizes: casts full


def lotus(L, size='XL', x=0.0, y=0.0, rot=0.0, color='pink', z=0.0):
    ol, ow, il, iw, d = LOTUS[size]
    layers = [dict(n=8, L=ol, W=ow, t=0.95, tilt=10, cup=0.16, cross=0.25, shape=LOTUS_PETAL, groove=True),
              dict(n=6, L=il, W=iw, t=1.0, tilt=34 if size == 'XL' else 26, rot=22.5, z=0.45, cup=0.18, cross=0.3, shape=LOTUS_PETAL,
                   groove=False)]
    center = dict(d=d, kind='prong4', color=color, z=0.55 + 0.45 + 0.43 * d + 0.3)
    m, s = flower3d(layers, center)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def lily(L, size='M', x=0.0, y=0.0, rot=0.0, color='pink', z=0.0):
    pl, pw, d = LILY[size]
    m, s = floret(d, 'bezel', color, 8, pl, pw, shape=LILY_S_PETAL)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def pad_shape(r):
    """round lily pad with a V notch pointing toward +x."""
    disc = sg.Point(0, 0).buffer(r, 48)
    notch = sg.Polygon([(r * 0.08, 0), (r * 1.3, r * 0.42), (r * 1.3, -r * 0.42)])
    return disc.difference(notch).buffer(0.2).buffer(-0.2)


def pad(L, r=3.0, x=0.0, y=0.0, rot=0.0, dew=None, dew_color='mint', veins=True):
    """lily pad (flat plate) with grooved radial veins; `dew` = stone size of a mint dewdrop on it."""
    m = plate(pad_shape(r), 1.0, 0.0, refine=None)
    if veins and r >= 2.8:
        for a in range(40, 330, 56):
            ar = math.radians(a)
            g = capsule_chain([[0.9 * math.cos(ar), 0.9 * math.sin(ar), 1.05],
                               [(r - 0.8) * math.cos(ar), (r - 0.8) * math.sin(ar), 1.05]], 0.2, 8)
            m = m - g
    seats = []
    if dew:
        dx, dy = -r * 0.25, r * 0.2
        m = union([m, M.cylinder(1.25, 0.36 * dew + 0.45, 0.36 * dew + 0.45, 24).translate([dx, dy, 0])])
        seats.append(dict(kind='bezel', d=dew, pos=(dx, dy, 1.25 + 0.1), color=dew_color))
    L.put(m, seats, x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s25-ring-statement', 'Lotus Statement Ring', 'ring', SET,
           'One large two-tier lotus with a 4 mm pink centre, a notched lily pad on each shoulder.')
def build_s25_ring_statement(size=6.0):
    def lay(L):
        pad(L, 2.9, 6.6, -0.3, 200, dew=1.5)
        pad(L, 2.9, -6.6, 0.3, 20, dew=1.5)
        lotus(L, 'XL')
    return ring('s25-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s25-ring-cluster', 'Lotus Pond Cluster Ring', 'ring', SET,
           'A lotus between two lily pads, each pad carrying a little white water lily.')
def build_s25_ring_cluster(size=6.0):
    def lay(L):
        for sgn in (-1, 1):
            pad(L, 3.3, sgn * 6.0, -0.7, 90 + sgn * 90 + sgn * 25, veins=True)
            lily(L, 'S', sgn * 6.4, -0.9, sgn * 10, 'white', z=0.6)
        lotus(L, 'L', 0, 0.4)
    return ring('s25-ring-cluster', lay, size, 'split', gap_top=4.0)


@set_piece('s25-ring-eternity', 'Water Lily Eternity Band', 'ring', SET,
           'Small water lilies and tiny lily pads with mint dewdrops alternating all the way round.')
def build_s25_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        n = 14
        C = 2 * math.pi * R
        for i in range(n):
            x = (i * C / n + C / 2) % C - C / 2
            if i % 2:
                lily(L, 'S', x, 0, i * 23, 'pink')
            else:
                pad(L, 1.75, x, 0, 90 + i * 40, veins=False)
    return ring('s25-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s25-ring-stacker', 'Water Lily Stacker', 'ring', SET,
           'Dainty band with one small pink water lily between two tiny lily pads.')
def build_s25_ring_stacker(size=6.0):
    def lay(L):
        pad(L, 1.7, 3.5, 0, 180, veins=False)
        pad(L, 1.7, -3.5, 0, 0, veins=False)
        lily(L, 'S')
    return ring('s25-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s25-ring-bypass', 'Lotus & Lily Pad Bypass Ring', 'ring', SET,
           'Open bypass: a lotus on one end, a lily pad carrying a white water lily on the other.')
def build_s25_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); lotus(L, 'L', color='pink'); return union(L.parts), L.seats

    def end_b():
        L = Layout()
        pad(L, 3.4, 0, 0, 140, veins=False)
        lily(L, 'S', 0, 0, 0, 'white', z=0.6)
        return union(L.parts), L.seats
    return bypass('s25-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s25-ring-garland', 'Lotus Pond Half Band', 'ring', SET,
           'Half band of a floating pond: pads and water lilies graduating up to a lotus at the centre.')
def build_s25_ring_garland(size=6.0):
    def lay(L):
        pad(L, 2.0, -10.0, 0, 0, veins=False)
        pad(L, 2.0, 10.0, 0, 180, veins=False)
        lily(L, 'M', -6.1, 0, 10, 'white')
        lily(L, 'M', 6.1, 0, -10, 'white')
        lotus(L, 'L', 0, 0, 0, 'pink')
    return ring('s25-ring-garland', lay, size, 'slim', w_top=2.2)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s25-cuff-pond', 'Lotus Pond Cuff', 'bracelet', SET,
           'Cuff with a floating pond across the top: a big lotus, two smaller lotuses, water lilies and pads.')
def build_s25_cuff_pond(size=None):
    def lay(L):
        for x, rot in ((-24, 0), (24, 180)):
            pad(L, 2.8, x, 0, rot, dew=1.5)
        for x in (-18.5, 18.5):
            lily(L, 'M', x, 0, x * 3, 'white')
        for x in (-12, 12):
            lotus(L, 'L', x, 0, x * 2, 'blush')
        for x, rot in ((-6.5, 200), (6.5, -20)):
            pad(L, 2.6, x, -1.4, rot, veins=False)
        lotus(L, 'XL', 0, 0.3, 0, 'pink')
    return cuff('s25-cuff-pond', lay, w=4.0, t=1.7)


@set_piece('s25-bangle-lilies', 'Water Lily Bangle', 'bracelet', SET,
           'Slim closed bangle ringed with twelve water lilies, a lily pad between each.')
def build_s25_bangle_lilies(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        C = 2 * math.pi * R
        for i in range(24):
            x = (i * C / 24 + C / 2) % C - C / 2
            if i % 2:
                lily(L, 'M', x, 0, i * 20, 'pink' if i % 4 == 1 else 'white')
            else:
                pad(L, 2.2, x, 0, 90 + i * 35, veins=False)
    return bangle('s25-bangle-lilies', lay, w=2.6, t=1.6)


@set_piece('s25-chain-bracelet', 'Lily Pad Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one station: a pink water lily resting on a lily pad (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s25_chain_bracelet(size=None):
    return station('s25-chain-bracelet', 'bracelet',
                   lambda L: (pad(L, 3.4, -1.2, -0.3, 180), lily(L, 'M', 0.9, 0.3, 0, 'pink', z=0.6)))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s25-pendant', 'Lotus Pendant', 'necklace', SET,
           'A large lotus floating above two lily pads, one with a mint dewdrop, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s25_pendant(size=None):
    def lay(L):
        pad(L, 4.0, -3.0, -5.4, 30, dew=2.0)
        pad(L, 2.8, 4.4, -5.6, 150, veins=True)
        lotus(L, 'XL', 0, 0.6, 0, 'pink')
    return pendant('s25-pendant', lay)


@set_piece('s25-station-necklace', 'Lotus & Lily Station Necklace', 'necklace', SET,
           'A lotus between two white water lilies on a 16 in chain (stations at each end).',
           bom=BOM['necklace16'])
def build_s25_station_necklace(size=None):
    return station('s25-station-necklace', 'necklace',
                   lambda L: (lily(L, 'M', -6.0, 0, 0, 'white'), lily(L, 'M', 6.0, 0, 22, 'white'),
                              lotus(L, 'L', 0, 0, 0, 'pink')))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s25-studs', 'Water Lily Studs', 'earrings', SET, 'Pink-centred water lily resting on a little lily pad (pair of studs).',
           bom=BOM['stud'], qty=2)
def build_s25_studs(size=None):
    return earring('s25-studs', lambda L: (pad(L, 2.5, 1.2, -1.2, -45, veins=False),
                                           lily(L, 'M', 0, 0, 0, 'pink', z=0.6)), 'stud')


@set_piece('s25-drops', 'Lotus & Lily Pad Drops', 'earrings', SET,
           'A lotus above a hanging lily pad with a mint dewdrop (pair) on ear wires.', bom=BOM['drop'], qty=2)
def build_s25_drops(size=None):
    return earring('s25-drops', lambda L: (pad(L, 3.2, 0, -6.4, -90, dew=1.8), lotus(L, 'L', 0, 0, 0, 'pink')),
                   'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s25-anklet', 'Lily Pad Anklet', 'anklet', SET,
           'Anklet with one station: a pink water lily between two tiny lily pads (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s25_anklet(size=None):
    return station('s25-anklet', 'anklet',
                   lambda L: (pad(L, 2.0, -4.3, 0, 120, veins=False), pad(L, 2.0, 4.3, 0, 60, veins=False),
                              lily(L, 'M', 0, 0, 0, 'pink')))


@set_piece('s25-tiara', 'Lotus Pond Tiara', 'tiara', SET,
           'A pond of lotuses and water lilies on stems rising over a band of lily pads, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s25_tiara(size=None):
    def lay(L):
        for k, x in enumerate(range(-60, 61, 8)):
            if abs(x) > 4:
                pad(L, 3.1, x, 3.0, 90 + (35 if k % 2 else -35), veins=abs(x) < 30)
        for x in range(-56, 57, 8):
            ax = abs(x)
            if ax == 0:
                s, h = 'XL', 16.5
            elif ax <= 16:
                s, h = 'L', 13.0 - ax * 0.15
            else:
                s, h = 'M', 9.5 - (ax - 24) * 0.09
            if s in ('XL', 'L'):
                lotus(L, s, x, h, x * 5, 'pink' if s == 'XL' else 'blush')
            else:
                lily(L, s, x, h, x * 7, 'white' if (ax // 8) % 2 else 'pink')
            L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.0, h - 1.0), 0.5]], 0.55, 10))
    return tiara('s25-tiara', lay)
