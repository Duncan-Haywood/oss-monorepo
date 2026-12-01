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
    XL=dict(W=16.0, n=5, band=3.4, hc=10.4, he=7.4, conc=1.7,
            tips=[('round', 1.8, 'white'), ('pear', (5, 3), 'white'), ('pear', (6, 4), 'pink')],
            valley=None, heart=2.6, bead=0.42),
    L=dict(W=12.0, n=3, band=3.2, hc=9.2, he=6.8, conc=1.7,
           tips=[('round', 2.0, 'white'), ('pear', (5, 3), 'pink')],
           valley=('round', 1.5, 'white'), heart=2.4, bead=0.42),
    M=dict(W=8.6, n=3, band=2.7, hc=8.0, he=5.8, conc=1.7,
           tips=[('fin', 0.6, None), ('pear', (5, 3), 'pink')],
           valley=None, heart=1.9, bead=0.4),
    S=dict(W=6.0, n=3, band=2.6, hc=5.6, he=4.6, conc=1.6,
           tips=[('fin', 0.55, None), ('fin', 0.6, None)],
           valley=None, heart=0, bead=0.38, rail_stone=('round', 1.5, 'pink')),
    # one-off crowns for the band ring and the cuff (same language, more points)
    _band=dict(W=19.0, n=7, band=2.6, hc=8.4, he=4.6, conc=1.6,
               tips=[('fin', 0.55, None), ('round', 1.5, 'pink'), ('round', 2.0, 'white'), ('pear', (5, 3), 'pink')],
               valley=None, heart=0, bead=0.38),
    _cuff=dict(W=58.0, n=11, band=3.6, hc=10.0, he=6.0, conc=1.7,
               tips=[('fin', 0.6, None), ('fin', 0.6, None), ('round', 1.8, 'white'), ('round', 2.0, 'pink'),
                     ('pear', (5, 3), 'white'), ('pear', (6, 4), 'pink')],
               valley=('round', 1.5, 'white'), heart=2.4, bead=0.42),
)


def _pear_outline(l, w, x, y, rot):
    return sa.translate(sa.rotate(fancy_outline('pear', l, w), rot, origin=(0, 0)), x, y)


def pear_bezel(l, w, x, y, rot, color, plate_t=PT):
    """pear bezel seat plus a straight collar 0.65 mm thick from the plate up to the lip (as in b04: the
    library fancy bezel thins at the long ends of small pears)."""
    m = min(l, w)
    top = plate_t + 0.43 * m + 0.1 * m + 0.35
    collar = plate(_pear_outline(l, w, x, y, rot).buffer(0.65, 32), top - plate_t + 0.3, plate_t - 0.3, refine=None)
    return collar, dict(kind='bezel', shape='pear', d=(l, w), pos=(x, y, plate_t + 0.43 * m), rot=rot, color=color)


def backing(L, plate_t=PT):
    """Flat pieces: the library heads reach below the plate (prong heads ~1 mm, bead posts ~1 mm) as thin
    tubes round the culet hole. Close each one with a solid backing pad down to the head's base, so the
    back of a pendant, earring or station shows neat round/pear bosses instead of thin-walled tubes."""
    out = []
    for q in L.seats:
        x, y, z = q['pos']
        if 'shape' in q:
            l, w = q['d']
            m = min(l, w)
            if q['kind'] == 'bezel':
                continue
            bot = z - (0.43 * m + 0.6) - 1.8
            g = sa.translate(sa.rotate(sa.scale(fancy_outline(q['shape'], l, w), 0.6, 0.6, origin=(0, 0)),
                                       q.get('rot', 0), origin=(0, 0)), x, y).buffer(0.6, 24)
        else:
            d = q['d']
            if d < 2.3:
                bot, r = z - (0.43 * d + 1.6), d / 2 + 0.45
            elif q['kind'].startswith('prong'):
                bot, r = z - (0.43 * d + 0.6) - 1.8, 0.32 * d + 0.9
            else:
                continue
            g = sg.Point(x, y).buffer(r, 32)
        if bot < -0.02:
            out.append(plate(g, plate_t - 0.1 - bot + 0.05, bot - 0.05, refine=None))
    for m_ in out:
        L.put(m_)
    return L


def flat(layout):
    """wrap a layout for a flat piece: lay it out, then add the backing pads."""
    def f(L):
        layout(L)
        backing(L)
    return f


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
    """one crown front in the flat frame: band from y=0 to `band` (beaded along the bottom, a heart pierced
    under every point), points rising to the tips. Returns metal, seats, top y."""
    c = CROWN[size]
    W, n, band = c['W'], c['n'], c['band']
    tips = tips or c['tips']
    col_of = lambda col: (colors or {}).get(col, col)
    hw = W / (2 * n)
    xs = [(-W / 2 + hw + i * 2 * hw) for i in range(n)]
    mid = (n - 1) / 2
    br = c['bead']
    bead_top = 2 * br + 0.45
    bandp = sg.box(-W / 2, 0, W / 2, band).buffer(0.4, join_style=1).buffer(-0.4, join_style=1)
    geom = [bandp]
    holes, seats, extra = [], [], []
    for i, xc in enumerate(xs):
        k = abs(i - mid) / max(mid, 1)
        yt = c['he'] + (c['hc'] - c['he']) * (1 - k) ** 1.3
        spk = _spike(xc, hw + 0.05, band - 0.2, yt, c['conc'])
        geom.append(spk)
        kind, d, col = tips[min(len(tips) - 1, int(round(mid - abs(i - mid))))]
        col = col_of(col)
        if kind == 'pear':
            l, w = d
            cy = yt + l / 2 - w * 0.55
            pad = _pear_outline(l, w, xc, cy, 90).buffer(0.2)
            seats.append(dict(kind='prong', shape='pear', d=(l, w), pos=(xc, cy, plate_t + 0.43 * w + 0.45), rot=90,
                              color=col))
        elif kind == 'pearb':  # pear in a bezel with a straight 0.65 mm collar (sturdier at small sizes)
            l, w = d
            cy = yt + l / 2 - w * 0.55
            pad = _pear_outline(l, w, xc, cy, 90).buffer(-w * 0.18).buffer(0.25)
            m_, s_ = pear_bezel(l, w, xc, cy, 90, col, plate_t)
            extra.append(m_)
            seats.append(s_)
        elif kind == 'round':
            pad = sg.Point(xc, yt).buffer(d / 2 + 0.45, 32)
            z = plate_t + 0.25 if d < 2.3 else plate_t + 0.43 * d + 0.45
            seats.append(dict(kind='bezel' if d < 2.3 else 'prong4', d=d, pos=(xc, yt, z), color=col))
        else:  # polished bead finial
            pad = sg.Point(xc, yt).buffer(d + 0.1, 24)
            extra.append(M.sphere(d, 18).translate([xc, yt, plate_t - 0.05]))
        geom.append(pad)
        if c['heart']:
            region = bandp.union(spk).difference(pad.buffer(0.3)).intersection(
                sg.box(-W, bead_top - 0.85, W, yt))
            h = fit_heart(region, xc, bead_top - 0.85, yt, min(c['heart'], 2 * hw - 0.9) / 0.7)
            if h is not None:
                holes.append(h)
    if c.get('valley'):
        _, d, col = c['valley']
        for i in range(n - 1):
            xv = (xs[i] + xs[i + 1]) / 2
            yv = band - 0.25
            geom.append(sg.Point(xv, yv).buffer(d / 2 + 0.5, 32))
            seats.append(dict(kind='bezel', d=d, pos=(xv, yv, plate_t + 0.25), color=col_of(col)))
    shape = so.unary_union(geom)
    if holes:
        shape = shape.difference(so.unary_union(holes))
    shape = shape.buffer(0.35).buffer(-0.35).buffer(-0.38).buffer(0.38)
    _DBG[size] = (shape, seats)
    metal = plate(shape, plate_t, refine=None)
    # beaded rail along the bottom of the band (a stone in the middle at the S scale)
    pitch = 2 * br + 0.2
    rs = c.get('rail_stone')
    yb = br + 0.4 if not rs else band / 2
    nb = int((W - 0.9) / pitch)
    for j in range(nb):
        bx = -(nb - 1) * pitch / 2 + j * pitch
        if rs and abs(bx) < rs[1] / 2 + br + 0.15:
            continue
        extra.append(M.sphere(br, 14).translate([bx, yb, plate_t - 0.1]))
    if rs:
        seats.append(dict(kind='bezel', d=rs[1], pos=(0.0, yb, plate_t + 0.25), color=col_of(rs[2])))
    metal = union([metal] + extra)
    return metal, seats, shape.bounds[3]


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
        seats = [dict(kind='prong', shape='heart', d=(6, 6), pos=(hx, hy, PT + 0.43 * 6 + 0.1), rot=-90, color='pink')]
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
        backing(L)
    return ring('s09-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.4, t_top=1.5)


@set_piece('s09-ring-stacker', 'Tiny Crown Stacker', 'ring', SET,
           'Dainty band with the smallest crown: three points with polished bead tips and a pink stone in the rail.')
def build_s09_ring_stacker(size=6.0):
    return ring('s09-ring-stacker', lambda L: put_centred(L, 'S'), size, 'slim',
                w_bot=1.7, w_top=2.0, t_bot=1.45, t_top=1.55)


@set_piece('s09-ring-bypass', 'Two Crowns Bypass Ring', 'ring', SET,
           'Open bypass wire with a crown at each end, one with a pink pear point, one with a white round.')
def build_s09_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); put_centred(L, 'M', rot=0); return union(L.parts), L.seats
    def end_b():
        L = Layout(); put_centred(L, 'M', tips=[('fin', 0.6, None), ('round', 2.0, 'white')])
        return union(L.parts), L.seats
    return bypass('s09-ring-bypass', size, end_a, end_b, leaves=False, y_sep=3.0, overlap_deg=36)


@set_piece('s09-ring-tiara-band', 'Little Tiara Band', 'ring', SET,
           'A miniature of the tiara as a ring: a crown band of seven graduated points, pink pear in the '
           'centre, white rounds stepping down, pierced hearts.')
def build_s09_ring_tiara_band(size=6.0):
    def lay(L):
        m, s, H = crown_parts('_band')
        L.put(m.translate([0, -3.0, 0]), [dict(q, pos=(q['pos'][0], q['pos'][1] - 3.0, q['pos'][2])) for q in s])
    return ring('s09-ring-tiara-band', lay, size, 'slim', w_top=2.4)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s09-cuff-crowns', 'Princess Crown Cuff', 'bracelet', SET,
           'Cuff with a procession of crowns across the top: a large crown in the middle, medium and small '
           'crowns stepping down each side.')
def build_s09_cuff_crowns(size=None):
    def lay(L):
        m, s, H = crown_parts('_cuff')
        dy = -2.6
        L.put(m.translate([0, dy, 0]), [dict(q, pos=(q['pos'][0], q['pos'][1] + dy, q['pos'][2])) for q in s])
    return cuff('s09-cuff-crowns', lay, w=5.0, t=1.7)


@set_piece('s09-bangle-crowns', 'Crown Bangle', 'bracelet', SET,
           'Slim closed bangle with twelve tiny crowns standing on its edge, each with a pink stone in its rail.')
def build_s09_bangle_crowns(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        H = centred('S')[2]
        for i in range(12):
            x = (i * 2 * math.pi * R / 12 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            # crown base flush with the band's lower edge, so the points rise past the top edge
            put_centred(L, 'S', x=x, y=H / 2 - 1.5 + 0.15)
    return bangle('s09-bangle-crowns', lay, w=3.0, t=1.6)


@set_piece('s09-chain-bracelet', 'Crown Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a single crown station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s09_chain_bracelet(size=None):
    return station('s09-chain-bracelet', 'bracelet', flat(lambda L: put_centred(L, 'M')))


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
    return pendant('s09-pendant', flat(lay))


@set_piece('s09-station-necklace', 'Crown Station Necklace', 'necklace', SET,
           'A medium crown with a small crown either side on one bar, on a 16 in chain.', bom=BOM['necklace16'])
def build_s09_station_necklace(size=None):
    def lay(L):
        put_centred(L, 'S', x=-7.4, y=-0.6)
        put_centred(L, 'M')
        put_centred(L, 'S', x=7.4, y=-0.6)
        L.put(capsule_chain([[-9.8, -2.2, 0.5], [9.8, -2.2, 0.5]], 0.5, 10))
    return station('s09-station-necklace', 'necklace', flat(lay))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s09-studs', 'Princess Crown Studs', 'earrings', SET,
           'Small crown studs (pair): three points with polished tips and a pink stone in the beaded rail.',
           bom=BOM['stud'], qty=2)
def build_s09_studs(size=None):
    return earring('s09-studs', flat(lambda L: put_centred(L, 'S')), 'stud')


@set_piece('s09-drops', 'Crown and Pear Drops', 'earrings', SET,
           'Crown drops (pair) on ear wires: a medium crown tipped with a white round, a pink 6x4 pear hanging point down below it.',
           bom=BOM['drop'], qty=2)
def build_s09_drops(size=None):
    def lay(L):
        H = put_centred(L, 'M', tips=[('fin', 0.6, None), ('round', 1.8, 'white')])
        # pear below the rail, point down
        py = -H / 2 - 3.6
        L.put(plate(_pear_outline(6, 4, 0, py, -90).buffer(-0.6).buffer(0.3).union(sg.box(-0.6, py, 0.6, -H / 2 + 0.6)),
                    PT, refine=None),
              [dict(kind='prong', shape='pear', d=(6, 4), pos=(0, py, PT + 0.43 * 4 + 0.45), rot=-90, color='pink')])
    return earring('s09-drops', flat(lay), 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s09-anklet', 'Crown Anklet', 'anklet', SET,
           'Anklet chain with one small crown station (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s09_anklet(size=None):
    return station('s09-anklet', 'anklet', flat(lambda L: put_centred(L, 'S')))


def _tiara_parts(plate_t=1.2):
    """13 crown points over a 4.4 mm band. Swagged wires tie the points together at mid height (strength,
    and the classic crown arches); hearts are pierced through the band and the points."""
    n, pitch, band = 13, 9.6, 4.4
    W = n * pitch
    bandp = sg.box(-W / 2, 0, W / 2, band).buffer(0.8, join_style=1).buffer(-0.8, join_style=1)
    geom, holes, seats, extra, pads, spikes = [bandp], [], [], [], [], []
    mid = (n - 1) / 2
    pears = {0: ((8, 5), 'pink'), 1: ((7, 5), 'white'), 2: ((6, 4), 'pink'), 3: ((6, 4), 'white'),
             4: ((5, 3), 'pink'), 5: ((5, 3), 'white')}
    tips = []
    for i in range(n):
        xc = -W / 2 + pitch / 2 + i * pitch
        k = abs(i - mid)
        yt = 8.0 + 17.0 * (1 - k / mid) ** 1.5
        spk = _spike(xc, pitch / 2 + 0.05, band - 0.3, yt, 1.05)
        spikes.append((xc, yt, spk))
        geom.append(spk)
        if int(k) in pears:
            (l, w), col = pears[int(k)]
            cy = yt + l / 2 - w * 0.55
            pad = _pear_outline(l, w, xc, cy, 90).buffer(-w * 0.18).buffer(0.3)
            seats.append(dict(kind='prong', shape='pear', d=(l, w), pos=(xc, cy, plate_t + 0.43 * w + 0.45), rot=90,
                              color=col))
            # polished finial bead just past the pear tip
            fy = cy + l / 2 + 0.95
            extra.append(M.sphere(0.7, 18).translate([xc, fy, plate_t + 0.43 * w - 0.2]))
            pad = pad.union(sg.box(xc - 0.45, cy + l / 2 - 1.2, xc + 0.45, fy))
        else:
            pad = sg.Point(xc, yt).buffer(1.75, 32)
            seats.append(dict(kind='prong4', d=2.5, pos=(xc, yt, plate_t + 0.43 * 2.5 + 0.45), color='white'))
        pads.append(pad)
        geom.append(pad)
        tips.append((xc, yt))
    # swags: a sagging 0.95 mm wire from point to point at about half height, beaded at its low point
    swags = []
    for i in range(n - 1):
        (x0, y0), (x1, y1) = tips[i], tips[i + 1]
        if min(y0, y1) < 13:
            continue
        ya, yb = band + 0.6 * (y0 - band), band + 0.6 * (y1 - band)
        t = np.linspace(0, 1, 30)
        xs_ = x0 + (x1 - x0) * t
        ys_ = ya + (yb - ya) * t - 1.6 * np.sin(np.pi * t)
        swags.append(sg.LineString(list(zip(xs_, ys_))).buffer(0.5, 12))
    swag = so.unary_union(swags)
    geom.append(swag)
    # valley stones: pink rounds in the V between points, on the band
    for i in range(n - 1):
        xv = -W / 2 + (i + 1) * pitch
        pads.append(sg.Point(xv, band - 0.1).buffer(1.5, 32))
        geom.append(pads[-1])
        seats.append(dict(kind='bezel', d=2.0, pos=(xv, band - 0.1, plate_t + 0.25), color='pink'))
    solid = so.unary_union(geom)
    keep = so.unary_union(pads).buffer(0.35).union(swag.buffer(0.1))
    bead_top = 2.15
    for xc, yt, spk in spikes:
        region = solid.difference(keep).intersection(sg.box(xc - 4.8, bead_top - 0.9, xc + 4.8, yt))
        h = fit_heart(region, xc, bead_top - 0.9, yt, 6.0 / 0.7, rim=1.0)
        if h is None:
            continue
        holes.append(h)
        hb = h.bounds
        if yt - hb[3] > 6:  # a second, smaller heart higher in the tall points
            h2 = fit_heart(region.difference(h.buffer(1.0)), xc, hb[3] + 0.2, yt, 3.2 / 0.7, rim=1.0)
            if h2 is not None:
                holes.append(h2)
    shape = solid.difference(so.unary_union(holes))
    shape = shape.buffer(0.4).buffer(-0.4).buffer(-0.42).buffer(0.42)
    _DBG['tiara'] = (shape, seats)
    br, bp = 0.55, 1.35
    nb = int((W - 2) / bp)
    for j in range(nb):
        extra.append(M.sphere(br, 14).translate([-(nb - 1) * bp / 2 + j * bp, 1.15, plate_t - 0.12]))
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
