"""Set s33, "Starlight Sparkle": faceted five-point stars, crescent moons and scattered twinkle stones.

Motif language (one night sky at a ladder of scales, so every piece reads as the same family):
  star      a faceted five-point star (ten facets rising to a ridge-lit centre) with a stone at its heart
  moon      a crescent moon with a line of pave stones along its belly
  twinkle   a small four-point sparkle star with a bead-set stone, scattered between the others
Scale ladder (star tip radius / centre stone; moon outer radius / pave stone):
  XL  star 7.0 mm / 5 mm prong-6      moon 7.0 mm / 1.8 mm pave
  L   star 5.2 mm / 4 mm bezel        moon 5.2 mm / 1.5 mm pave
  M   star 3.8 mm / 2.5 mm bezel      moon 4.0 mm / 1.5 mm pave
  S   star 2.6 mm / 1.5 mm bead       moon 2.9 mm / plain
Palette: white stars, champagne moons, lavender twinkles.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's33'
THEME = 'Starlight Sparkle'

# star: tip radius, inner/tip ratio, edge height, apex height, stone d, setting
STAR = dict(XL=(7.0, 0.46, 1.0, 2.0, 5.0, 'prong6'), L=(5.2, 0.46, 1.0, 1.8, 4.0, 'bezel'),
            M=(3.8, 0.47, 0.95, 1.55, 2.5, 'bezel'), S=(2.6, 0.5, 0.95, 1.35, 1.5, 'bead'))
# moon: outer radius, pave stone d (0 = plain)
MOON = dict(XL=(7.0, 1.8), L=(5.2, 1.5), M=(4.0, 1.5), S=(2.9, 0.0))


# ------------------------------------------------------------------ motif helpers

def _rounded_star(n, R, r, tip_r):
    pts = []
    for i in range(2 * n):
        a = math.pi / 2 + math.pi * i / n
        rr = R if i % 2 == 0 else r
        pts.append((rr * math.cos(a), rr * math.sin(a)))
    poly = sg.Polygon(pts)
    # round the tips (convex corners) so every point is at least 2*tip_r wide: castable, no knife edges
    return poly.buffer(-tip_r, 24).buffer(tip_r, 24)


def faceted(poly, h_edge, h_apex):
    """Solid over a star-shaped outline: flat base, walls h_edge tall, top fanned to an apex at h_apex,
    so a sharp-tipped outline gives a faceted star (ridges to the tips, valleys to the notches)."""
    P = np.asarray(sg.polygon.orient(poly, 1.0).exterior.coords)[:-1]
    m = len(P)
    top = np.c_[P, np.full(m, h_edge)]
    bot = np.c_[P, np.zeros(m)]
    V = np.concatenate([top, bot, [[0, 0, h_apex], [0, 0, 0]]])
    A, B = 2 * m, 2 * m + 1
    F = []
    for i in range(m):
        j = (i + 1) % m
        F.append([A, i, j])
        F.append([B, m + j, m + i])
        F.append([m + i, m + j, j])
        F.append([m + i, j, i])
    return mesh_to_manifold(V, np.array(F))


def star_metal(size='M', n=5, color='white', stone=True):
    R, ratio, he, ha, d, kind = STAR[size]
    tip_r = 0.5 if size in ('XL', 'L') else 0.45
    m = faceted(_rounded_star(n, R, R * ratio, tip_r), he, ha)
    seats = []
    if stone:
        if kind == 'bead':
            z = ha + 0.43 * d + 0.3  # bead post ends flush with the base, no stub underneath
        elif kind == 'bezel':
            z = ha + 0.43 * d - 0.35
        else:
            z = ha + 0.43 * d + 0.05
        seats.append(dict(kind=kind, d=d, pos=(0, 0, z), color=color))
    return m, seats


def star(L, size='M', x=0.0, y=0.0, rot=0.0, color='white', stone=True, z=0.0):
    m, s = star_metal(size, 5, color, stone)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def twinkle(L, x=0.0, y=0.0, rot=0.0, color='lavender', R=3.3, d=1.5):
    """Four-point sparkle with a bead-set stone: the 'scattered twinkle stone'."""
    m = faceted(_rounded_star(4, R, R * 0.38, 0.4), 0.95, 1.3)
    seats = [dict(kind='bead', d=d, pos=(0, 0, 1.3 + 0.43 * d + 0.35), color=color)]
    L.put(m, seats, x=x, y=y, rot=rot)


def moon_metal(size='M', color='champagne', t=None):
    """Crescent opening to +x (rotate to taste); pave line along the belly."""
    R, d = MOON[size]
    t = t or (1.3 if d else 1.0)  # thicker under pave so the bead posts sink in
    ri, cx = R * 0.80, R * 0.44
    shape = sg.Point(0, 0).buffer(R, 96).difference(sg.Point(cx, 0).buffer(ri, 96))
    shape = shape.buffer(-0.5, 24).buffer(0.5, 24)
    m = plate(shape, t, refine=None)
    # soft dome along the belly so the moon is not a flat cut-out
    ridge = []
    for th in np.linspace(math.radians(118), math.radians(242), 15):
        s_in = cx * math.cos(th) + math.sqrt(max(ri * ri - (cx * math.sin(th)) ** 2, 0))
        mid = (R + s_in) / 2
        w = R - s_in
        ridge.append(([mid * math.cos(th), mid * math.sin(th), t * 0.85], max(0.42, min(0.32 * w, 0.75))))
    seats = []
    if d:
        # stones along the mid-line where the crescent is wide enough
        arc = []
        for th in np.linspace(math.radians(90), math.radians(270), 721):
            s_in = cx * math.cos(th) + math.sqrt(max(ri * ri - (cx * math.sin(th)) ** 2, 0))
            arc.append((th, (R + s_in) / 2, R - s_in))
        ok = [a for a in arc if a[2] >= d + 0.95]
        th0, th1 = ok[0][0], ok[-1][0]
        r_mid = np.mean([a[1] for a in ok])
        pitch = d + 0.75
        k = max(1, int((th1 - th0) * r_mid / pitch) + 1)
        ths = [math.pi] if k == 1 else np.linspace(math.pi - (k - 1) * pitch / r_mid / 2,
                                                   math.pi + (k - 1) * pitch / r_mid / 2, k)
        for th in ths:
            s_in = cx * math.cos(th) + math.sqrt(max(ri * ri - (cx * math.sin(th)) ** 2, 0))
            mid = (R + s_in) / 2
            seats.append(dict(kind='bead', d=d, pos=(mid * math.cos(th), mid * math.sin(th), t + 0.43 * d + 0.3),
                              color=color))
    else:
        pts = [p for p, _ in ridge]
        m = union([m, capsule_chain(pts, 0.5, 10)])
    return m, seats


def moon(L, size='M', x=0.0, y=0.0, rot=0.0, color='champagne'):
    m, s = moon_metal(size, color)
    L.put(m, s, x=x, y=y, rot=rot)


def moon_and_star(L, msize='L', ssize='M', x=0.0, y=0.0, rot=0.0, scolor='white', mcolor='champagne', sstone=True):
    """The set's signature: a crescent cradling a star in its hollow (star overlaps the inner edge)."""
    R = MOON[msize][0]
    Rs = STAR[ssize][0]
    m, s = moon_metal(msize, mcolor)
    sm, ss = star_metal(ssize, 5, scolor, sstone)
    Ls = Layout()
    Ls.put(m, s)
    # one star tip points into the belly and overlaps the inner edge by about 0.9 mm
    Ls.put(sm, ss, x=R * 0.44 - R * 0.80 - 0.9 + Rs, y=0, rot=18)
    bb = union(Ls.parts).bounding_box()
    off = -(bb[0] + bb[3]) / 2  # centre the group on its visual middle
    L.put(union(Ls.parts), Ls.seats, x=x + off * math.cos(math.radians(rot)), y=y + off * math.sin(math.radians(rot)),
          rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s33-ring-statement', 'Starlight Statement Ring', 'ring', SET,
           'One big faceted star with a 5 mm white centre, a lavender twinkle on each shoulder.')
def build_s33_ring_statement(size=6.0):
    def lay(L):
        star(L, 'XL')
        twinkle(L, 7.6, 0.0, 45); twinkle(L, -7.6, 0.0, 45)
    return ring('s33-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s33-ring-moon-star', 'Starlight Moon and Star Ring', 'ring', SET,
           'Cocktail ring: a pave champagne crescent cradling a white-centred star.')
def build_s33_ring_moon_star(size=6.0):
    def lay(L):
        moon_and_star(L, 'L', 'M', rot=90)
    return ring('s33-ring-moon-star', lay, size, 'split', gap_top=4.0)


@set_piece('s33-ring-eternity', 'Starlight Eternity Band', 'ring', SET,
           'Faceted stars all the way round, white and lavender centres alternating with polished stars.')
def build_s33_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        n = 12
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            star(L, 'S', x, 0, 0, 'white' if i % 4 == 0 else 'lavender', stone=i % 2 == 0)  # stones alternate with polished stars
    return ring('s33-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s33-ring-stacker', 'Starlight Crescent Stacker', 'ring', SET,
           'Dainty band with a little pave champagne crescent moon.')
def build_s33_ring_stacker(size=6.0):
    def lay(L):
        moon(L, 'M', 0.8, 0, 90)
    return ring('s33-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s33-ring-bypass', 'Starlight Bypass Ring', 'ring', SET,
           'Open bypass ending in a star at one end and a crescent moon at the other.')
def build_s33_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); star(L, 'L', rot=8); return union(L.parts), L.seats
    def end_b():
        L = Layout(); moon(L, 'M', -0.6, 0, 180); return union(L.parts), L.seats
    return bypass('s33-ring-bypass', size, end_a, end_b, leaves=False, color='white')


@set_piece('s33-ring-constellation', 'Starlight Constellation Band', 'ring', SET,
           'Half band of five graduated stars, tips touching, with lavender and champagne centres.')
def build_s33_ring_constellation(size=6.0):
    def lay(L):
        spec = [('S', -9.4, 'lavender'), ('M', -5.4, 'champagne'), ('L', 0, 'white'),
                ('M', 5.4, 'champagne'), ('S', 9.4, 'lavender')]
        for i, (s, x, c) in enumerate(spec):
            star(L, s, x, 0, (-1) ** i * 6, c)
    return ring('s33-ring-constellation', lay, size, 'slim', w_top=2.2)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s33-cuff', 'Starlight Night Sky Cuff', 'bracelet', SET,
           'Cuff with a moon-and-star centre and a scatter of graduated stars and twinkles across the top.')
def build_s33_cuff(size=None):
    def lay(L):
        moon_and_star(L, 'XL', 'L', 0, 0, 90)
        for x, s, c in [(-10.5, 'L', 'champagne'), (10.5, 'L', 'champagne'), (-18.5, 'M', 'white'), (18.5, 'M', 'white'),
                        (-25, 'S', 'lavender'), (25, 'S', 'lavender')]:
            star(L, s, x, 0.0, 6 if x > 0 else -6, c)
        for x in (-14.6, 14.6, -21.9, 21.9):
            twinkle(L, x, 0, 45)
    return cuff('s33-cuff', lay, w=4.0, t=1.7)


@set_piece('s33-bangle', 'Starlight Bangle', 'bracelet', SET,
           'Slim closed bangle with stars and little crescent moons in turn all the way round.')
def build_s33_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n = 12
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            if i % 2 == 0:
                star(L, 'L', x, 0, 0, 'white' if i % 4 == 0 else 'lavender')
            else:
                moon(L, 'M', x, 0, 90)
    return bangle('s33-bangle', lay, w=2.6, t=1.6)


@set_piece('s33-chain-bracelet', 'Starlight Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one pave crescent and polished star station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s33_chain_bracelet(size=None):
    return station('s33-chain-bracelet', 'bracelet', lambda L: moon_and_star(L, 'M', 'S', rot=90, sstone=False))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s33-pendant', 'Starlight Moon and Star Pendant', 'necklace', SET,
           'Large pave champagne crescent cradling a white-centred star, on an 18 in chain.', bom=BOM['necklace18'])
def build_s33_pendant(size=None):
    return pendant('s33-pendant', lambda L: moon_and_star(L, 'XL', 'L', rot=0))


@set_piece('s33-station-necklace', 'Starlight Station Necklace', 'necklace', SET,
           'Three-star bar, a large star between two small, on a 16 in chain (stations at each end).',
           bom=BOM['necklace16'])
def build_s33_station_necklace(size=None):
    def lay(L):
        star(L, 'M', -5.6, 0, -8, 'lavender'); star(L, 'L', 0, 0, 0, 'white'); star(L, 'M', 5.6, 0, 8, 'lavender')
    return station('s33-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s33-studs', 'Starlight Studs', 'earrings', SET, 'Faceted star studs (pair) with white centres.',
           bom=BOM['stud'], qty=2)
def build_s33_studs(size=None):
    return earring('s33-studs', lambda L: star(L, 'M'), 'stud')


@set_piece('s33-drops', 'Starlight Drops', 'earrings', SET,
           'Moon-and-star drops (pair) under a lavender twinkle, on ear wires.', bom=BOM['drop'], qty=2)
def build_s33_drops(size=None):
    def lay(L):
        twinkle(L, 0, 4.6, 0)
        moon_and_star(L, 'L', 'M', 0, -1.6, 0)
    return earring('s33-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s33-anklet', 'Starlight Anklet', 'anklet', SET,
           'Anklet chain with a small star and a lavender twinkle station (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s33_anklet(size=None):
    return station('s33-anklet', 'anklet', lambda L: (star(L, 'S', -1.9, 0, 0), twinkle(L, 1.9, 0, 45)))


@set_piece('s33-tiara', 'Starlight Tiara', 'tiara', SET,
           'Rising arc of faceted stars to a big centre star between two crescent moons, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s33_tiara(size=None):
    def lay(L):
        tops = []
        for x in range(-56, 57, 8):
            ax = abs(x)
            if ax == 8:
                continue  # the moons sit here
            s = 'XL' if ax == 0 else 'L' if ax <= 24 else 'M' if ax <= 40 else 'S'
            h = {'XL': 14.0, 'L': 9.0, 'M': 6.0, 'S': 4.0}[s] + (6 - ax / 8.0 if ax < 48 else 0)
            star(L, s, x, h, 0, 'white' if s in ('XL', 'L') else ('lavender' if (ax // 8) % 2 else 'champagne'))
            tops.append((x, h))
        for sgn in (-1, 1):
            moon(L, 'L', sgn * 9.0, 9.5, 0 if sgn < 0 else 180)
        # lattice: from the rail between stars up to each neighbouring star, a row of V's like a crown frame
        tops.sort()
        for (x0, h0), (x1, h1) in zip(tops, tops[1:]):
            xm = (x0 + x1) / 2
            L.put(capsule_chain([[x0, h0, 0.5], [xm, 1.2, 0.5], [x1, h1, 0.5]], 0.55, 10))
        for x, h in tops:
            if abs(x) >= 16:
                L.put(capsule_chain([[x, 1.0, 0.5], [x, h, 0.5]], 0.55, 10))
        for x, y, sx, sy in ((-5.2, 24.5, 0, 20), (5.2, 24.5, 0, 20), (-20, 20.5, -16, 13), (20, 20.5, 16, 13)):
            twinkle(L, x, y, 45 if abs(x) > 10 else 0)
            L.put(capsule_chain([[x, y, 0.5], [sx, sy, 0.5]], 0.55, 10))  # tie it to its star from behind
    return tiara('s33-tiara', lay)
