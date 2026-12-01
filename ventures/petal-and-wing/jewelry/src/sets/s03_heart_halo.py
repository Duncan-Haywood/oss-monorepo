"""Set s03, "Heart Halo": pink heart-cut stones ringed by halos of tiny white stones, with open silver hearts.

Two motifs at a ladder of scales, so every piece reads as one family:
  halo heart  (pink heart-cut stone in three prongs, a ring of bead-set white stones, scalloped rim)
    XL  8 mm heart, 1.8 mm halo   (pendant, tiara centre, cuff centre)
    L   6 mm heart, 1.5 mm halo   (statement ring, drops, tiara)
    M   5 mm heart, 1.5 mm halo   (trio, toi et moi, stations, bypass)
    S   4 mm heart, 1.5 mm halo   (studs, stacker accents, chain stations, bangle)
  open heart  (a pierced silver heart outline with a scalloped outer edge, sometimes one tiny stone)
    OL 7 mm, OM 5.6 mm, OS 4.6 mm
Palette: pink and blush hearts, white halos, a touch of pink in the small accents.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's03'
THEME = 'Heart Halo'
HALO = dict(XL=(8, 1.8), L=(6, 1.5), M=(5, 1.5), S=(4, 1.5))
OPEN = dict(OL=7.0, OM=5.6, OS=4.6)
PT = 1.0  # plate thickness under every motif


def heart_stone_outline(s):
    """the heart-cut stone's outline in the local frame, point down (-y), as the seat draws it (rot -90)."""
    return sa.rotate(fancy_outline('heart', s, s), -90, origin=(0, 0))


def halo_heart_parts(size='M', color='pink', halo_color='white'):
    """(metal, seats): heart stone in prongs inside a ring of bead-set stones; the rim scallops round each one."""
    s, d = HALO[size]
    o = heart_stone_outline(s)
    off = d / 2 + 0.6
    path = o.buffer(off + 1.2, join_style=1).buffer(-1.2, join_style=1)  # soften the notch so stones don't crowd
    ring = path.exterior
    n = max(6, int(ring.length // (d + 0.5)))
    seats, discs = [], [path]
    for i in range(n):
        p = ring.interpolate(i * ring.length / n)
        seats.append(dict(kind='cup', d=d, pos=(p.x, p.y, PT + 0.12), color=halo_color))
        discs.append(p.buffer(d / 2 + 0.55, 24))
    base = so.unary_union(discs).buffer(0.02)
    # under-gallery: a rail beneath the halo that the bead-setting posts stand in, so the back reads as a basket
    gz = PT + 0.12 - (0.43 * d + 1.6)
    gallery = plate(ring.buffer(0.8, join_style=1), -gz + 0.05, z0=gz, refine=None)
    metal = union([plate(base, PT, refine=None), gallery])
    seats.append(dict(kind='prong', shape='heart', d=(s, s), pos=(0, 0, PT + 0.43 * s + 0.15), rot=-90, color=color))
    return metal, seats


def halo_heart(L, size='M', x=0.0, y=0.0, rot=0.0, color='pink'):
    m, s = halo_heart_parts(size, color)
    L.put(m, s, x=x, y=y, rot=rot)


def open_heart_shape(w, wire=0.95, scallop=True):
    """2D open heart (point down, centred on its bounding box) with an optional scalloped outer edge."""
    h = heart(w)
    b = h.bounds
    h = sa.translate(h, -(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2)
    inner = h.buffer(-wire, join_style=1)
    shp = h
    if scallop:
        ext = h.exterior
        n = max(10, int(ext.length // 1.15))
        shp = so.unary_union([h] + [ext.interpolate(i * ext.length / n).buffer(0.5, 16) for i in range(n)])
    return shp.difference(inner).buffer(0.03).buffer(-0.03), h


def open_heart_parts(size='OM', stone=None, color='pink'):
    """(metal, seats): open scalloped silver heart; `stone` = 'notch' or 'point' puts a 1.5 mm stone there."""
    w = OPEN[size]
    shp, h = open_heart_shape(w)
    metal = plate(shp, PT, refine=None)
    seats = []
    if stone:
        b = h.bounds
        if stone == 'notch':
            # the heart's notch sits on the centre line, a little below the top of the lobes
            top = max(y for x, y in h.exterior.coords if abs(x) < 0.15 * w)
            sx, sy = 0.0, top - 0.35
        else:
            sx, sy = 0.0, b[1] + 0.45
        metal = union([metal, M.cylinder(PT, 1.15, 1.15, 24).translate([sx, sy, 0])])
        seats.append(dict(kind='cup', d=1.5, pos=(sx, sy, PT + 0.12), color=color))
    return metal, seats


def open_heart(L, size='OM', x=0.0, y=0.0, rot=0.0, stone=None, color='pink'):
    m, s = open_heart_parts(size, stone, color)
    L.put(m, s, x=x, y=y, rot=rot)


def bead_stone(L, x, y, color='white', d=1.5):
    """a single bead-set accent stone on a small round pad."""
    L.put(M.cylinder(PT, d / 2 + 0.6, d / 2 + 0.6, 24), [dict(kind='cup', d=d, pos=(0, 0, PT + 0.12), color=color)], x=x, y=y)


# ------------------------------------------------------------------ rings (6)

@set_piece('s03-ring-statement', 'Heart Halo Statement Ring', 'ring', SET,
           'A 6 mm pink heart in a scalloped halo of white stones, with a small open heart on each shoulder.')
def build_s03_ring_statement(size=6.0):
    def lay(L):
        halo_heart(L, 'L', 0, 0.3)
        open_heart(L, 'OS', 6.9, -0.4, 90)
        open_heart(L, 'OS', -6.9, -0.4, -90)
    return ring('s03-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s03-ring-trio', 'Heart Halo Trio Ring', 'ring', SET,
           'Three haloed hearts, a 5 mm pink between two 4 mm blush, on a split shank.')
def build_s03_ring_trio(size=6.0):
    def lay(L):
        halo_heart(L, 'M', 0, 0.3)
        halo_heart(L, 'S', -6.6, -0.5, 18, 'blush')
        halo_heart(L, 'S', 6.6, -0.5, -18, 'blush')
    return ring('s03-ring-trio', lay, size, 'split', gap_top=4.0)


@set_piece('s03-ring-open-hearts', 'Open Hearts Half-Eternity Band', 'ring', SET,
           'Half band of scalloped open hearts laid end to end, a white stone between each.')
def build_s03_ring_open_hearts(size=6.0):
    def lay(L):
        w = OPEN['OS']
        pitch = w + 1.2
        for i in range(-3, 4):
            open_heart(L, 'OS', i * pitch, 0, 90)
        for i in range(-3, 3):
            bead_stone(L, (i + 0.5) * pitch, 0, 'pink' if i % 2 else 'white')
    return ring('s03-ring-open-hearts', lay, size, 'slim', w_top=2.0)


@set_piece('s03-ring-stacker', 'Little Open Heart Stacker', 'ring', SET,
           'Dainty band with one small scalloped open heart and a pink stone at its notch.')
def build_s03_ring_stacker(size=6.0):
    def lay(L):
        open_heart(L, 'OS', 0, 0, 0, stone='notch')
    return ring('s03-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s03-ring-bypass', 'Heart Halo Bypass Ring', 'ring', SET,
           'Open bypass ending in a haloed pink heart on one side and an open silver heart on the other.')
def build_s03_ring_bypass(size=6.0):
    def end_a():
        return halo_heart_parts('M', 'pink')
    def end_b():
        return open_heart_parts('OM', 'point', 'pink')
    return bypass('s03-ring-bypass', size, end_a, end_b, leaves=False, color='white')


@set_piece('s03-ring-toi-et-moi', 'Heart Halo Toi et Moi', 'ring', SET,
           'Two haloed hearts, pink and blush, leaning toward each other on a split shank.')
def build_s03_ring_toi_et_moi(size=6.0):
    def lay(L):
        halo_heart(L, 'M', -4.4, 0.9, 22, 'pink')
        halo_heart(L, 'M', 4.4, -0.9, -22, 'blush')
    return ring('s03-ring-toi-et-moi', lay, size, 'split', gap_top=4.0)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s03-cuff', 'Heart Halo Cuff', 'bracelet', SET,
           'Cuff with a large haloed pink heart at the centre and open hearts with white stones running out to each end.')
def build_s03_cuff(size=None):
    def lay(L):
        halo_heart(L, 'L', 0, 0.3)
        for sgn in (-1, 1):
            for i, (s, x) in enumerate([('OM', 9.6), ('OM', 16.6), ('OS', 23.0)]):
                open_heart(L, s, sgn * x, 0, -sgn * 90)
            for x in (6.0, 13.1, 20.0):
                bead_stone(L, sgn * x, 0, 'blush' if x == 13.1 else 'white')
    return cuff('s03-cuff', lay, w=4.0, t=1.7)


@set_piece('s03-bangle', 'Heart Halo Bangle', 'bracelet', SET,
           'Slim closed bangle with four small haloed hearts and four open hearts spaced round it.')
def build_s03_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            if i % 2:
                open_heart(L, 'OM', x, 0, 0)
            else:
                halo_heart(L, 'S', x, 0, 0, 'pink' if i % 4 else 'blush')
    return bangle('s03-bangle', lay, w=2.6, t=1.6)


@set_piece('s03-chain-bracelet', 'Heart Halo Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one small haloed heart station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s03_chain_bracelet(size=None):
    return station('s03-chain-bracelet', 'bracelet', lambda L: halo_heart(L, 'S'))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s03-pendant', 'Heart Halo Pendant', 'necklace', SET,
           'An 8 mm pink heart in a scalloped halo of white stones, on an 18 in chain.', bom=BOM['necklace18'])
def build_s03_pendant(size=None):
    return pendant('s03-pendant', lambda L: halo_heart(L, 'XL'))


@set_piece('s03-station-necklace', 'Heart Halo Station Necklace', 'necklace', SET,
           'A haloed pink heart between two open hearts, on a 16 in chain (stations at each end).', bom=BOM['necklace16'])
def build_s03_station_necklace(size=None):
    def lay(L):
        halo_heart(L, 'M')
        open_heart(L, 'OS', -6.6, 0.2, -90)
        open_heart(L, 'OS', 6.6, 0.2, 90)
    return station('s03-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s03-studs', 'Heart Halo Studs', 'earrings', SET, 'Small haloed pink heart studs (pair).',
           bom=BOM['stud'], qty=2)
def build_s03_studs(size=None):
    return earring('s03-studs', lambda L: halo_heart(L, 'S'), 'stud')


@set_piece('s03-drops', 'Heart Halo Drops', 'earrings', SET,
           'A small open heart above a haloed pink heart (pair), on ear wires.', bom=BOM['drop'], qty=2)
def build_s03_drops(size=None):
    def lay(L):
        halo_heart(L, 'M', 0, 0)
        open_heart(L, 'OS', 0, 6.6, 0)
    return earring('s03-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s03-anklet', 'Linked Hearts Anklet', 'anklet', SET,
           'Anklet chain with a station of two linked open hearts and a pink stone where they meet (9 in chain).',
           bom=BOM['anklet'])
def build_s03_anklet(size=None):
    def lay(L):
        open_heart(L, 'OM', -2.4, 0, 12)
        open_heart(L, 'OM', 2.4, 0, -12)
        bead_stone(L, 0, 1.9, 'pink')
    return station('s03-anklet', 'anklet', lay)


@set_piece('s03-tiara', 'Heart Halo Tiara', 'tiara', SET,
           'Haloed pink hearts rising to an 8 mm centre heart, with open hearts out to the sides, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s03_tiara(size=None):
    def lay(L):
        spec = [(0, 'XL', 13.5), (12, 'L', 10.5), (23, 'M', 8.0), (33, 'S', 6.2),
                (42, 'OM', 5.4), (50, 'OS', 4.6), (57, 'OS', 3.8)]
        tops = []
        for ax, s, h in spec:
            for x in ((0,) if ax == 0 else (-ax, ax)):
                if s.startswith('O'):
                    open_heart(L, s, x, h, 0)
                    hh = OPEN[s] / 2
                else:
                    halo_heart(L, s, x, h, 0, 'pink' if s in ('XL', 'L') else 'blush')
                    hh = HALO[s][0] / 2 + 1.0
                # stem from the rail into the bottom of the motif
                L.put(capsule_chain([[x, 1.0, 0.5], [x, h - hh + 0.6, 0.5]], 0.55, 10))
                tops.append((x, h))
        # scalloped garland: arcs swinging between neighbouring stems, low on the frame
        xs = sorted(x for x, _ in tops)
        for a, b in zip(xs[:-1], xs[1:]):
            mid = (a + b) / 2
            L.put(capsule_chain([[a, 3.2, 0.5], [mid - (b - a) * 0.25, 1.9, 0.5], [mid, 1.6, 0.5],
                                 [mid + (b - a) * 0.25, 1.9, 0.5], [b, 3.2, 0.5]], 0.5, 10))
    return tiara('s03-tiara', lay)
