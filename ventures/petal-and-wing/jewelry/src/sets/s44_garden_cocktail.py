"""Set s44, "Garden Cocktail": peach centre stones in a dense multicolour flower bed.

Theme: a padparadscha-look peach radiant (or emerald-cut octagon) centre sitting in a tight garden of
tiny flowers: little gem flowers (five 1.5 mm stones round a contrasting centre), metal florets with
pink, lavender or yellow centres, mint marquise leaves, and a neon mint-aqua (paraiba-look) accent.
Yellow-gold vermeil is the intended finish. Every stone keeps its own clearance so prong heads never
collide; small stones are bead set, larger ones in claws.
Scale ladder (one bouquet family):
  XL  8x6 peach radiant + 2 gem flowers + 2 florets + 2 mint marquise + aqua 3 mm  (statement ring, pendant, tiara centre)
  L   6x4 peach radiant/octagon + 2 gem flowers + aqua 2.5 mm + mint bud           (cluster ring, cuff, tiara)
  M   posy: gem flower (five 1.5 mm round a 2 mm centre) + leaf + mint bud           (studs, chain station, cuff)
  S   floret with a 1.5 mm pastel centre                                             (eternity, stacker, anklet)
Small fancy cuts (marquise 4x2, pear 5x3) are kept to two per piece: their claws are at the casting minimum.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's44'
THEME = 'Garden Cocktail'
PT = 0.9                       # base plate thickness under the clusters
GT = 1.2                       # gem-flower pad: thick enough that the drilled bead seats stay solid
BACK = 1.1                     # closed back under bead seats on flat pieces (pendant, studs, stations)
# floret sizes: (petal length, petal width, centre stone)
FL = dict(m=(2.6, 2.4, 2.0), s=(2.2, 2.0, 1.5))


# ------------------------------------------------------------------ motif pieces

def flo(L, x, y, color='pink', size='s', rot=0.0, z=PT - 0.15):
    """small flat metal floret with a coloured stone centre (bead set)."""
    pl, pw, d = FL[size]
    m, s = floret(d, 'bezel', color, 5, pl, pw)
    L.put(m, s, x=x, y=y, z=z, rot=rot)
    return (x, y, pl)


def gemflower(L, x, y, petal='pink', centre='yellow', rot=0.0, z=0.0, d=1.5, dc=2.0, r=None, back=False):
    """five 1.5 mm stones round a 2 mm centre, bead set on a scalloped pad: a flower made of stones."""
    r = r or (dc / 2 + d / 2 + 0.75)
    pad = [sg.Point(0, 0).buffer(dc / 2 + 0.6)]
    seats = [dict(kind='prong4', d=dc, pos=(0, 0, GT - 0.05), color=centre)]
    for i in range(5):
        a = math.radians(90 + 72 * i)
        px, py = r * math.cos(a), r * math.sin(a)
        pad.append(sg.Point(px, py).buffer(d / 2 + 0.55))
        seats.append(dict(kind='prong4', d=d, pos=(px, py, GT - 0.05), color=petal))
    poly = so.unary_union(pad).buffer(0.25).buffer(-0.25)
    m = plate(poly, GT, refine=None)
    if back:   # flat pieces: close the back so the bead-seat posts stay inside solid metal
        m = union([m, plate(poly.buffer(-0.35), BACK + 0.05, -BACK, refine=None)])
    L.put(m, seats, x=x, y=y, z=z, rot=rot)
    return (x, y, r + d / 2 + 0.5)


def fancy(L, shape, l, w, x, y, rot, color, lift=0.0, z=0.0):
    """a fancy cut in claws; the claw head brings its own base plate."""
    m = min(l, w)
    L.put(M.sphere(0.5, 8),
          [dict(kind='prong', shape=shape, d=(l, w), pos=(0, 0, PT + fz(m) + lift), rot=0, color=color)],
          x=x, y=y, z=z, rot=rot)


def web(L, pts, r=0.7, z=0.0):
    """flat plate bars joining motif centres, so a cluster is one solid with an open gallery."""
    lines = [sg.LineString([pts[i], pts[j]]).buffer(r) for i, j in pairs_near(pts)]
    L.put(plate(so.unary_union(lines), PT * 0.95, z, refine=None))


def pairs_near(pts):
    """minimum spanning tree edges plus edges to the first point (the centre)."""
    n = len(pts)
    P = np.asarray(pts, float)
    used, edges = {0}, []
    while len(used) < n:
        best = None
        for i in used:
            for j in range(n):
                if j in used:
                    continue
                d = np.hypot(*(P[i] - P[j]))
                if best is None or d < best[0]:
                    best = (d, i, j)
        used.add(best[2]); edges.append(best[1:])
    for j in range(1, n):
        if (0, j) not in edges and np.hypot(*(P[0] - P[j])) < 9:
            edges.append((0, j))
    return edges


# ------------------------------------------------------------------ the bouquet ladder

def rd(L, x, y, d, color, z=0.0, back=False):
    """a round stone: claws from 2.5 mm, a bead seat sunk in a small pad below that."""
    if d < 2.3:
        disc = sg.Point(0, 0).buffer(d / 2 + 0.6)
        m = plate(disc, GT, refine=None)
        if back:
            m = union([m, plate(disc.buffer(-0.3), BACK + 0.05, -BACK, refine=None)])
        L.put(m, [dict(kind='prong4', d=d, pos=(0, 0, GT - 0.05), color=color)], x=x, y=y, z=z)
    else:
        L.put(M.cylinder(PT, d * 0.35 + 0.4, d * 0.35 + 0.4, 24),
              [dict(kind='prong4', d=d, pos=(0, 0, PT + fz(d) - 0.3), color=color)], x=x, y=y, z=z)


COLOR_AT = dict(gem=4, flo=4, fancy=7, rd=5)


def mirror(item, swap=None):
    """mirror an item across x (rotation too); swap = new colour for the mirrored copy."""
    k, px, py, r, *rest = item
    out = [k, -px, py, (180 - r) % 360] + rest
    if swap and k in COLOR_AT:
        out[COLOR_AT[k]] = swap
    return tuple(out)


def arrange(L, items, x=0.0, y=0.0, rot=0.0, z=0.0, web_r=0.7, back=False):
    """place a list of (kind, px, py, rot, ...) items in a rotated frame; joins them with a web."""
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    pts = []
    for k, px, py, r, *a in items:
        X, Y = x + c * px - s * py, y + s * px + c * py
        if k == 'fancy':
            fancy(L, a[0], a[1], a[2], X, Y, r + rot, a[3], lift=a[4] if len(a) > 4 else 0.0, z=z)
        elif k == 'gem':
            gemflower(L, X, Y, a[0], a[1], rot=r + rot, z=z, back=back)
        elif k == 'flo':
            flo(L, X, Y, a[0], a[1], rot=r + rot, z=z + PT - 0.15)
        elif k == 'rd':
            rd(L, X, Y, a[0], a[1], z=z, back=back)
        elif k == 'leaf':
            L.put(leaf(a[0], a[0] * 0.5), x=X, y=Y, z=z + 0.3, rot=r + rot)
        pts.append((X, Y))
    web(L, pts, r=web_r, z=z)
    return pts


def sym(centre_items, right_items, swaps=()):
    """centre items, then each right-hand item and its mirror image (recoloured by swaps[i])."""
    out = list(centre_items)
    for i, it in enumerate(right_items):
        out += [it, mirror(it, swaps[i] if i < len(swaps) else None)]
    return out


def bouquet_xl(L, x=0.0, y=0.0, rot=0.0, centre='peach', z=0.0, back=False):
    """XL: 8x6 peach radiant, north-south, in a bed of gem flowers, florets, mint leaves and an aqua accent."""
    items = sym([('fancy', 0, 0, 90, 'radiant', 8, 6, centre, -0.2),
                 ('rd', 0, 5.9, 0, 1.8, 'yellow'),
                 ('rd', 0, -6.3, 0, 3.0, 'aqua')],
                [('gem', 6.9, 1.6, 15, 'lavender', 'yellow'),
                 ('flo', 6.3, -4.0, 20, 'pink', 'm'),
                 ('fancy', 2.7, 7.3, 70, 'marquise', 4, 2, 'mint'),
                 ('leaf', 3.0, -6.9, -25, 3.4)],
                ['pink', 'lavender'])
    return arrange(L, items, x, y, rot, z, back=back)


def bouquet_l(L, x=0.0, y=0.0, rot=0.0, centre='peach', shape='radiant', z=0.0):
    """L: 6x4 peach radiant (or emerald-cut octagon) between two gem flowers, aqua below, mint bud above."""
    items = sym([('fancy', 0, 0, 90, shape, 6, 4, centre, 0.0),
                 ('rd', 0, -5.0, 0, 2.5, 'aqua'),
                 ('rd', 0, 4.6, 0, 1.8, 'mint')],
                [('gem', 5.6, 0.5, 12, 'lavender', 'yellow'),
                 ('leaf', 2.3, 4.9, 35, 3.2)],
                ['pink'])
    return arrange(L, items, x, y, rot, z)


def posy(L, x=0.0, y=0.0, rot=0.0, petal='pink', centre='peach', mint=True, z=0.0, back=False):
    """M: one gem flower with a metal leaf, plus a mint bud on the other side."""
    items = [('gem', 0, 0, 0, petal, centre), ('leaf', 2.6, -2.1, -40, 3.2)]
    if mint:
        items.append(('rd', -3.7, -3.1, 0, 1.5, 'mint'))
    return arrange(L, items, x, y, rot, z, web_r=0.6, back=back)


RAINBOW = ['pink', 'lavender', 'yellow', 'mint', 'aqua', 'blush', 'peach']


# ------------------------------------------------------------------ rings (6)

@set_piece('s44-ring-statement', 'Garden Cocktail Statement Ring', 'ring', SET,
           'A peach 8x6 radiant in a dense bed of gem flowers, florets, mint marquise leaves and a neon aqua accent.')
def build_s44_ring_statement(size=6.0):
    return ring('s44-ring-statement', lambda L: bouquet_xl(L), size, 'taper', w_top=3.4, t_top=1.9)


@set_piece('s44-ring-cluster', 'Garden Cocktail Emerald-cut Cluster', 'ring', SET,
           'A peach 6x4 emerald-cut between two gem flowers, with an aqua drop below and a mint bud above, on a split shank.')
def build_s44_ring_cluster(size=6.0):
    return ring('s44-ring-cluster', lambda L: bouquet_l(L, shape='octagon'), size, 'split', gap_top=4.0)


@set_piece('s44-ring-toi-et-moi', 'Garden Cocktail Toi et Moi', 'ring', SET,
           'A peach 7x5 radiant and a neon aqua 6x4 pear side by side, with a gem flower and leaves tucked between.')
def build_s44_ring_toi_et_moi(size=6.0):
    items = [('fancy', -3.4, -0.6, 90, 'radiant', 7, 5, 'peach', 0.0),
             ('fancy', 3.6, 0.9, 70, 'pear', 6, 4, 'aqua', 0.0),
             ('gem', 1.2, 6.0, 10, 'pink', 'yellow'),
             ('flo', 1.4, -5.3, 15, 'lavender', 's'),
             ('leaf', -4.0, 4.6, 120, 3.2), ('leaf', 4.6, -3.6, -55, 3.2)]
    return ring('s44-ring-toi-et-moi', lambda L: arrange(L, items), size, 'taper', w_top=3.0)


@set_piece('s44-ring-eternity', 'Garden Cocktail Rainbow Eternity', 'ring', SET,
           'Twelve little florets all the way round, each with a different pastel centre: pink, lavender, yellow, mint, aqua, blush, peach.')
def build_s44_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        n = 12
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            flo(L, x, 0, RAINBOW[i % len(RAINBOW)], 's', rot=i * 29, z=0.0)
    return ring('s44-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s44-ring-stacker', 'Garden Cocktail Stacker', 'ring', SET,
           'Dainty band with one peach-centred floret, two leaves and a neon aqua dot.')
def build_s44_ring_stacker(size=6.0):
    def lay(L):
        flo(L, 0, 0, 'peach', 's', z=0.0)
        L.put(leaf(2.8, 1.5), x=2.4, y=0.3, rot=8)
        L.put(leaf(2.8, 1.5), x=-2.4, y=-0.3, rot=188)
        rd(L, -6.0, -0.1, 1.5, 'aqua', z=-0.2)
        rd(L, 6.0, 0.1, 1.5, 'mint', z=-0.2)
    return ring('s44-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s44-ring-bypass', 'Garden Cocktail Bypass', 'ring', SET,
           'Open bypass: one end a peach 6x4 radiant with a floret, the other a neon aqua pear beside a gem flower.')
def build_s44_ring_bypass(size=6.0):
    def end_a():
        L = Layout()
        arrange(L, [('fancy', 0, 0, 90, 'radiant', 6, 4, 'peach', 0.0), ('flo', 3.6, 2.6, 10, 'pink', 's')])
        return union(L.parts), L.seats
    def end_b():
        L = Layout()
        arrange(L, [('fancy', 0, 0, -70, 'pear', 6, 4, 'aqua', 0.0), ('gem', -4.4, -2.8, 0, 'lavender', 'yellow')])
        return union(L.parts), L.seats
    return bypass('s44-ring-bypass', size, end_a, end_b, leaves=False, color='peach')


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s44-cuff', 'Garden Cocktail Cuff', 'bracelet', SET,
           'Cuff with the 6x4 peach radiant bouquet at the centre and posies and florets trailing out each side.')
def build_s44_cuff(size=None):
    def lay(L):
        bouquet_l(L)
        for sx in (-1, 1):
            posy(L, sx * 11.4, -0.2, 0 if sx > 0 else 180, 'pink' if sx < 0 else 'lavender', 'peach')
            flo(L, sx * 17.6, 0.3, 'yellow', 'm', rot=10)
            flo(L, sx * 22.8, -0.3, 'blush' if sx < 0 else 'mint', 's', rot=30)
            web(L, [(sx * 8.0, 0), (sx * 24, 0)], r=0.6)
    return cuff('s44-cuff', lay, w=4.0, t=1.7)


@set_piece('s44-bangle', 'Garden Cocktail Bangle', 'bracelet', SET,
           'Closed bangle (64 mm, slips over the hand) circled by eight gem flowers in rotating pastels, a floret between each.')
def build_s44_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n = 16
        pet = ['pink', 'lavender', 'mint', 'blush', 'yellow', 'aqua', 'lavender', 'pink']
        cen = ['peach', 'yellow', 'aqua', 'lavender', 'pink', 'peach', 'mint', 'yellow']
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            if i % 2 == 0:
                gemflower(L, x, 0, pet[i // 2], cen[i // 2], rot=i * 20, z=0.0)
            else:
                flo(L, x, 0, RAINBOW[i % 7], 's', rot=i * 31, z=0.0)
    return bangle('s44-bangle', lay, w=2.8, t=1.6)


@set_piece('s44-chain-bracelet', 'Garden Cocktail Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one posy station: a pink gem flower with a peach heart, a leaf and a mint bud (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s44_chain_bracelet(size=None):
    return station('s44-chain-bracelet', 'bracelet', lambda L: posy(L, back=True))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s44-pendant', 'Garden Cocktail Pendant', 'necklace', SET,
           'The full XL bouquet as a pendant: peach 8x6 radiant in gem flowers, florets, mint leaves and aqua, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s44_pendant(size=None):
    return pendant('s44-pendant', lambda L: bouquet_xl(L, back=True))


@set_piece('s44-station-necklace', 'Garden Cocktail Station Necklace', 'necklace', SET,
           'A flower-bed bar: an east-west peach 6x4 radiant between two gem flowers and two florets, on a 16 in chain.',
           bom=BOM['necklace16'])
def build_s44_station_necklace(size=None):
    items = sym([('fancy', 0, 0, 0, 'radiant', 6, 4, 'peach', 0.0)],
                [('gem', 6.6, 0, 0, 'pink', 'yellow'), ('flo', 11.6, 0, 18, 'lavender', 's')],
                ['lavender', 'pink'])
    return station('s44-station-necklace', 'necklace', lambda L: arrange(L, items, back=True))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s44-studs', 'Garden Cocktail Studs', 'earrings', SET,
           'Gem-flower studs (pair): five pink stones round a peach centre, with a little leaf.', bom=BOM['stud'], qty=2)
def build_s44_studs(size=None):
    return earring('s44-studs', lambda L: posy(L, mint=False, back=True), 'stud')


@set_piece('s44-drops', 'Garden Cocktail Drops', 'earrings', SET,
           'Drops (pair) on ear wires: a gem flower over a peach 6x4 radiant, finished with a neon aqua stone.',
           bom=BOM['drop'], qty=2)
def build_s44_drops(size=None):
    items = sym([('gem', 0, 6.4, 0, 'pink', 'yellow'),
                 ('fancy', 0, 0, 90, 'radiant', 6, 4, 'peach', 0.0),
                 ('rd', 0, -5.0, 0, 2.5, 'aqua')],
                [('leaf', 2.6, 2.6, -20, 3.0)])
    return earring('s44-drops', lambda L: arrange(L, items), 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s44-anklet', 'Garden Cocktail Anklet', 'anklet', SET,
           'Anklet station: a neon aqua stone between a pink and a lavender floret (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s44_anklet(size=None):
    items = [('flo', -4.3, 0, 0, 'pink', 's'), ('rd', 0, 0, 0, 2.5, 'aqua'), ('flo', 4.3, 0, 36, 'lavender', 's')]
    return station('s44-anklet', 'anklet', lambda L: arrange(L, items, web_r=0.55))


@set_piece('s44-tiara', 'Garden Cocktail Tiara', 'tiara', SET,
           'Flower-bed tiara: the XL peach radiant bouquet at the centre, 6x4 radiant bouquets either side, '
           'posies and pastel florets running down to the band.', bom=BOM['tiara'])
def build_s44_tiara(size=None):
    def lay(L):
        bouquet_xl(L, 0, 12.5)
        L.put(capsule_chain([[0, 1.0, 0.5], [0, 5.0, 0.5]], 0.6, 10))
        for sx in (-1, 1):
            bouquet_l(L, sx * 17.5, 8.6, rot=-sx * 8)
            L.put(capsule_chain([[sx * 17.5, 1.0, 0.5], [sx * 17.5, 4.0, 0.5]], 0.6, 10))
            posy(L, sx * 31.0, 6.4, 0 if sx > 0 else 180, 'lavender' if sx > 0 else 'pink', 'peach')
            L.put(capsule_chain([[sx * 31.0, 1.0, 0.5], [sx * 31.0, 4.0, 0.5]], 0.6, 10))
            for j, xx in enumerate((40.5, 47.5, 54.5, 61.0)):
                h = 5.2 - j * 0.6
                flo(L, sx * xx, h, RAINBOW[j + (0 if sx > 0 else 3)], 'm' if j < 2 else 's', rot=xx * 7, z=0.0)
                L.put(capsule_chain([[sx * xx, 1.0, 0.5], [sx * xx, h - 1.0, 0.5]], 0.55, 10))
            # a low garland wire linking the motifs so the crest is stiff
            L.put(capsule_chain([[sx * 4.0, 4.0, 0.5], [sx * 13.0, 4.2, 0.5], [sx * 26.0, 4.2, 0.5], [sx * 61.0, 3.0, 0.5]], 0.5, 10))
    return tiara('s44-tiara', lay)
