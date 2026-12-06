"""Set s39, "Winter Wonderland": six-armed snowflakes, frosted ridges, icicle drops; white, aqua and sapphire.

Motif: a flat snowflake plate with six arms (true six-fold symmetry), a hexagonal hub holding the centre stone,
side branches at 60 degrees and a raised "frost" ridge down each arm on the larger sizes. No two flakes in a
piece are the same: each placement picks one of six branch patterns (VARIANTS), as real snowflakes differ.
Icicles are pear stones pointing down on a plate that tapers to a long point below the stone's tip.
Scale ladder (arm radius R, arm width, centre stone, tip stones):
  XL  R 7.5 mm, 4 mm centre (prong 6), 1.5 mm bead-set aqua/white stones on every arm tip, frost ridges
  L   R 6.0 mm, 3 mm centre (prong 6), 1.5 mm tip stones, frost ridges
  M   R 4.2 mm, 2 mm bead-set centre, plain tips
  S   R 3.0 mm, 1.5 mm bead-set centre, one branch pair
Palette: white, aqua and sapphire stones.
"""
from pieces import *  # noqa: F401,F403
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

SET = 's39'
THEME = 'Winter Wonderland'

# R, arm width, centre stone, tip stone (None = plain), frost ridge
SCALE = dict(XL=(7.5, 1.2, 4.0, 1.5, True), L=(6.0, 1.1, 3.0, 1.5, True),
             M=(4.4, 0.95, 2.0, None, False), S=(3.0, 0.85, 1.5, None, False))

# branch patterns: br = [(fraction of R along the arm, branch length as fraction of R)], tip ornament, extras
VARIANTS = [
    dict(br=[(0.42, 0.36), (0.70, 0.24)], tip='dot'),
    dict(br=[(0.56, 0.42)], tip='diamond'),
    dict(br=[(0.34, 0.22), (0.54, 0.28), (0.74, 0.18)], tip=None),
    dict(br=[(0.50, 0.30)], tip='fork'),
    dict(br=[(0.40, 0.28), (0.68, 0.30)], tip='diamond', hexring=0.30),
    dict(br=[(0.62, 0.34)], tip='dot', hexring=0.40),
]
T = 1.0  # plate thickness


def _hexagon(r, rot=90.0):
    return sg.Polygon([(r * math.cos(math.radians(rot + 60 * k)), r * math.sin(math.radians(rot + 60 * k)))
                       for k in range(6)])


def _seg(p, q, w):
    return sg.LineString([p, q]).buffer(w / 2, cap_style=1, resolution=8)


def flake(size='M', v=0, center='white', tips=('aqua', 'white'), skip_tip=None):
    """(metal, seats) of one snowflake at the origin, arms at 90 + 60k degrees (one arm straight up).
    skip_tip = arm index (3 = straight down) left without its tip stone, where an icicle hangs."""
    R, w, cd, td, ridge = SCALE[size]
    var = VARIANTS[v % len(VARIANTS)]
    if size == 'S':      # small: plain six-point star with round knobs (branches would fill in)
        brs, tip = [], 'knob'
    elif size == 'M':    # medium: one branch pair (position varies) so the arms stay open
        brs, tip = [(var['br'][0][0] + 0.12, 0.3)], var['tip'] or 'knob'
    else:
        brs, tip = var['br'], ('dot' if td else var['tip'])
    bw = max(0.85, w - 0.15)
    geo = [_hexagon(cd / 2 + 0.75)]
    tips_xy = []
    for k in range(6):
        a = math.radians(90 + 60 * k)
        u = (math.cos(a), math.sin(a))
        end = (R * u[0], R * u[1])
        tips_xy.append(end)
        geo.append(_seg((0, 0), end, w))
        for f, lf in brs:
            p = (f * R * u[0], f * R * u[1])
            for s in (-1, 1):
                b = a + s * math.radians(60)
                q = (p[0] + lf * R * math.cos(b), p[1] + lf * R * math.sin(b))
                geo.append(_seg(p, q, bw))
        if tip == 'knob':
            geo.append(sg.Point(end).buffer(w * 0.72, 20))
        elif tip == 'dot':
            geo.append(sg.Point(end).buffer(1.25 if td else 0.75, 24))
        elif tip == 'diamond':
            d = sa.rotate(sg.Polygon([(-0.9, 0), (0, 0.65), (0.9, 0), (0, -0.65)]), math.degrees(a), origin=(0, 0))
            geo.append(sa.translate(d, end[0] - 0.3 * u[0], end[1] - 0.3 * u[1]).buffer(0.2))
        elif tip == 'fork':
            p = (0.86 * R * u[0], 0.86 * R * u[1])
            for s in (-1, 1):
                b = a + s * math.radians(35)
                geo.append(_seg(p, (p[0] + 0.2 * R * math.cos(b), p[1] + 0.2 * R * math.sin(b)), bw))
    if var.get('hexring') and size in ('L', 'XL'):
        hr = var['hexring'] * R
        hx = _hexagon(hr + bw / 2, 90).exterior.buffer(bw / 2)
        geo.append(hx)
    shape = so.unary_union(geo).buffer(0.12).buffer(-0.12)
    metal = [plate(shape, T, refine=None)]
    seats = []
    # centre stone on a hexagonal hub pedestal
    if cd >= 2.3:
        metal.append(M.cylinder(0.9, cd * 0.4 + 0.5, cd * 0.35, 32).translate([0, 0, T - 0.1]))
        seats.append(dict(kind='prong6', d=cd, pos=(0, 0, T + fz(cd) + 0.35), color=center))
    else:
        seats.append(dict(kind='bezel', d=cd, pos=(0, 0, T + 0.43 * cd + 0.45), color=center))
    if ridge:
        r0 = cd / 2 + 1.2
        for k in range(6):
            a = math.radians(90 + 60 * k)
            r1 = R - (1.6 if td else 0.6)
            metal.append(capsule_chain([[r0 * math.cos(a), r0 * math.sin(a), T - 0.1],
                                        [r1 * math.cos(a), r1 * math.sin(a), T - 0.1]], 0.36, 10))
    if td:
        for k, (x, y) in enumerate(tips_xy):
            if k == skip_tip:
                continue
            seats.append(dict(kind='bezel', d=td, pos=(x, y, T + 0.43 * td + 0.45), color=tips[k % len(tips)]))
    return union(metal), seats


def snow(L, size='M', x=0.0, y=0.0, rot=0.0, v=0, center='white', tips=('aqua', 'white'), skip_tip=None):
    m, s = flake(size, v, center, tips, skip_tip)
    L.put(m, s, x=x, y=y, rot=rot)


def icicle(L, x, y, pear=(6, 4), tail=2.6, color='aqua', ang=-90.0):
    """An icicle hanging from (x, y) in direction ang: pear stone (point outward) on a plate that runs on
    to a long tapered point past the stone's tip."""
    pl, pw = pear
    a = math.radians(ang)
    u = (math.cos(a), math.sin(a))
    c = (x + (pl / 2 + 0.5) * u[0], y + (pl / 2 + 0.5) * u[1])
    out = sa.translate(sa.rotate(fancy_outline('pear', pl, pw), ang, origin=(0, 0)), *c).buffer(0.55)
    tipp = (c[0] + (pl / 2 + tail) * u[0], c[1] + (pl / 2 + tail) * u[1])
    n = (-u[1], u[0])
    base = (c[0] + pl * 0.15 * u[0], c[1] + pl * 0.15 * u[1])
    tri = sg.Polygon([(base[0] + n[0] * pw * 0.42, base[1] + n[1] * pw * 0.42), tipp,
                      (base[0] - n[0] * pw * 0.42, base[1] - n[1] * pw * 0.42)]).buffer(0.4)
    neck = _seg((x, y), c, 1.4)
    shape = so.unary_union([out, tri, neck]).buffer(0.2).buffer(-0.2)
    L.put(plate(shape, T, refine=None),
          [dict(kind='prong', shape='pear', d=(pl, pw), pos=(c[0], c[1], T + fz(pw)), rot=ang, color=color)])


# ------------------------------------------------------------------ rings (6)

@set_piece('s39-ring-statement', 'Winter Wonderland Statement Ring', 'ring', SET,
           'One big snowflake: a 4 mm white centre in six prongs, frosted ridges down six branched arms '
           'and an aqua or white stone sparkling on every arm tip.')
def build_s39_ring_statement(size=6.0):
    return ring('s39-ring-statement', lambda L: snow(L, 'XL', v=0), size, 'taper', w_top=3.2, t_top=1.8)


@set_piece('s39-ring-snowdrift', 'Winter Wonderland Snowdrift Cluster', 'ring', SET,
           'A drift of three snowflakes, no two alike: a sapphire-centred flake stepped between two smaller '
           'aqua-centred ones.')
def build_s39_ring_snowdrift(size=6.0):
    def lay(L):
        snow(L, 'L', 0, 0.4, 0, v=1, center='sapphire')
        snow(L, 'M', -8.4, -1.6, 30, v=2, center='aqua')
        snow(L, 'M', 8.4, 1.6, 30, v=3, center='aqua')
    return ring('s39-ring-snowdrift', lay, size, 'split', gap_top=4.0)


@set_piece('s39-ring-eternity', 'Winter Wonderland Eternity Band', 'ring', SET,
           'Ten small snowflakes holding hands all the way round, white and aqua centres alternating.')
def build_s39_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        n = 10
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            snow(L, 'S', x, 0, 30, v=i, center='aqua' if i % 2 else 'white')
    return ring('s39-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s39-ring-stacker', 'Winter Wonderland Stacker', 'ring', SET,
           'Dainty band with one little snowflake and a frosty sapphire dot on each side.')
def build_s39_ring_stacker(size=6.0):
    def lay(L):
        snow(L, 'S', 0, 0, 30, v=3, center='white')
        for x in (-4.2, 4.2):
            L.put(plate(sg.Point(0, 0).buffer(1.2, 24), T, refine=None),
                  [dict(kind='bezel', d=1.5, pos=(0, 0, T + 0.43 * 1.5 + 0.45), color='sapphire')], x=x)
    return ring('s39-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s39-ring-bypass', 'Winter Wonderland Bypass Ring', 'ring', SET,
           'Open bypass band ending in two snowflakes that nearly meet: a frosted aqua-tipped flake and a '
           'small sapphire-centred one.')
def build_s39_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); snow(L, 'L', v=5, center='white'); return union(L.parts), L.seats
    def end_b():
        L = Layout(); snow(L, 'M', v=1, center='sapphire', rot=30); return union(L.parts), L.seats
    return bypass('s39-ring-bypass', size, end_a, end_b, leaves=False, color='white')


@set_piece('s39-ring-toi-et-moi', 'Winter Wonderland Toi et Moi', 'ring', SET,
           'A snowflake and an icicle side by side: an aqua-centred flake beside a 6x4 sapphire pear '
           'that tapers to a frozen point.')
def build_s39_ring_toi_et_moi(size=6.0):
    def lay(L):
        snow(L, 'L', -4.4, 1.2, 0, v=4, center='aqua')
        icicle(L, 1.4, -1.0, (6, 4), 2.0, 'sapphire', ang=-20)
    return ring('s39-ring-toi-et-moi', lay, size, 'split', gap_top=4.0)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s39-cuff-snowfall', 'Winter Wonderland Snowfall Cuff', 'bracelet', SET,
           'Cuff with seven graduated snowflakes across the top, a big frosted flake in the middle.')
def build_s39_cuff_snowfall(size=None):
    def lay(L):
        for i, (s, x) in enumerate([('S', -34), ('M', -26), ('L', -15.5), ('XL', 0), ('L', 15.5), ('M', 26), ('S', 34)]):
            c = 'sapphire' if s in ('L', 'S') else 'white'
            snow(L, s, x, 0, 30 if s in ('M', 'S') else 0, v=i, center=c)
    return cuff('s39-cuff-snowfall', lay, w=4.0, t=1.7)


@set_piece('s39-bangle-flurry', 'Winter Wonderland Flurry Bangle', 'bracelet', SET,
           'Slim closed bangle with a flurry of fourteen snowflakes in two sizes, white, aqua and sapphire centres.')
def build_s39_bangle_flurry(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n = 14
        cols = ['white', 'aqua', 'sapphire']
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            snow(L, 'M' if i % 2 == 0 else 'S', x, 0, 30 if i % 4 else 0, v=i, center=cols[(i // 2) % 3] if i % 2 == 0 else 'white')
    return bangle('s39-bangle-flurry', lay, w=2.6, t=1.6)


@set_piece('s39-chain-bracelet', 'Winter Wonderland Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one snowflake station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s39_chain_bracelet(size=None):
    return station('s39-chain-bracelet', 'bracelet', lambda L: snow(L, 'M', 0, 0, 30, v=0, center='aqua'))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s39-pendant', 'Winter Wonderland Pendant', 'necklace', SET,
           'A big frosted snowflake with an aqua icicle hanging from its lowest arm, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s39_pendant(size=None):
    def lay(L):
        snow(L, 'XL', v=2, center='sapphire', tips=('white', 'aqua'), skip_tip=3)
        icicle(L, 0, -7.5 - 0.4, (6, 4), 2.6, 'aqua')
    return pendant('s39-pendant', lay)


@set_piece('s39-station-necklace', 'Winter Wonderland Station Necklace', 'necklace', SET,
           'Three snowflakes in a row, the middle one frosted, on a 16 in chain (stations at each end).',
           bom=BOM['necklace16'])
def build_s39_station_necklace(size=None):
    def lay(L):
        snow(L, 'M', -9.0, 0, 30, v=3, center='aqua')
        snow(L, 'L', 0, 0, 30, v=1, center='sapphire')
        snow(L, 'M', 9.0, 0, 30, v=4, center='aqua')
    return station('s39-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s39-studs', 'Winter Wonderland Studs', 'earrings', SET,
           'Little snowflake studs (pair) with white centres.', bom=BOM['stud'], qty=2)
def build_s39_studs(size=None):
    return earring('s39-studs', lambda L: snow(L, 'M', v=0, center='white'), 'stud')


@set_piece('s39-drops', 'Winter Wonderland Icicle Drops', 'earrings', SET,
           'Frosted snowflakes with a sapphire icicle hanging below (pair) on ear wires.', bom=BOM['drop'], qty=2)
def build_s39_drops(size=None):
    def lay(L):
        snow(L, 'L', v=1, center='white', skip_tip=3)
        icicle(L, 0, -6.0 - 0.4, (6, 4), 2.0, 'sapphire')
    return earring('s39-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s39-anklet', 'Winter Wonderland Anklet', 'anklet', SET,
           'Anklet chain with a little row of three linked snowflakes (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s39_anklet(size=None):
    def lay(L):
        snow(L, 'M', 0, 0, 30, v=4, center='aqua')
        snow(L, 'S', -7.4, 0, 30, v=2, center='white')
        snow(L, 'S', 7.4, 0, 30, v=5, center='white')
    return station('s39-anklet', 'anklet', lay)


@set_piece('s39-tiara', 'Winter Wonderland Tiara', 'tiara', SET,
           'A snowfall tiara rising to a big frosted snowflake, with sapphire and aqua icicle spires between the flakes, '
           'for a stock tiara band.', bom=BOM['tiara'])
def build_s39_tiara(size=None):
    def lay(L):
        spec = [(0, 'XL', 14.0), (19, 'L', 10.4), (30, 'M', 7.2), (43, 'S', 5.6), (51, 'S', 5.2), (59, 'S', 4.9)]
        i = 0
        for x0, s, h in spec:
            for x in ((x0,) if x0 == 0 else (-x0, x0)):
                R = SCALE[s][0]
                c = 'sapphire' if s in ('XL', 'M') else 'aqua' if s == 'L' else 'white'
                rot = 0 if s in ('XL', 'L') else 30
                low = R if rot == 0 else R * math.cos(math.radians(30))
                snow(L, s, x, h, rot, v=i, center=c)
                L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.2, h - low + 0.6), 0.5]], 0.6, 10))
                i += 1
        for x in (-10.0, 10.0):
            icicle(L, x, 1.6, (6, 4), 2.6, 'sapphire', ang=90)
        for x in (-37.0, 37.0):
            icicle(L, x, 1.6, (5, 3), 1.8, 'aqua', ang=90)
    return tiara('s39-tiara', lay)
