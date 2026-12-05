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
# clearance between the heart's girdle and the halo stones
HALO_OFF = dict(XL=0.6, L=0.6, M=0.6, S=0.6)
PT = 1.0  # plate thickness under every motif


def heart_stone_outline(s):
    """the heart-cut stone's outline in the local frame, point down (-y), as the seat draws it (rot -90)."""
    return sa.rotate(fancy_outline('heart', s, s), -90, origin=(0, 0))


def halo_heart_parts(size='M', color='pink', halo_color='white', gallery=True):
    """(metal, seats): heart stone in prongs inside a ring of bead-set stones; the rim scallops round each one."""
    s, d = HALO[size]
    o = heart_stone_outline(s)
    off = d / 2 + HALO_OFF[size]
    path = o.buffer(off + 0.5, join_style=1).buffer(-0.5, join_style=1)  # soften the notch a little only
    ring = path.exterior
    n = max(6, int(ring.length // (d + 0.42)))
    seats, discs, pts = [], [path], []
    for i in range(n):
        p = ring.interpolate(i * ring.length / n)
        if any(math.hypot(p.x - a, p.y - b) < d + 0.3 for a, b in pts):
            continue  # the two stones either side of the notch would crowd
        pts.append((p.x, p.y))
        seats.append(dict(kind='cup', d=d, pos=(p.x, p.y, PT - 0.02), color=halo_color))  # girdle flush: no proud post rim
        discs.append(p.buffer(d / 2 + 0.55, 24))
    base = so.unary_union(discs).buffer(0.02)
    # under-gallery: a rail beneath the halo that the bead-setting posts stand in, so the back reads as a basket
    gz = PT - 0.02 - (0.43 * d + 1.6)
    parts = [plate(base, PT, refine=None)]
    if gallery:
        # 1.9 mm wide so each bead post (0.75 mm radius, hanging ~1.1 mm under the plate) is fully embedded;
        # at 1.4 mm the posts poked out with 0.4 mm walls round the light holes and the small pieces failed thin
        parts.append(plate(ring.buffer(0.95, join_style=1), -gz + 0.05, z0=gz, refine=None))
    metal = union(parts)
    seats.append(dict(kind='prong', shape='heart', d=(s, s), pos=(0, 0, PT + 0.43 * s + 0.15), rot=-90, color=color))
    return metal, seats


def _xf(x, y, rot, px, py):
    c, s_ = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    return x + c * px - s_ * py, y + s_ * px + c * py


def halo_heart(L, size='M', x=0.0, y=0.0, rot=0.0, color='pink', gallery=True):
    """place a halo heart; where it meets another halo heart in the same layout the halos merge
    (no doubled stones, no halo stone under a neighbour's centre stone)."""
    m, seats = halo_heart_parts(size, color, gallery=gallery)
    s, d = HALO[size]
    if not hasattr(L, '_halo'):
        L._halo, L._keep = [], []
    keep_new = sa.translate(sa.rotate(heart_stone_outline(s).buffer(0.9), rot, origin=(0, 0)), x, y)
    # drop earlier halo stones that now sit under this heart's centre stone
    L.seats[:] = [q for q in L.seats if not (q.get('halo') and keep_new.contains(sg.Point(q['pos'][0], q['pos'][1])))]
    L._halo = [(a, b) for a, b in L._halo if not keep_new.contains(sg.Point(a, b))]
    out = []
    for q in seats:
        if q.get('shape'):
            out.append(q)
            continue
        gx, gy = _xf(x, y, rot, q['pos'][0], q['pos'][1])
        if any(math.hypot(gx - a, gy - b) < d + 0.3 for a, b in L._halo):
            continue
        if any(k.contains(sg.Point(gx, gy)) for k in L._keep):
            continue
        L._halo.append((gx, gy))
        out.append(dict(q, halo=True))
    L._keep.append(keep_new)
    L.put(m, out, x=x, y=y, rot=rot)


OPEN = dict(OL=(8.0, 0.55), OM=(6.4, 0.5), OS=(5.0, 0.45))  # width, wire radius (wire 0.9-1.1 mm across)


def open_heart_outline(w):
    """heart outline (point down) centred on its bounding box, notch softened so the wire bends cleanly."""
    h = heart(w)
    b = h.bounds
    h = sa.translate(h, -(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2)
    return h.buffer(0.3, join_style=1).buffer(-0.3, join_style=1)


def open_heart_parts(size='OM', stone=None, color='pink'):
    """(metal, seats): an open silver heart in round wire; `stone` = 'notch' or 'point' adds a 1.5 mm stone there."""
    w, r = OPEN[size]
    h = open_heart_outline(w)
    ext = h.exterior
    n = 44
    pts = [[ext.interpolate(i * ext.length / n).x, ext.interpolate(i * ext.length / n).y, r] for i in range(n)]
    metal = capsule_chain(pts, r, 12, closed=True)
    seats = []
    if stone:
        b = h.bounds
        if stone == 'notch':
            top = max(yy for xx, yy in h.exterior.coords if abs(xx) < 0.12 * w)
            sx, sy = 0.0, top
        else:
            sx, sy = 0.0, b[1] + 0.2
        metal = union([metal, M.cylinder(2 * r, 1.15, 1.15, 24).translate([sx, sy, 0])])
        seats.append(dict(kind='cup', d=1.5, pos=(sx, sy, 2 * r + 0.12), color=color))
    return metal, seats


def open_heart(L, size='OM', x=0.0, y=0.0, rot=0.0, stone=None, color='pink'):
    m, s = open_heart_parts(size, stone, color)
    L.put(m, s, x=x, y=y, rot=rot)


def open_half(size):
    """half the open heart's height (its extent along y, point down)."""
    b = open_heart_outline(OPEN[size][0]).bounds
    return (b[3] - b[1]) / 2 + OPEN[size][1]


def bead_stone(L, x, y, color='white', d=1.5, h=PT):
    """a single bead-set accent stone on a small round pad."""
    L.put(M.cylinder(h, d / 2 + 0.6, d / 2 + 0.6, 24), [dict(kind='cup', d=d, pos=(0, 0, h + 0.12), color=color)], x=x, y=y)


# ------------------------------------------------------------------ rings (6)

@set_piece('s03-ring-statement', 'Heart Halo Statement Ring', 'ring', SET,
           'A 6 mm pink heart in a scalloped halo of white stones, with an open silver heart on each shoulder.')
def build_s03_ring_statement(size=6.0):
    def lay(L):
        halo_heart(L, 'L', 0, 0.3)
        open_heart(L, 'OS', 7.6, -0.2, 90)
        open_heart(L, 'OS', -7.6, -0.2, -90)
    return ring('s03-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s03-ring-trio', 'Heart Halo Trio Ring', 'ring', SET,
           'Three hearts, a 5 mm pink between two 4 mm blush, sharing one merged scalloped halo.')
def build_s03_ring_trio(size=6.0):
    def lay(L):
        halo_heart(L, 'M', 0, 0.3)
        halo_heart(L, 'S', -6.4, -0.6, 16, 'blush')
        halo_heart(L, 'S', 6.4, -0.6, -16, 'blush')
    return ring('s03-ring-trio', lay, size, 'split', gap_top=4.0)


@set_piece('s03-ring-open-hearts', 'Open Hearts Half-Eternity Band', 'ring', SET,
           'Half band of open silver hearts laid end to end, a pink or white stone between each.')
def build_s03_ring_open_hearts(size=6.0):
    def lay(L):
        pitch = 2 * open_half('OS') + 1.5
        for i in range(-2, 3):
            open_heart(L, 'OS', i * pitch, 0, 90)
        for i in range(-3, 3):
            bead_stone(L, (i + 0.5) * pitch, 0, 'pink' if i in (-1, 0) else 'white', h=0.9)
    return ring('s03-ring-open-hearts', lay, size, 'slim', w_top=2.0)


@set_piece('s03-ring-stacker', 'Little Open Heart Stacker', 'ring', SET,
           'Dainty band with one small open silver heart and a pink stone in its notch.')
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
        # turned to lie along the band with its point (and stone) toward the halo heart, not standing out to the side
        m, s = open_heart_parts('OM', 'point', 'pink')
        return m.rotate([0, 0, -90]), [dict(q, pos=_xf(0, 0, -90, q['pos'][0], q['pos'][1]) + (q['pos'][2],)) for q in s]
    return bypass('s03-ring-bypass', size, end_a, end_b, leaves=False, color='white')


@set_piece('s03-ring-toi-et-moi', 'Heart Halo Toi et Moi', 'ring', SET,
           'Two hearts, pink and blush, leaning together inside one merged halo, on a split shank.')
def build_s03_ring_toi_et_moi(size=6.0):
    def lay(L):
        halo_heart(L, 'M', -3.9, 1.0, 24, 'pink')
        halo_heart(L, 'M', 3.9, -1.0, -24, 'blush')
    return ring('s03-ring-toi-et-moi', lay, size, 'split', gap_top=4.0)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s03-cuff', 'Heart Halo Cuff', 'bracelet', SET,
           'Cuff with a haloed 6 mm pink heart at the centre and open silver hearts with stones running out to each end.')
def build_s03_cuff(size=None):
    def lay(L):
        halo_heart(L, 'L', 0, 0.3)
        for sgn in (-1, 1):
            x = 6.6
            for i, sz in enumerate(['OM', 'OM', 'OS']):
                hh = open_half(sz)
                bead_stone(L, sgn * (x + 0.4), 0, 'blush' if i == 1 else 'white')
                x += 1.6 + hh
                open_heart(L, sz, sgn * x, 0, sgn * 90)
                x += hh + 0.3
    return cuff('s03-cuff', lay, w=4.0, t=1.7)


@set_piece('s03-bangle', 'Heart Halo Bangle', 'bracelet', SET,
           'Slim closed bangle with six small haloed hearts and six open silver hearts spaced round it.')
def build_s03_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(12):
            x = (i * 2 * math.pi * R / 12 + math.pi * R) % (2 * math.pi * R) - math.pi * R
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
           'A haloed pink heart between two open silver hearts, on a 16 in chain (stations at each end).',
           bom=BOM['necklace16'])
def build_s03_station_necklace(size=None):
    def lay(L):
        halo_heart(L, 'M')
        hx = 4.6 + open_half('OS')
        open_heart(L, 'OS', -hx, 0.3, -90)
        open_heart(L, 'OS', hx, 0.3, 90)
    return station('s03-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s03-studs', 'Heart Halo Studs', 'earrings', SET, 'Small haloed pink heart studs (pair).',
           bom=BOM['stud'], qty=2)
def build_s03_studs(size=None):
    return earring('s03-studs', lambda L: halo_heart(L, 'S'), 'stud')


@set_piece('s03-drops', 'Heart Halo Drops', 'earrings', SET,
           'A small open silver heart above a haloed pink heart (pair), on ear wires.', bom=BOM['drop'], qty=2)
def build_s03_drops(size=None):
    def lay(L):
        halo_heart(L, 'M', 0, 0)
        top = union(L.parts).bounding_box()[4]
        open_heart(L, 'OS', 0, top + open_half('OS') - 0.9, 0)
    return earring('s03-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s03-anklet', 'Linked Hearts Anklet', 'anklet', SET,
           'Anklet chain with a station of two linked open hearts and a pink stone where they cross (9 in chain).',
           bom=BOM['anklet'])
def build_s03_anklet(size=None):
    def lay(L):
        open_heart(L, 'OM', -2.3, 0, 10)
        open_heart(L, 'OM', 2.3, 0, -10)
        bead_stone(L, 0, 2.0, 'pink', h=1.0)
    return station('s03-anklet', 'anklet', lay)


@set_piece('s03-tiara', 'Heart Halo Tiara', 'tiara', SET,
           'Haloed pink hearts rising to an 8 mm centre heart, with open silver hearts out to the sides, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s03_tiara(size=None):
    def lay(L):
        spec = [(0, 'XL', 15.5), (12.5, 'L', 12.0), (24, 'M', 9.2), (34, 'S', 7.2),
                (43, 'OM', 6.6), (51, 'OS', 5.4), (58, 'OS', 4.6)]
        sides = []
        for ax, s, h in spec:
            for x in ((0,) if ax == 0 else (-ax, ax)):
                if s.startswith('O'):
                    open_heart(L, s, x, h, 0)
                    hh = open_half(s)
                    hw = OPEN[s][0] / 2 + OPEN[s][1] - 0.4
                else:
                    halo_heart(L, s, x, h, 0, 'pink' if s in ('XL', 'L') else 'blush')
                    hh = HALO[s][0] / 2 + 1.0
                    hw = HALO[s][0] / 2 + HALO[s][1] + 0.7
                sides.append((x, h + 0.6, hw))
                # stem from the rail into the bottom of the motif
                L.put(capsule_chain([[x, 1.0, 0.5], [x, h - hh + 0.6, 0.5]], 0.55, 10))
        # swags: a fine wire garland drooping from each heart to the next, so the front reads as one piece
        sides.sort()
        for (x1, y1, w1), (x2, y2, w2) in zip(sides, sides[1:]):
            a, b = (x1 + w1, y1), (x2 - w2, y2)
            c = ((a[0] + b[0]) / 2, min(a[1], b[1]) - 2.2)
            pts = [[(1 - u) ** 2 * a[0] + 2 * u * (1 - u) * c[0] + u * u * b[0],
                    (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * c[1] + u * u * b[1], 0.5] for u in np.linspace(0, 1, 14)]
            L.put(capsule_chain(pts, 0.5, 10))
        # little white stones on the rail between the motifs
        for ax in (6.2, 18.2, 29, 38.5, 47, 54.5):
            for x in (-ax, ax):
                bead_stone(L, x, 1.2, 'white', h=1.4)
    return tiara('s03-tiara', lay)
