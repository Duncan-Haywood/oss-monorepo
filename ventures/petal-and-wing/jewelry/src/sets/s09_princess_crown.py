"""Set s09, "Princess Crown": little crowns everywhere.

Motif: a crown front cut from one plate. A beaded rail along the bottom, points rising from it with
concave sides, every point tipped with a pear stone (point up) or, at the smallest scale, a polished
bead finial; a heart pierced through each point; tiny round stones in the valleys. White and pink stones.
Scale ladder (same crown, fewer and smaller points):
  XL  5 points, 17 mm wide: pink 6x4 centre pear, white 5x3 pears, pink 1.5 mm valley rounds
  L   3 points, 12 mm wide: pink 5x3 centre pear, white 2 mm rounds on the side points
  M   3 points,  8.6 mm:    pink 5x3 centre pear, polished finials on the side points
  S   3 points,  6 mm:      pink 1.5 mm round in the rail, polished finials
The tiara is the hero: 13 points across 130 mm, graduated pears 8x5 to 5x3 alternating pink and white.
"""
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so
from pieces import *  # noqa: F401,F403

SET = 's09'
THEME = 'Princess Crown'
_DBG = {}
PT = 1.0  # plate thickness for the small crowns

# per scale: width, n points, centre height, edge height, rail height, tips, valley stones, hearts, bead r
CROWN = dict(
    XL=dict(W=17.0, n=5, hc=10.0, he=6.8, rh=2.3, conc=0.9,
            tips=[('round', 1.8, 'white'), ('pear', (5, 3), 'white'), ('pear', (6, 4), 'pink')],
            valley=('round', 1.5, 'pink'), hearts=True, bead=0.48),
    L=dict(W=12.0, n=3, hc=8.6, he=5.6, rh=2.0, conc=0.9,
           tips=[('round', 2.0, 'white'), ('pear', (5, 3), 'pink')],
           valley=None, hearts=True, bead=0.45),
    M=dict(W=8.6, n=3, hc=7.4, he=4.3, rh=1.8, conc=0.9,
           tips=[('fin', 0.62, None), ('pear', (5, 3), 'pink')],
           valley=None, hearts=True, bead=0.42),
    S=dict(W=6.0, n=3, hc=4.4, he=3.4, rh=2.0, conc=1.1,
           tips=[('fin', 0.55, None), ('fin', 0.6, None)],
           valley=None, hearts=False, bead=0.4, rail_stone=('round', 1.5, 'pink')),
)


def _pear_outline(l, w, x, y, rot):
    return sa.translate(sa.rotate(fancy_outline('pear', l, w), rot, origin=(0, 0)), x, y)


def _spike(xc, hw, y0, yt, conc, n=40):
    """crown point: concave sides from the rail top (y0) to a tip at (xc, yt)."""
    s = np.linspace(0, 1, n)
    half = hw * (1 - s) ** conc + 0.35 * s  # never narrower than 0.7 mm at the tip
    ys = y0 + (yt - y0) * s
    left = list(zip(xc - half, ys))
    right = list(zip(xc + half, ys))[::-1]
    return sg.Polygon([(xc - hw, y0 - 0.3)] + left + right + [(xc + hw, y0 - 0.3)]).buffer(0)


def fit_heart(region, xc, y0, yt, wmax, rim=0.9, smin=1.5):
    """largest upright heart window inside `region` with a rim of at least `rim` all round, or None."""
    inner = region.buffer(-rim)
    best = None
    for hs in np.arange(min(wmax * 0.7, (yt - y0) * 0.6), smin - 1e-6, -0.1):
        for f in np.linspace(0.15, 0.6, 10):
            h = sa.translate(heart(hs), xc, y0 + (yt - y0) * f)
            if h.within(inner):
                return h
    return best


def crown(L, size='M', x=0.0, y=0.0, rot=0.0, colors=None, plate_t=PT, tips=None, flip_rail=False):
    """Place one crown (base centre at x, y; points toward +y before rotation). Returns its height."""
    m, seats, H = crown_parts(size, colors, plate_t, tips)
    L.put(m, seats, x=x, y=y, rot=rot)
    return H


def crown_parts(size='M', colors=None, plate_t=PT, tips=None):
    c = CROWN[size]
    W, n, rh = c['W'], c['n'], c['rh']
    tips = tips or c['tips']
    hw = W / (2 * n)
    xs = [(-W / 2 + hw + i * 2 * hw) for i in range(n)]
    mid = (n - 1) / 2
    geom = [sg.box(-W / 2, 0, W / 2, rh).buffer(0.35, join_style=1).intersection(sg.box(-W, 0, W, rh + 1))]
    holes, seats, extra = [], [], []
    for i, xc in enumerate(xs):
        k = abs(i - mid) / max(mid, 1)
        yt = c['he'] + (c['hc'] - c['he']) * (1 - k) ** 1.3
        spk = _spike(xc, hw + 0.05, rh, yt, c['conc'])
        geom.append(spk)
        tip = tips[min(len(tips) - 1, int(round(mid - abs(i - mid))))]
        kind, d, col = tip
        if colors and col:
            col = colors.get(col, col)
        if kind == 'pear':
            l, w = d
            cy = yt + l / 2 - w * 0.55
            geom.append(_pear_outline(l, w, xc, cy, 90).buffer(-w * 0.18).buffer(0.25))
            m_ = min(l, w)
            seats.append(dict(kind='prong', shape='pear', d=(l, w), pos=(xc, cy, plate_t + 0.43 * m_ + 0.45), rot=90,
                              color=col))
        elif kind == 'round':
            cy = yt
            geom.append(sg.Point(xc, cy).buffer(d / 2 + 0.45, 32))
            z = plate_t + 0.25 if d < 2.3 else plate_t + 0.43 * d + 0.45
            seats.append(dict(kind='bezel' if d < 2.3 else 'prong4', d=d, pos=(xc, cy, z), color=col))
        else:  # polished bead finial
            geom.append(sg.Point(xc, yt).buffer(d + 0.1, 24))
            extra.append(M.sphere(d, 18).translate([xc, yt, plate_t - 0.05]))
        if c['hearts']:
            h = fit_heart(geom[0].union(spk).difference(geom[-1].buffer(0.2)), xc, rh, yt, 2 * hw)
            if h is not None:
                holes.append(h)
    # valley stones between points, sitting on the rail top
    if c.get('valley'):
        _, d, col = c['valley']
        if colors:
            col = colors.get(col, col)
        for i in range(n - 1):
            xv = (xs[i] + xs[i + 1]) / 2
            yv = rh + 0.25
            geom.append(sg.Point(xv, yv).buffer(d / 2 + 0.5, 32))
            seats.append(dict(kind='bezel', d=d, pos=(xv, yv, plate_t + 0.25), color=col))
    shape = so.unary_union(geom)
    if holes:
        shape = shape.difference(so.unary_union(holes))
    shape = shape.buffer(0.35).buffer(-0.35).buffer(-0.38).buffer(0.38)
    _DBG[size] = (shape, seats)
    metal = plate(shape, plate_t, refine=None)
    # beaded rail: polished beads along the rail (a stone in the middle at the S scale)
    br = c['bead']
    pitch = 2 * br + 0.22
    rs = c.get('rail_stone')
    nb = int((W - 1.0) / pitch)
    for j in range(nb):
        bx = -(nb - 1) * pitch / 2 + j * pitch
        if rs and abs(bx) < rs[1] / 2 + br + 0.1:
            continue
        extra.append(M.sphere(br, 14).translate([bx, rh / 2, plate_t - 0.1]))
    if rs:
        col = colors.get(rs[2], rs[2]) if colors else rs[2]
        seats.append(dict(kind='bezel', d=rs[1], pos=(0.0, rh / 2, plate_t + 0.25), color=col))
    metal = union([metal] + extra)
    H = max(sb[3] for sb in [shape.bounds])
    return metal, seats, H


def centred(size, colors=None, tips=None, plate_t=PT):
    """crown parts shifted so the crown's middle sits at y=0 (for rings, studs, stations)."""
    m, s, H = crown_parts(size, colors, plate_t, tips)
    dy = -H / 2
    return m.translate([0, dy, 0]), [dict(q, pos=(q['pos'][0], q['pos'][1] + dy, q['pos'][2])) for q in s], H


def put_centred(L, size, x=0.0, y=0.0, rot=0.0, colors=None, tips=None):
    m, s, H = centred(size, colors, tips)
    L.put(m, s, x=x, y=y, rot=rot)
    return H


# ------------------------------------------------------------------ rings (6)

@set_piece('s09-ring-statement', 'Princess Crown Statement Ring', 'ring', SET,
           'A five-point crown on a tapered band: pink 6x4 pear on the centre point, white pears and rounds '
           'on the others, pink valley stones, pierced hearts and a beaded rail.')
def build_s09_ring_statement(size=6.0):
    return ring('s09-ring-statement', lambda L: put_centred(L, 'XL'), size, 'taper', w_top=3.2, t_top=1.8)


@set_piece('s09-ring-heart-crown', 'Crowned Heart Cocktail Ring', 'ring', SET,
           'A 6 mm pink heart stone wearing a little three-point crown, white pears either side, split shank.')
def build_s09_ring_heart_crown(size=6.0):
    def lay(L):
        # heart stone, point toward the hand (-y)
        hx, hy = 0.0, -2.2
        pad = [sg.Point(hx, hy).buffer(2.4, 32)]
        seats = [dict(kind='prong', shape='heart', d=(6, 6), pos=(hx, hy, PT + 0.43 * 6 + 0.45), rot=-90, color='pink')]
        for sgn in (-1, 1):
            px, py = sgn * 5.4, -2.4
            pad.append(_pear_outline(5, 3, px, py, 90 - sgn * 90).buffer(-0.5).buffer(0.3))
            seats.append(dict(kind='prong', shape='pear', d=(5, 3), pos=(px, py, PT + 0.43 * 3 + 0.45),
                              rot=90 - sgn * 90 + 180, color='white'))
        pad.append(sg.box(-5.4, -3.0, 5.4, -1.8))
        L.put(plate(so.unary_union(pad), PT, refine=None), seats)
        m, s, H = crown_parts('M', tips=[('fin', 0.6, None), ('round', 1.8, 'white')])
        L.put(m, s, x=0, y=0.7)
    return ring('s09-ring-heart-crown', lay, size, 'split', gap_top=4.4)


@set_piece('s09-ring-half-eternity', 'Crown Rail Half-Eternity', 'ring', SET,
           'A half band that is one long crown rail: little points tipped with alternating white and pink '
           '1.5 mm stones over a beaded edge.')
def build_s09_ring_half_eternity(size=6.0):
    def lay(L):
        n, pitch, rh = 9, 2.45, 1.6
        W = n * pitch
        geom = [sg.box(-W / 2, -rh, W / 2, 0)]
        seats, extra = [], []
        for i in range(n):
            xc = -W / 2 + pitch / 2 + i * pitch
            yt = 1.5 if i % 2 else 1.9
            geom.append(_spike(xc, pitch / 2 + 0.05, 0, yt, 1.0))
            geom.append(sg.Point(xc, yt).buffer(1.2, 32))
            seats.append(dict(kind='bezel', d=1.5, pos=(xc, yt, PT + 0.25), color='pink' if i % 2 else 'white'))
        for j in range(n * 2):
            extra.append(M.sphere(0.4, 14).translate([-W / 2 + 0.6 + j * (W - 1.2) / (2 * n - 1), -rh / 2 - 0.05, PT - 0.1]))
        shape = so.unary_union(geom).buffer(0.3).buffer(-0.3)
        m = union([plate(shape, PT, refine=None)] + extra)
        L.put(m.translate([0, -0.2, 0]), [dict(q, pos=(q['pos'][0], q['pos'][1] - 0.2, q['pos'][2])) for q in seats])
    return ring('s09-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.4, t_top=1.5)


@set_piece('s09-ring-stacker', 'Tiny Crown Stacker', 'ring', SET,
           'Dainty band with the smallest crown: three points with polished bead tips and a pink stone in the rail.')
def build_s09_ring_stacker(size=6.0):
    return ring('s09-ring-stacker', lambda L: put_centred(L, 'S'), size, 'slim',
                w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s09-ring-bypass', 'Two Crowns Bypass Ring', 'ring', SET,
           'Open bypass wire with a crown at each end, one with a pink pear point, one with a white round.')
def build_s09_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); put_centred(L, 'M', rot=0); return union(L.parts), L.seats
    def end_b():
        L = Layout(); put_centred(L, 'M', rot=180, tips=[('fin', 0.6, None), ('round', 2.0, 'white')])
        return union(L.parts), L.seats
    return bypass('s09-ring-bypass', size, end_a, end_b, leaves=False, y_sep=5.0, overlap_deg=36)


@set_piece('s09-ring-tiara-band', 'Little Tiara Band', 'ring', SET,
           'A miniature of the tiara as a ring: a crown band of seven graduated points, pink pear in the '
           'centre, white rounds stepping down, pierced hearts.')
def build_s09_ring_tiara_band(size=6.0):
    def lay(L):
        CROWN['_band'] = dict(W=19.0, n=7, hc=8.2, he=3.4, rh=1.9, conc=1.25,
                              tips=[('fin', 0.6, None), ('round', 1.5, 'pink'), ('round', 2.0, 'white'),
                                    ('pear', (5, 3), 'pink')],
                              valley=None, hearts=True, bead=0.42)
        m, s, H = crown_parts('_band')
        L.put(m.translate([0, -3.2, 0]), [dict(q, pos=(q['pos'][0], q['pos'][1] - 3.2, q['pos'][2])) for q in s])
    return ring('s09-ring-tiara-band', lay, size, 'slim', w_top=2.4)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s09-cuff-crowns', 'Princess Crown Cuff', 'bracelet', SET,
           'Cuff with a procession of crowns across the top: a large crown in the middle, medium and small '
           'crowns stepping down each side.')
def build_s09_cuff_crowns(size=None):
    def lay(L):
        for s_, x in [('S', -26.0), ('M', -18.4), ('L', -8.6), ('L', 8.6), ('M', 18.4), ('S', 26.0)]:
            put_centred(L, s_, x=x, y=0.0)
        put_centred(L, 'M', x=0.0, y=0.0, tips=[('round', 1.8, 'white'), ('pear', (5, 3), 'pink')])
    return cuff('s09-cuff-crowns', lay, w=4.2, t=1.7)


@set_piece('s09-bangle-crowns', 'Crown Bangle', 'bracelet', SET,
           'Slim closed bangle with eight tiny crowns spaced round it, each with a pink stone in its rail.')
def build_s09_bangle_crowns(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            put_centred(L, 'S', x=x)
    return bangle('s09-bangle-crowns', lay, w=2.6, t=1.6)


@set_piece('s09-chain-bracelet', 'Crown Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a single crown station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s09_chain_bracelet(size=None):
    return station('s09-chain-bracelet', 'bracelet', lambda L: put_centred(L, 'M'))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s09-pendant', 'Princess Crown Pendant', 'necklace', SET,
           'The five-point crown as a pendant with a pierced heart below it, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s09_pendant(size=None):
    def lay(L):
        m, s, H = crown_parts('XL')
        L.put(m, s, x=0, y=0)
        h = sa.translate(heart(9.0), 0, -3.4)
        ring_ = h.difference(h.buffer(-1.0))
        L.put(plate(ring_.union(sg.box(-1.2, -1.2, 1.2, 0.5)), PT, refine=None))
        L.seat('bezel', 2.0, 0, -4.2, PT + 0.25, 'pink')
        L.put(plate(sg.Point(0, -4.2).buffer(1.45, 32).union(sg.box(-0.5, -4.2, 0.5, 0.3)), PT, refine=None))
    return pendant('s09-pendant', lay)


@set_piece('s09-station-necklace', 'Crown Station Necklace', 'necklace', SET,
           'A medium crown with a small crown either side on one bar, on a 16 in chain.', bom=BOM['necklace16'])
def build_s09_station_necklace(size=None):
    def lay(L):
        put_centred(L, 'S', x=-7.4, y=-0.6)
        put_centred(L, 'M')
        put_centred(L, 'S', x=7.4, y=-0.6)
        L.put(capsule_chain([[-9.8, -2.2, 0.5], [9.8, -2.2, 0.5]], 0.5, 10))
    return station('s09-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s09-studs', 'Princess Crown Studs', 'earrings', SET,
           'Small crown studs (pair): three points with polished tips and a pink stone in the beaded rail.',
           bom=BOM['stud'], qty=2)
def build_s09_studs(size=None):
    return earring('s09-studs', lambda L: put_centred(L, 'S'), 'stud')


@set_piece('s09-drops', 'Crown and Pear Drops', 'earrings', SET,
           'Crown drops (pair) on ear wires: a medium crown with a pink 6x4 pear hanging point down below it.',
           bom=BOM['drop'], qty=2)
def build_s09_drops(size=None):
    def lay(L):
        put_centred(L, 'M')
        # pear below the rail, point down
        py = -3.8 - 3.0
        L.put(plate(_pear_outline(6, 4, 0, py, -90).buffer(-0.6).buffer(0.3).union(sg.box(-0.6, py, 0.6, -3.4)),
                    PT, refine=None),
              [dict(kind='prong', shape='pear', d=(6, 4), pos=(0, py, PT + 0.43 * 4 + 0.45), rot=-90, color='pink')])
    return earring('s09-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s09-anklet', 'Crown Anklet', 'anklet', SET,
           'Anklet chain with one small crown station (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s09_anklet(size=None):
    return station('s09-anklet', 'anklet', lambda L: put_centred(L, 'S'))


def _tiara_parts(plate_t=1.2):
    n, pitch, rh = 13, 9.6, 3.0
    W = n * pitch
    geom = [sg.box(-W / 2, 0, W / 2, rh).buffer(0.6, join_style=1).intersection(sg.box(-W, 0, W, rh + 1))]
    holes, seats, extra = [], [], []
    mid = (n - 1) / 2
    pears = {0: ((8, 5), 'pink'), 1: ((7, 5), 'white'), 2: ((6, 4), 'pink'), 3: ((6, 4), 'white'),
             4: ((5, 3), 'pink'), 5: ((5, 3), 'white')}
    for i in range(n):
        xc = -W / 2 + pitch / 2 + i * pitch
        k = abs(i - mid)
        yt = 6.5 + 17.5 * (1 - k / mid) ** 1.6
        hw = pitch / 2 + 0.05
        geom.append(_spike(xc, hw, rh, yt, 1.15))
        if int(k) in pears:
            (l, w), col = pears[int(k)]
            cy = yt + l / 2 - w * 0.55
            geom.append(_pear_outline(l, w, xc, cy, 90).buffer(-w * 0.18).buffer(0.3))
            seats.append(dict(kind='prong', shape='pear', d=(l, w), pos=(xc, cy, plate_t + 0.43 * w + 0.45), rot=90,
                              color=col))
            # polished finial bead just past the pear tip
            fy = cy + l / 2 + 0.95
            extra.append(M.sphere(0.7, 18).translate([xc, fy, plate_t + 0.43 * w - 0.2]))
            geom.append(sg.box(xc - 0.45, cy + l / 2 - 1.2, xc + 0.45, fy))
        else:
            geom.append(sg.Point(xc, yt).buffer(1.6, 32))
            seats.append(dict(kind='prong4', d=2.5, pos=(xc, yt, plate_t + 0.43 * 2.5 + 0.45), color='white'))
        # pierced hearts: one big heart in each point, a second small heart above it in the tall ones
        hgt = yt - rh
        hs = min(pitch * 0.6, hgt * 0.45)
        holes.append(sa.translate(heart(hs), xc, rh + 0.9 + hs * 0.45))
        if hgt > 15:
            hs2 = hs * 0.42
            holes.append(sa.translate(heart(hs2), xc, rh + 0.9 + hs + 1.2 + hs2 * 0.45))
    # pink rounds in every valley, white beads along the rail
    for i in range(n - 1):
        xv = -W / 2 + (i + 1) * pitch
        geom.append(sg.Point(xv, rh + 0.6).buffer(1.5, 32))
        seats.append(dict(kind='bezel', d=2.0, pos=(xv, rh + 0.6, plate_t + 0.25), color='pink'))
    shape = so.unary_union(geom).difference(so.unary_union(holes))
    shape = shape.buffer(0.4).buffer(-0.4).buffer(-0.42).buffer(0.42)
    br, bp = 0.55, 1.35
    nb = int((W - 2) / bp)
    for j in range(nb):
        extra.append(M.sphere(br, 14).translate([-(nb - 1) * bp / 2 + j * bp, 1.2, plate_t - 0.12]))
    return union([plate(shape, plate_t, refine=None)] + extra), seats, W


@set_piece('s09-tiara', 'Princess Crown Tiara', 'tiara', SET,
           'The hero piece: thirteen crown points rising to the centre, tipped with graduated pears (8x5 to 5x3) '
           'in pink and white with polished finials, a pierced heart in every point, pink stones in the '
           'valleys and a beaded rail, for a stock tiara band.', bom=BOM['tiara'])
def build_s09_tiara(size=None):
    def lay(L):
        m, s, W = _tiara_parts()
        L.put(m, s)
    return tiara('s09-tiara', lay)
