"""Set s18, "Lucky Clover": four-leaf clovers whose leaves are hearts.

Theme: every clover is four hearts meeting point to point, on a little curving stem. Big clovers are
four heart-cut stones (three mint and one pink "lucky" leaf); smaller clovers are cast silver hearts,
solid or pierced, with a tiny round stone at the heart of the clover. Sweet, lucky, fresh mint and pink.
Scale ladder (same motif, so big and small pieces match):
  XL  stone clover, 6 mm heart stones      (statement ring, pendant, tiara centre)
  L   stone clover, 5 mm heart stones      (cluster, bypass, cuff centre, station necklace)
  M   stone clover, 4 mm heart stones      (toi et moi, studs, chain bracelet)
  PL  pierced silver clover, 5.2 mm hearts (cuff, drops, bypass, tiara)
  PM  silver clover, 3.6 mm hearts         (cluster sides, station necklace, anklet, tiara)
  S   silver clover, 2.6 mm hearts         (eternity, stacker, bangle, tiara edges)
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403
from jlib import fancy_outline

SET = 's18'
THEME = 'Lucky Clover'
STONE = dict(XL=6.0, L=5.0, M=4.0)
METAL = dict(PL=(5.2, True), PM=(3.6, False), S=(2.6, False))
LEAF_ANGLES = (45, 135, 225, 315)   # leaves on the diagonals: the stem leaves from the gap at -y


def heart_poly(s):
    """flat heart, lobes at -X, point at +X (same as the heart stone), centred on its bounds."""
    return fancy_outline('heart', 0.92 * s, s, 96)


def stone_clover(s, colors=('mint', 'mint', 'pink', 'mint'), plate_t=0.9, kind='bezel'):
    """four heart stones, points meeting at the centre, on a shaped plate. returns (metal, seats)."""
    r = (0.72 if kind == 'prong' else 0.68) * s
    # prong heads hang a base plate ~1.8 mm under the seat cone: on a flat piece it pokes out the back and is
    # drilled hollow (thin). Bezel hearts sit low on a heart-shaped plate (open back under each stone), so the
    # no-gem variant's domed hearts rest on metal instead of overhanging with knife edges.
    gz = plate_t + (fz(s) - 0.3 if kind == 'prong' else 0.1)
    seats, discs = [], [sg.Point(0, 0).buffer(0.9)]
    for i, a in enumerate(LEAF_ANGLES):
        ca, sa_ = math.cos(math.radians(a)), math.sin(math.radians(a))
        x, y = r * ca, r * sa_
        seats.append(dict(kind=kind, shape='heart', d=(s, s), pos=(x, y, gz), rot=a + 180,
                          color=colors[i % len(colors)]))
        k = 0.55 if kind == 'prong' else 1.0   # bezel: the plate carries the whole heart, so the no-gem dome sits on it
        discs.append(sa.translate(sa.rotate(sa.scale(heart_poly(s), k, k, origin=(0, 0)), a + 180, origin=(0, 0)),
                                  x, y).buffer(0.6 if kind == 'prong' else 0.1))
    base = so.unary_union(discs).buffer(0.3).buffer(-0.3)
    m = plate(base, plate_t, refine=None)
    if kind != 'prong':
        # the clover's heart: a little domed boss over the four meeting points (no knife-thin tips in metal)
        rb = 0.42 * s
        zb = min(0.0, gz - 0.43 * s - 0.05)   # reach down over the stones' pavilion points too
        m = union([m, M.cylinder(gz + 0.2 - zb, rb, rb, 32).translate([0, 0, zb]),
                   M.sphere(rb, 24).scale([1, 1, 0.55]).translate([0, 0, gz + 0.2])])
    return m, seats


def metal_clover(s, pierced=False, center_d=1.5, color='pink', t=1.0):
    """four cast silver hearts (solid or pierced) with a little round stone at the centre. returns (metal, seats)."""
    r = (0.62 if pierced else 0.56) * s
    shapes = []
    for a in LEAF_ANGLES:
        h = sa.translate(sa.rotate(heart_poly(s), a + 180, origin=(0, 0)),
                         r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
        shapes.append(openwork(h, rim=0.85) if pierced else h)
    cr = 0.36 * center_d + 0.4 if center_d else 0.9
    shapes.append(sg.Point(0, 0).buffer(cr + 0.35, 32))
    base = so.unary_union(shapes).buffer(0.12).buffer(-0.12)
    m = plate(base, t, refine=None)
    seats = []
    if center_d:
        z = t - 0.5 + 0.43 * center_d + 0.15
        m = union([m, M.cylinder(z, cr, cr, 32)])
        seats.append(dict(kind='bezel', d=center_d, pos=(0, 0, z), color=color))
    else:
        m = union([m, M.sphere(0.8, 16).scale([1, 1, 0.7]).translate([0, 0, t + 0.05])])
    return m, seats


def clover(L, size='M', x=0.0, y=0.0, rot=0.0, colors=None, center='pink', z=0.0):
    if size in STONE:
        m, ss = stone_clover(STONE[size], colors or ('mint', 'mint', 'pink', 'mint'))
    else:
        s, pierced = METAL[size]
        m, ss = metal_clover(s, pierced, 1.5, center)
    L.put(m, ss, x=x, y=y, z=z, rot=rot)


EDGE = {'XL': 5.6, 'L': 4.7, 'M': 3.8, 'PL': 4.4, 'PM': 2.9, 'S': 2.1}   # clover centre to its lower edge


def stem(L, size, x, y, rot, length=3.0, curl=0.35, r=0.5, z=0.8):
    """a little curving stem from the clover's bottom gap, reaching `length` mm past its edge.
    rot = clover rotation (0: stem runs toward -y)."""
    c, s_ = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    pts = []
    y0, total = 1.0, EDGE[size] + length
    for i in range(9):
        u = i / 8
        ly = -(y0 + (total - y0) * u)
        lx = curl * length * max(0.0, (-ly - EDGE[size] * 0.7) / (total - EDGE[size] * 0.7)) ** 2
        pts.append([x + c * lx - s_ * ly, y + s_ * lx + c * ly, z])
    L.put(capsule_chain(pts, r, 10))


# ------------------------------------------------------------------ rings (6)

@set_piece('s18-ring-statement', 'Lucky Clover Statement Ring', 'ring', SET,
           'A big four-leaf clover of 6 mm heart stones, three mint and one pink lucky leaf, its stem curling down the band.')
def build_s18_ring_statement(size=6.0):
    def lay(L):
        clover(L, 'XL', rot=-90)
        stem(L, 'XL', 0, 0, -90, 3.6, 0.35, 0.55)
    return ring('s18-ring-statement', lay, size, 'taper', w_top=3.0, t_top=1.9)


@set_piece('s18-ring-cluster', 'Lucky Clover Patch Ring', 'ring', SET,
           'Cluster ring: a heart-stone clover between two little silver clovers with pink centres.')
def build_s18_ring_cluster(size=6.0):
    def lay(L):
        clover(L, 'L', rot=0)
        clover(L, 'PM', -7.2, -0.4, 20, center='mint'); clover(L, 'PM', 7.2, -0.4, -20, center='mint')
    return ring('s18-ring-cluster', lay, size, 'split', gap_top=4.0)


@set_piece('s18-ring-eternity', 'Lucky Clover Eternity Band', 'ring', SET,
           'Little silver heart clovers all the way round, centres alternating pink and mint.')
def build_s18_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        n = 11
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            clover(L, 'S', x, 0, (i % 2) * 45, center='pink' if i % 2 else 'mint')
    return ring('s18-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s18-ring-stacker', 'Lucky Clover Stacker', 'ring', SET,
           'Dainty band with one tiny silver clover and a pink centre stone.')
def build_s18_ring_stacker(size=6.0):
    def lay(L):
        clover(L, 'S', rot=-90)
        stem(L, 'S', 0, 0, -90, 2.6, 0.45, 0.45)
    return ring('s18-ring-stacker', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.5, t_top=1.6)


@set_piece('s18-ring-bypass', 'Lucky Clover Bypass Ring', 'ring', SET,
           'Open bypass: a heart-stone clover on one end, a pierced silver clover on the other.')
def build_s18_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); clover(L, 'M', colors=('mint', 'pink', 'mint', 'mint')); return union(L.parts), L.seats
    def end_b():
        L = Layout(); clover(L, 'PL', rot=45, center='mint'); return union(L.parts), L.seats
    return bypass('s18-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s18-ring-toi-et-moi', 'Lucky Clover Toi et Moi', 'ring', SET,
           'Two heart-stone clovers side by side on a split shank, one mint and one pink.')
def build_s18_ring_toi_et_moi(size=6.0):
    def lay(L):
        clover(L, 'M', -3.9, 0.6, 12, ('mint', 'mint', 'mint', 'mint'))
        clover(L, 'M', 3.9, -0.6, -12, ('pink', 'pink', 'pink', 'pink'))
    return ring('s18-ring-toi-et-moi', lay, size, 'split', gap_top=4.0)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s18-cuff', 'Lucky Clover Cuff', 'bracelet', SET,
           'Cuff with a row of clovers: a heart-stone clover at the centre between pierced and solid silver clovers.')
def build_s18_cuff(size=None):
    def lay(L):
        for i, (s, x) in enumerate([('PM', -24), ('PL', -15), ('M', -6.5), ('L', 2.5), ('M', 11.5), ('PL', 20.5), ('PM', 29)]):
            cols = ('mint', 'pink', 'mint', 'mint') if s == 'M' else None
            clover(L, s, x - 2.5, 0, (i % 2) * 45 if s in METAL else 0, cols, 'pink' if i % 2 else 'mint')
    return cuff('s18-cuff', lay, w=4.0, t=1.7)


@set_piece('s18-bangle', 'Lucky Clover Bangle', 'bracelet', SET,
           'Slim closed bangle with eight little silver clovers spaced round it.')
def build_s18_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            clover(L, 'PM', x, 0, (i % 2) * 45, center='pink' if i % 2 else 'mint')
    return bangle('s18-bangle', lay, w=2.6, t=1.6)


@set_piece('s18-chain-bracelet', 'Lucky Clover Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one heart-stone clover station on its stem (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s18_chain_bracelet(size=None):
    return station('s18-chain-bracelet', 'bracelet', lambda L: (clover(L, 'M'), stem(L, 'M', 0, 0, 0, 2.6, 0.5, 0.5)))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s18-pendant', 'Lucky Clover Pendant', 'necklace', SET,
           'Four-leaf clover of 6 mm heart stones with a curling stem, on an 18 in chain.', bom=BOM['necklace18'])
def build_s18_pendant(size=None):
    return pendant('s18-pendant', lambda L: (clover(L, 'XL'), stem(L, 'XL', 0, 0, 0, 3.6, 0.4, 0.55)))


@set_piece('s18-station-necklace', 'Lucky Clover Station Necklace', 'necklace', SET,
           'A heart-stone clover between two silver clovers, a little bar on a 16 in chain.', bom=BOM['necklace16'])
def build_s18_station_necklace(size=None):
    return station('s18-station-necklace', 'necklace',
                   lambda L: (clover(L, 'PM', -7.0, 0, 0, center='mint'), clover(L, 'L'), clover(L, 'PM', 7.0, 0, 45, center='mint')))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s18-studs', 'Lucky Clover Studs', 'earrings', SET,
           'Pierced silver heart-clover studs (pair) with a little mint stone at the centre.', bom=BOM['stud'], qty=2)
def build_s18_studs(size=None):
    return earring('s18-studs', lambda L: clover(L, 'PL', center='mint'), 'stud')


@set_piece('s18-drops', 'Lucky Clover Drops', 'earrings', SET,
           'Heart-stone clovers (three mint leaves, one pink) each with a little curling stem, on ear wires (pair).',
           bom=BOM['drop'], qty=2)
def build_s18_drops(size=None):
    def lay(L):
        clover(L, 'M', 0, 0, 0)
        stem(L, 'M', 0, 0, 0, 2.4, 0.45, 0.5)
    return earring('s18-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s18-anklet', 'Lucky Clover Anklet', 'anklet', SET,
           'Anklet chain with a pair of silver clovers as its station (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s18_anklet(size=None):
    return station('s18-anklet', 'anklet',
                   lambda L: (clover(L, 'PM', -3.9, 0, 0, center='mint'), clover(L, 'PM', 3.9, 0, 45, center='pink')))


@set_piece('s18-tiara', 'Lucky Clover Tiara', 'tiara', SET,
           'A meadow of clovers on stems rising to a big heart-stone clover, for a stock tiara band.', bom=BOM['tiara'])
def build_s18_tiara(size=None):
    def lay(L):
        # centre to tips: a big stone clover, then stone, pierced, silver and tiny clovers, spaced so none overlap
        ladder = [(0, 'XL', 14.5), (12.5, 'L', 11.5), (23.5, 'PL', 9.6), (32.5, 'PL', 8.2),
                  (41, 'PM', 6.6), (48, 'PM', 5.6), (54.5, 'S', 4.4), (60, 'S', 3.9)]
        for k, (ax, s, h) in enumerate(ladder):
            for sgn in ((1,) if ax == 0 else (-1, 1)):
                x = sgn * ax
                clover(L, s, x, h, 0 if s in STONE else (k % 2) * 45, center='pink' if k % 2 else 'mint')
                L.put(capsule_chain([[x, 0.8, 0.5], [x + 0.6 * (sgn if ax else 1), h * 0.5, 0.5],
                                     [x, h - EDGE[s] * 0.5, 0.5]], 0.5, 10))
    return tiara('s18-tiara', lay)
