"""Set s02, "Jewel-wing Butterfly".

Theme: butterflies whose wings ARE fancy-cut stones: pink pear upper wings, lavender pear / marquise
lower wings, a white marquise or round-row body, every wing held on a milgrain-edged plate, and two
curled antennae. One motif at a ladder of scales so every piece reads as the same flight:
  XL  pear 8x5 upper, pear 6x4 lower, marquise 6x3 body    (pendant, tiara centre)
  L   pear 7x5 upper, pear 5x3 lower, marquise 5x2.5 body  (statement ring, cuff centre, drops, tiara)
  M   pear 6x4 upper, marquise 4x2 lower, 1.8+1.5 body     (toi et moi, studs, stations, cuff)
  S   pear 5x3 upper, round 2.5 lower, 1.5 body              (stacker, bangle, anklet)
  T   marquise 4x2 upper, round 2.5 lower, 1.5 body           (studs: kept under ~1.2 g each)
  XS  marquise 4x2 wings only, 1.5 body                    (half-eternity, accents)
Every stone is a stocked size and colour. Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of
earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's02'
THEME = 'Jewel-wing Butterfly'
PLATE_T = 0.95

# up / lo: (shape, l, w) or ('round', d) or None; body: ('marquise', l, w) or ('rounds', [d...])
SCALE = dict(
    XL=dict(up=('pear', 8, 5), lo=('pear', 6, 4), body=('marquise', 6, 3), ua=26, la=-44, gap=0.55,
            rim=0.75, ant=4.4, curl=1.0, wire=0.46, mil=0.38),
    L=dict(up=('pear', 7, 5), lo=('pear', 5, 3), body=('marquise', 5, 2.5), ua=26, la=-44, gap=0.5,
           rim=0.7, ant=3.8, curl=0.9, wire=0.45, mil=0.37),
    M=dict(up=('pear', 6, 4), lo=('marquise', 4, 2), body=('rounds', [1.8, 1.5]), ua=24, la=-46, gap=0.45,
           rim=0.65, ant=3.0, curl=0.8, wire=0.43, mil=0.36),
    S=dict(up=('pear', 5, 3), lo=('round', 2.5), body=('rounds', [1.5]), ua=24, la=-48, gap=0.45,
           rim=0.6, ant=2.4, curl=0.7, wire=0.42, mil=0.35),
    T=dict(up=('marquise', 4, 2), lo=('round', 2.5), body=('rounds', [1.5]), ua=24, la=-44, gap=0.4,
           rim=0.55, ant=2.0, curl=0.6, wire=0.42, mil=0.33),
    XS=dict(up=('marquise', 4, 2), lo=None, body=('rounds', [1.5]), ua=20, la=0, gap=0.4,
            rim=0.55, ant=1.8, curl=0.0, wire=0.42, mil=0.0),
)


def _outline(spec):
    if spec[0] == 'round':
        return sg.Point(0, 0).buffer(spec[1] / 2, 48)
    return fancy_outline(spec[0], spec[1], spec[2])


def _pad(spec, x, y, rot, depth=1.0):
    """solid collar under a stone's head. The stock head's base ring hangs ~0.7-0.9 mm below a 0.95 mm
    plate and, once the light hole is cut, is a thin tube (12% thin surface on flat pieces). This pad
    fills round it so the back is a sound ~0.9 mm wall."""
    if spec[0] == 'round':
        d = spec[1]
        r = 0.32 * d + 0.8 * prong_radius(d) + 0.5 if d >= SMALL_STONE else 0.3 * d + 0.75
        g = sg.Point(0, 0).buffer(r, 32)
    else:
        m = min(spec[1], spec[2])
        g = sa.scale(fancy_outline(spec[0], spec[1], spec[2]), 0.45, 0.45, origin=(0, 0)).buffer(prong_radius(m) + 0.5)
    g = sa.translate(sa.rotate(g, rot, origin=(0, 0)), x, y)
    return plate(g, 0.25 + depth, -depth, refine=None)


def _seat(spec, x, y, rot, color):
    if spec[0] == 'round':
        d = spec[1]
        return dict(kind='prong4', d=d, pos=(x, y, PLATE_T + fz(d) - 0.2), color=color)
    sh, l_, w_ = spec
    return dict(kind='prong', shape=sh, d=(l_, w_), pos=(x, y, PLATE_T + fz(w_)), rot=rot, color=color)


def _antenna(sgn, head_y, length, curl, wire):
    """stalk rising up and out from the head, ending in an outward curl (or a ball when curl == 0)."""
    pts, x, y = [], sgn * 0.35, head_y
    th = math.radians(78)
    n1 = 9
    ds = length / n1
    for i in range(n1 + 1):
        pts.append([x, y, 0.5])
        th_i = th - math.radians(22) * i / n1
        x += sgn * ds * math.cos(th_i); y += ds * math.sin(th_i)
    parts = [capsule_chain(pts[:-1], wire, 10)]
    end = pts[-2]
    if curl > 0:
        # outward curl: turn clockwise (right antenna) / anticlockwise (left) through ~250 deg
        th_e = math.radians(56)
        cx = end[0] + sgn * curl * math.sin(th_e)
        cy = end[1] - curl * math.cos(th_e)
        a0 = math.atan2(end[1] - cy, sgn * (end[0] - cx))
        cp = []
        for k in range(12):
            a = a0 - math.radians(250) * k / 11
            cp.append([cx + sgn * curl * math.cos(a), cy + curl * math.sin(a), 0.5])
        parts.append(capsule_chain(cp, wire, 10))
        parts.append(M.sphere(wire + 0.12, 14).translate(cp[-1]))
    else:
        parts.append(M.sphere(wire + 0.2, 14).translate(end))
    return union(parts)


def jwing(size='M', colors=('pink', 'lavender'), body_color='white', milgrain=True, pad_depth=1.0):
    """One jewel-wing butterfly, head toward +y, centred on the body. Returns (metal, seats)."""
    S = SCALE[size]
    body = S['body']
    if body[0] == 'marquise':
        bw, bl = body[2], body[1]
    else:
        bw, bl = max(body[1]), sum(body[1]) + 0.35 * (len(body[1]) - 1)
    seats, shapes, pads = [], [], []
    # body
    if body[0] == 'marquise':
        seats.append(dict(kind='prong', shape='marquise', d=(body[1], body[2]), pos=(0, -0.2, PLATE_T + fz(body[2]) - 0.2),
                          rot=90, color=body_color))
        pads.append(_pad(('marquise', body[1], body[2]), 0, -0.2, 90, pad_depth))
        shapes.append(sa.translate(sa.rotate(fancy_outline('marquise', body[1], body[2]), 90, origin=(0, 0)), 0, -0.2))
        top = -0.2 + body[1] / 2
    else:
        y = bl / 2 - body[1][0] / 2
        for d in body[1]:
            seats.append(dict(kind='prong4', d=d, pos=(0, y, PLATE_T + fz(d) - 0.2), color=body_color))
            pads.append(_pad(('round', d), 0, y, 0, pad_depth))
            shapes.append(sg.Point(0, y).buffer(d / 2, 32))
            y -= d + 0.35 if d is not body[1][-1] else 0
        top = bl / 2
        shapes.append(sg.box(-0.5, -bl / 2 - 0.6, 0.5, bl / 2))       # tail
    # wings: pear / marquise points aim at the body; tip clears the body by `gap`
    for side in (1, -1):
        for spec, ang, col in ((S['up'], S['ua'], colors[0]), (S['lo'], S['la'], colors[1])):
            if spec is None:
                continue
            l_ = spec[1]
            a = math.radians(ang)
            dist = l_ / 2 + (bw / 2 + S['gap']) / math.cos(a)
            px, py = side * dist * math.cos(a), dist * math.sin(a)
            rot = math.degrees(math.atan2(py, px)) + (180 if spec[0] == 'pear' else 0)
            seats.append(_seat(spec, px, py, rot, col))
            pads.append(_pad(spec, px, py, rot, pad_depth))
            shapes.append(sa.translate(sa.rotate(_outline(spec), rot, origin=(0, 0)), px, py))
    wing_plate = so.unary_union([s.buffer(S['rim'], 32) for s in shapes]).buffer(0.6).buffer(-0.6)
    if wing_plate.geom_type != 'Polygon':
        wing_plate = max(wing_plate.geoms, key=lambda g: g.area)
    metal = [plate(wing_plate, PLATE_T, refine=None)] + pads
    # milgrain: a row of grains just inside the plate edge
    if milgrain and S['mil']:
        r = S['mil']
        ring = wing_plate.buffer(-(r + 0.08)).exterior
        n = int(ring.length / (2 * r + 0.08))
        for i in range(n):
            q = ring.interpolate(i / n, normalized=True)
            metal.append(M.sphere(r, 10).scale([1, 1, 0.85]).translate([q.x, q.y, PLATE_T - 0.05]))
    # head + curled antennae
    head_y = top + 0.55
    hr = 0.75 if size in ('S', 'XS') else 0.9
    metal.append(M.sphere(hr, 18).scale([1, 1, 0.8]).translate([0, head_y, PLATE_T * 0.5 + 0.15]))
    metal.append(M.cylinder(PLATE_T, hr, hr, 24).translate([0, head_y, 0]))
    for sgn in (-1, 1):
        metal.append(_antenna(sgn, head_y, S['ant'], S['curl'], S['wire']))
    return union(metal), seats


def fly(L, size='M', x=0.0, y=0.0, rot=0.0, colors=('pink', 'lavender'), body_color='white', milgrain=True,
        pad_depth=1.0):
    m, s = jwing(size, colors, body_color, milgrain, pad_depth)
    L.put(m, s, x=x, y=y, rot=rot)


def gem(L, d, x, y, color='pink'):
    """a lone round accent on its own little plate (bead set below 2.3 mm)."""
    L.put(M.cylinder(PLATE_T, d / 2 + 0.35, d / 2 + 0.35, 24), x=x, y=y)
    L.seat('prong4', d, x, y, PLATE_T + fz(d) - 0.2, color)
    L.put(_pad(('round', d), x, y, 0))


# ------------------------------------------------------------------ rings (6)

@set_piece('s02-ring-statement', 'Jewel-wing Statement Ring', 'ring', SET,
           'One large butterfly: pink 7x5 pear upper wings, lavender 5x3 pear lower wings, white marquise body, '
           'milgrain wing plates and curled antennae.')
def build_s02_ring_statement(size=6.0):
    return ring('s02-ring-statement', lambda L: fly(L, 'L', 0, -0.6), size, 'taper', w_top=3.2, t_top=1.8)


@set_piece('s02-ring-toi-et-moi', 'Jewel-wing Toi et Moi', 'ring', SET,
           'Two butterflies side by side, one pink-and-lavender, one lavender-and-pink, on a split shank.')
def build_s02_ring_toi_et_moi(size=6.0):
    def lay(L):
        fly(L, 'M', -6.2, 0.5, 10, ('pink', 'lavender'))
        fly(L, 'M', 6.2, -0.5, -10, ('lavender', 'pink'))
    return ring('s02-ring-toi-et-moi', lay, size, 'split', gap_top=4.6)


@set_piece('s02-ring-half-eternity', 'Jewel-wing Half-eternity Band', 'ring', SET,
           'Seven little marquise-wing butterflies flying in a row over the top half of the band.')
def build_s02_ring_half_eternity(size=6.0):
    def lay(L):
        for i in range(7):
            fly(L, 'XS', (i - 3) * 4.3, 0, -90, ('pink', 'pink') if i % 2 == 0 else ('lavender', 'lavender'))
    return ring('s02-ring-half-eternity', lay, size, 'slim', w_top=2.2, w_bot=1.8)


@set_piece('s02-ring-stacker', 'Jewel-wing Stacker', 'ring', SET,
           'Dainty band with one small butterfly: 5x3 pink pear wings, 2.5 mm lavender lower wings.')
def build_s02_ring_stacker(size=6.0):
    return ring('s02-ring-stacker', lambda L: fly(L, 'S', 0, -0.3), size, 'slim', w_bot=1.6, w_top=1.9, t_bot=1.4, t_top=1.5)


@set_piece('s02-ring-bypass', 'Jewel-wing Bypass Ring', 'ring', SET,
           'Open bypass wire with a butterfly on each end, a medium one chasing a small one.')
def build_s02_ring_bypass(size=6.0):
    def end_a():
        return jwing('M', ('pink', 'lavender'))
    def end_b():
        m, s = jwing('S', ('lavender', 'pink'))
        L = Layout(); L.put(m, s, rot=-25); return union(L.parts), L.seats
    return bypass('s02-ring-bypass', size, end_a, end_b, leaves=False, y_sep=3.4, overlap_deg=44)


@set_piece('s02-ring-flight', 'Jewel-wing Flight Ring', 'ring', SET,
           'A small butterfly leading a chevron trail of graduated pink and lavender rounds across the band.')
def build_s02_ring_flight(size=6.0):
    def lay(L):
        fly(L, 'S', 0, 0.9)
        trail = []
        for sgn in (-1, 1):
            for i, d in enumerate([2.0, 1.8, 1.5, 1.5]):
                x = sgn * (4.6 + i * 2.25)
                y = -0.9 - 0.55 * i
                gem(L, d, x, y, 'pink' if i % 2 == 0 else 'lavender')
                trail.append((x, y))
        for sgn in (-1, 1):
            pts = [(sgn * 2.6, -0.4)] + [p for p in trail if p[0] * sgn > 0]
            L.put(plate(sg.LineString(pts).buffer(0.55), PLATE_T * 0.8, refine=None))
    return ring('s02-ring-flight', lay, size, 'slim', w_top=2.0)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s02-cuff', 'Jewel-wing Cuff', 'bracelet', SET,
           'Cuff with a flight of five butterflies across the top, large in the centre, graduating out.')
def build_s02_cuff(size=None):
    def lay(L):
        fly(L, 'L', 0, 0)
        fly(L, 'M', -15.5, 0.4, 14, ('lavender', 'pink'))
        fly(L, 'M', 15.5, 0.4, -14, ('lavender', 'pink'))
        fly(L, 'S', -27.5, -0.2, 22)
        fly(L, 'S', 27.5, -0.2, -22)
    return cuff('s02-cuff', lay, w=4.0, t=1.7)


@set_piece('s02-bangle', 'Jewel-wing Bangle', 'bracelet', SET,
           'Slim closed bangle (64 mm, slips over the hand) with six small butterflies flying round it.')
def build_s02_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n = 6
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            fly(L, 'S', x, 0, -90, ('pink', 'lavender') if i % 2 else ('lavender', 'pink'))
    return bangle('s02-bangle', lay, w=2.6, t=1.6)


@set_piece('s02-chain-bracelet', 'Jewel-wing Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one butterfly station (one casting on a 7 in chain).', bom=BOM['chain_bracelet'])
def build_s02_chain_bracelet(size=None):
    return station('s02-chain-bracelet', 'bracelet', lambda L: fly(L, 'M', 0, -0.8))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s02-pendant', 'Jewel-wing Pendant', 'necklace', SET,
           'The largest butterfly: 8x5 pink pear and 6x4 lavender pear wings, marquise body, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s02_pendant(size=None):
    return pendant('s02-pendant', lambda L: fly(L, 'XL'))


@set_piece('s02-station-necklace', 'Jewel-wing Station Necklace', 'necklace', SET,
           'A medium butterfly between two little marquise-wing ones, as a bar on a 16 in chain.', bom=BOM['necklace16'])
def build_s02_station_necklace(size=None):
    def lay(L):
        fly(L, 'M', 0, 0)
        fly(L, 'XS', -8.6, -0.8, 20, ('lavender', 'lavender'))
        fly(L, 'XS', 8.6, -0.8, -20, ('lavender', 'lavender'))
        L.put(plate(sg.box(-8.6, -1.6, 8.6, -0.6), PLATE_T * 0.8, refine=None))
    return station('s02-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s02-studs', 'Jewel-wing Studs', 'earrings', SET, 'Little butterfly studs (pair): pink 4x2 marquise upper wings, lavender 2.5 mm lower wings.',
           bom=BOM['stud'], qty=2)
def build_s02_studs(size=None):
    return earring('s02-studs', lambda L: fly(L, 'T', pad_depth=0.6), 'stud')


@set_piece('s02-drops', 'Jewel-wing Drops', 'earrings', SET,
           'Butterflies on ear wires (pair), each with a lavender pear dewdrop hanging beneath.', bom=BOM['drop'], qty=2)
def build_s02_drops(size=None):
    def lay(L):
        fly(L, 'S', 0, 0, pad_depth=0.7)
        L.put(plate(sg.box(-0.5, -5.4, 0.5, -1.6), PLATE_T, refine=None))
        L.put(plate(fancy_outline('pear', 5, 3).buffer(0.55), PLATE_T, refine=None), rot=-90, y=-7.4)
        L.seats.append(_seat(('pear', 5, 3), 0, -7.4, 90, 'lavender'))
        L.put(_pad(('pear', 5, 3), 0, -7.4, 90, 0.7))
    return earring('s02-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s02-anklet', 'Jewel-wing Anklet', 'anklet', SET,
           'Anklet chain with one small butterfly station (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s02_anklet(size=None):
    return station('s02-anklet', 'anklet', lambda L: fly(L, 'S', 0, -0.6, 0, ('pink', 'lavender')))


@set_piece('s02-tiara', 'Jewel-wing Tiara', 'tiara', SET,
           'A flight of butterflies rising to a large centre butterfly, on wire stems, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s02_tiara(size=None):
    def lay(L):
        spots = [(0, 'XL', 13.0), (-17, 'L', 9.5), (17, 'L', 9.5), (-32, 'M', 7.0), (32, 'M', 7.0),
                 (-45, 'S', 5.2), (45, 'S', 5.2), (-56, 'XS', 4.0), (56, 'XS', 4.0)]
        for x, s, h in spots:
            tilt = -x * 0.35
            cols = ('pink', 'lavender') if s in ('XL', 'L', 'S') else ('lavender', 'pink')
            fly(L, s, x, h, tilt, cols, pad_depth=0.6)
            L.put(capsule_chain([[x, 1.0, 0.5], [x, h - 1.5, 0.5]], 0.55, 10))
        # little round 'dew' stones on short stems between the butterflies
        for x, h in [(-25, 5.0), (25, 5.0), (-39, 4.0), (39, 4.0), (-9, 4.2), (9, 4.2)]:
            gem(L, 2.0, x, h, 'pink')
            L.put(capsule_chain([[x, 1.0, 0.5], [x, h - 0.6, 0.5]], 0.5, 10))
    return tiara('s02-tiara', lay)
