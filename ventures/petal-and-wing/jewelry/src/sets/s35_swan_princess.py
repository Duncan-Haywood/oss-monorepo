"""Set s35, "Swan Princess": crowned swans gliding on gentle ripples.

Motif: a swan in profile cut from one plate: a round breast and an upswept tail, an S-curved neck,
a small head and beak, and a tiny three-point crown on the head with pearl-bead tips (a blush stone on
the centre point at the larger sizes). The folded wing is a white pear stone set point-back into the
body; at the smallest size it is a raised scalloped wing in polished metal. Gentle water-ripple wires
run under the swans and along the shanks; pearl-white and blush stones throughout. Two swans facing
each other make a heart with their necks (toi et moi, pendant, tiara centre).
Scale ladder (same swan, smaller wing stone):
  XL  length 15 mm, white pear 8x5 wing, 2 mm blush crown stone   (largest; spare scale)
  L   length 12 mm, white pear 6x4 wing, 1.5 mm blush crown stone (statement, cuff and tiara centre)
  M   length 9 mm,  white pear 5x3 wing, 1.5 mm blush crown stone (pendant, cuff, drops, stations)
  S   length 8 mm,  raised metal wing, pearl-tipped crown        (stacker, kiss ring, studs, anklet)
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's35'
THEME = 'Swan Princess'
PT = 0.95  # plate thickness
SWAN = dict(XL=dict(len=15.0, wing=('pear', 8, 5), crown=2.0),
            L=dict(len=12.0, wing=('pear', 6, 4), crown=1.5),
            M=dict(len=9.0, wing=('pear', 5, 3), crown=1.5),
            S=dict(len=8.0, wing=None, crown=None))


def _ell(cx, cy, a, b, n=72):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return sg.Polygon(np.stack([cx + a * np.cos(t), cy + b * np.sin(t)], 1))


def _stroke(pts, w0, w1):
    """a tapered stroke (width w0 at the start to w1 at the end) along a polyline."""
    pts = np.asarray(pts, float)
    segs = []
    for i in range(len(pts) - 1):
        u0, u1 = i / (len(pts) - 1), (i + 1) / (len(pts) - 1)
        a = sg.Point(*pts[i]).buffer((w0 + (w1 - w0) * u0) / 2, 24)
        b = sg.Point(*pts[i + 1]).buffer((w0 + (w1 - w0) * u1) / 2, 24)
        segs.append(a.union(b).convex_hull)
    return so.unary_union(segs)


def _smooth(pts, n=40):
    """Catmull-Rom through control points."""
    P = np.asarray(pts, float)
    P = np.vstack([P[0], P, P[-1]])
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for t in np.linspace(0, 1, n // (len(P) - 3) + 2)[:-1]:
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-2])
    return np.array(out)


def swan_parts(size='M', wing=True, crown_stone=True, wing_color='white', crown_color='blush', crown_d=None):
    """One swan facing +x, body centred near the origin, waterline at y=0.
    Returns (metal, seats, info) with info = dict(head=(x, y), top=y, shape=outline)."""
    c = SWAN[size]
    s = c['len'] / 10.0
    P = lambda x, y: (x * s, y * s)
    nw = lambda w: max(1.0, w * s)
    body = _ell(*P(-0.5, 1.6), 4.0 * s, 1.6 * s)
    body = body.intersection(sg.box(-9 * s, 0.3 * s, 9 * s, 9 * s)).buffer(0.3 * s).buffer(-0.3 * s)
    tail = sg.Polygon([P(-3.2, 1.3), P(-5.1, 3.6), P(-4.6, 2.2), P(-2.4, 3.0)]).buffer(0.25 * s)
    neck_c = _smooth([P(2.7, 2.2), P(3.6, 3.3), P(3.5, 4.7), P(2.7, 5.9), P(2.45, 7.0), P(2.9, 7.85)], 48)
    neck = _stroke(neck_c, nw(1.25), nw(0.85))
    hr = max(0.62, 0.58 * s)
    hx, hy = P(3.25, 7.95)
    head = sg.Point(hx, hy).buffer(hr, 32)
    beak = sg.Polygon([(hx + 0.35 * hr, hy + 0.55 * hr), (hx + 1.35 * s + 0.15, hy - 0.45 * s),
                       (hx + 0.5 * hr, hy - 0.45 * hr)]).buffer(0.28)
    # crown on the head: a band and three points
    cw, ch = max(2.1, 1.9 * s), max(1.6, 1.55 * s)
    cb = hy + hr - 0.3
    cx0 = hx - 0.15 * s
    crown = [sg.box(cx0 - cw / 2, cb, cx0 + cw / 2, cb + 0.45 * ch).buffer(0.12)]
    tips = []
    for k, dx in enumerate((-cw / 2 + 0.4, 0.0, cw / 2 - 0.4)):
        ty = cb + ch * (1.0 if k == 1 else 0.8)
        crown.append(sg.Polygon([(cx0 + dx - 0.5, cb + 0.3), (cx0 + dx, ty), (cx0 + dx + 0.5, cb + 0.3)]))
        tips.append((cx0 + dx, ty))
    shape = so.unary_union([body, tail, neck, head, beak] + crown).buffer(0.25).buffer(-0.25)
    metal = [plate(shape, PT, refine=None)]
    seats = []
    # crown tips: pearl beads, or a blush stone on the centre point
    for k, (tx, ty) in enumerate(tips):
        if k == 1 and crown_stone and (crown_d or c['crown']):
            d = crown_d or c['crown']
            metal.append(plate(sg.Point(tx, ty).buffer(d / 2 + 0.4, 32), PT, refine=None))
            seats.append(dict(kind='bezel', d=d, pos=(tx, ty, PT + 0.25), color=crown_color))
        else:
            metal.append(M.sphere(0.58 if k == 1 else 0.52, 16).translate([tx, ty, PT * 0.5]))
    # folded wing, raised over the back
    if wing and c['wing']:
        sh, l, w = c['wing']
        wx, wy = P(-0.7, 2.45)
        if w >= 4:  # bezel wall 0.6 mm from 4 mm wide; smaller pears go in prongs (a 0.5 mm wall casts thin)
            seats.append(dict(kind='bezel', shape=sh, d=(l, w), pos=(wx, wy, PT + 0.22 * w + 0.2), rot=168,
                              color=wing_color))
        else:
            seats.append(dict(kind='prong', shape=sh, d=(l, w), pos=(wx, wy, PT + 0.45 + fz(w) - 0.2), rot=168,
                              color=wing_color))
        pad = sa.translate(sa.rotate(fancy_outline(sh, l, w), 168, origin=(0, 0)), wx, wy)
        metal.append(plate(pad.buffer(0.55), PT + 0.45, 0.0, refine=None))  # raised wing step round the bezel
    else:
        # raised scalloped wing in metal (feathers as overlapping lobes)
        lobes = [sg.Point(*P(1.2 - 1.3 * i, 1.9 + 0.3 * i)).buffer((1.05 - 0.1 * i) * s, 24) for i in range(4)]
        wing_shape = so.unary_union(lobes).intersection(body.union(tail).buffer(-0.45))
        metal.append(plate(wing_shape, 0.5, PT - 0.05, refine=None))
    m = union(metal)
    return m, seats, dict(head=(hx, hy), top=shape.bounds[3] + 0.4, shape=shape)


def put_swan(L, size='M', x=0.0, y=0.0, rot=0.0, face=1, **kw):
    """place a swan (face=1 faces +x, -1 faces -x) with its waterline centre at (x, y)."""
    m, seats, info = swan_parts(size, **kw)
    if face < 0:
        m = m.mirror([1, 0, 0])
        seats = [dict(q, pos=(-q['pos'][0], q['pos'][1], q['pos'][2]), rot=180 - q.get('rot', 0.0)) for q in seats]
    L.put(m, seats, x=x, y=y, rot=rot)
    return info


def ripple(L, x0, x1, y=0.0, amp=0.35, waves=3, r=0.45, z=0.5):
    """a gentle water-ripple wire from x0 to x1."""
    xs = np.linspace(x0, x1, max(12, int(abs(x1 - x0) * 3)))
    pts = [[x, y + amp * math.sin((x - x0) / (x1 - x0) * waves * 2 * math.pi), z] for x in xs]
    L.put(capsule_chain(pts, r, 10))


# ------------------------------------------------------------------ rings (6)

@set_piece('s35-ring-statement', 'Swan Princess Statement Ring', 'ring', SET,
           'A crowned swan whose folded wing is a 6x4 white pear, a blush stone in her crown, on ripples.')
def build_s35_ring_statement(size=6.0):
    def lay(L):
        put_swan(L, 'L', -0.4, -5.6, rot=0)
        ripple(L, -6.0, 6.0, -5.4, 0.3, 3)
    return ring('s35-ring-statement', lay, size, 'taper', w_top=3.0)


def swan_kiss(L, size='S', x=0.0, y=0.0, gem=2.5, gem_color='blush', ripples=True, **kw):
    """two swans facing each other, beaks just touching a round stone held between them."""
    s = SWAN[size]['len'] / 10.0
    beak = 3.25 * s + 1.35 * s + 0.4
    hd = gem[1] if isinstance(gem, tuple) else None  # ('heart', d): a heart stone, point down
    pad = (hd / 2 + 0.5) if hd else gem / 2 + (0.45 if gem < 2.3 else 0.5)
    off = beak + pad - 0.45
    info = put_swan(L, size, x - off, y, face=1, **kw)
    put_swan(L, size, x + off, y, face=-1, **kw)
    hx, hy = info['head']
    by = y + hy - 0.3 * s
    if hd:
        by -= 0.15 * hd
        L.put(plate(sa.translate(sa.rotate(fancy_outline('heart', hd, hd), -90, origin=(0, 0)), x, by).buffer(0.5),
                    PT, refine=None))
        L.seats.append(dict(kind='prong', shape='heart', d=(hd, hd), pos=(x, by, PT + fz(hd)), rot=-90, color=gem_color))
    elif gem < 2.3:
        L.put(plate(sg.Point(x, by).buffer(pad, 40), PT, refine=None))
        L.seat('bezel', gem, x, by, PT + 0.25, gem_color)
    else:
        L.put(plate(sg.Point(x, by).buffer(pad, 40), PT, refine=None))
        L.seat('prong4', gem, x, by, PT + 0.43 * gem + 0.45, gem_color)
    info = dict(info, gem_y=by, gem_r=pad)
    if ripples:
        w = off + 4.6 * s
        ripple(L, x - w, x + w, y + 0.25, 0.25 * s + 0.1, 4)
    return info


def centred_swan(size, face=1, rip=True, **kw):
    """(metal, seats) of a swan centred on the origin (for bypass ends)."""
    L = Layout()
    info = put_swan(L, size, 0, 0, face=face, **kw)
    if rip:
        s = SWAN[size]['len'] / 10.0
        ripple(L, -4.6 * s, 4.2 * s, 0.25, 0.25 * s + 0.1, 2)
    m = union(L.parts)
    b = m.bounding_box()
    cx, cy = (b[0] + b[3]) / 2, (b[1] + b[4]) / 2
    seats = [dict(q, pos=(q['pos'][0] - cx, q['pos'][1] - cy, q['pos'][2])) for q in L.seats]
    return m.translate([-cx, -cy, 0]), seats


@set_piece('s35-ring-kiss', 'Swan Kiss Toi et Moi Ring', 'ring', SET,
           'Two little crowned swans meet beak to beak over a blush stone, their necks framing a heart, on a ripple.')
def build_s35_ring_kiss(size=6.0):
    def lay(L):
        swan_kiss(L, 'S', 0, -3.8, gem=3.0)
    return ring('s35-ring-kiss', lay, size, 'split', gap_top=3.6)


@set_piece('s35-ring-lake', 'Swan Lake Cocktail Ring', 'ring', SET,
           'A blush 7x5 oval lake in a bezel under a little pearl-tipped crown, a crowned swan swimming in '
           'from each side on a ripple.')
def build_s35_ring_lake(size=6.0):
    def lay(L):
        l, w = 7, 5
        oy = 0.4
        poly = sa.translate(sa.rotate(fancy_outline('oval', l, w), 90, origin=(0, 0)), 0, oy)
        L.put(plate(poly.buffer(1.0), PT, refine=None))
        L.seats.append(dict(kind='bezel', shape='oval', d=(l, w), pos=(0, oy, PT + 0.22 * w + 0.2), rot=90,
                            color='blush'))
        # little crown on the lake's top end
        cw, cb = 4.2, oy + l / 2 + 0.6
        crown = [sg.box(-cw / 2, cb, cw / 2, cb + 0.9).buffer(0.15)]
        for k, dx in enumerate((-1.5, 0.0, 1.5)):
            ty = cb + (2.2 if k == 1 else 1.7)
            crown.append(sg.Polygon([(dx - 0.55, cb + 0.4), (dx, ty), (dx + 0.55, cb + 0.4)]))
            L.put(M.sphere(0.58 if k == 1 else 0.52, 16).translate([dx, ty, PT * 0.5]))
        L.put(plate(so.unary_union(crown).buffer(0.2).buffer(-0.2), PT, refine=None))
        y0 = oy - l / 2 - 0.6
        for sgn in (1, -1):
            put_swan(L, 'S', sgn * 6.7, y0, face=-sgn)
        ripple(L, -10.0, 10.0, y0 + 0.25, 0.28, 5)
    return ring('s35-ring-lake', lay, size, 'split', gap_top=4.0)


@set_piece('s35-ring-ripple', 'Swan Ripple Half Eternity', 'ring', SET,
           'Half band of alternating white and blush stones between two gentle ripple wires.')
def build_s35_ring_ripple(size=6.0):
    def lay(L):
        n, pitch = 10, 2.85
        xs = [(i - (n - 1) / 2) * pitch for i in range(n)]
        L.put(plate(sg.box(xs[0] - 1.5, -1.6, xs[-1] + 1.5, 1.6).buffer(0.3).buffer(-0.3), PT, refine=None))
        for i, x in enumerate(xs):
            L.seat('bezel', 2.0, x, 0, PT + 0.25, 'white' if i % 2 == 0 else 'blush')
        for sgn in (1, -1):
            ripple(L, xs[0] - 1.7, xs[-1] + 1.7, sgn * 2.0, 0.3, n, r=0.45, z=0.55)
    return ring('s35-ring-ripple', lay, size, 'slim', w_bot=1.8, w_top=2.2, t_bot=1.5, t_top=1.5)


@set_piece('s35-ring-stacker', 'Swan Princess Stacker', 'ring', SET,
           'Dainty band with the smallest crowned swan gliding on a ripple.')
def build_s35_ring_stacker(size=6.0):
    def lay(L):
        put_swan(L, 'S', 0.3, -3.6)
        ripple(L, -5.5, 5.5, -3.35, 0.25, 3, r=0.42)
    return ring('s35-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s35-ring-bypass', 'Swan Princess Bypass Ring', 'ring', SET,
           'Open bypass wire with a swan at each end swimming toward the other, one with a white pear wing.')
def build_s35_ring_bypass(size=6.0):
    return bypass('s35-ring-bypass', size, lambda: centred_swan('M', 1), lambda: centred_swan('S', -1, crown_d=1.5),
                  leaves=False, color='white')


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s35-cuff-procession', 'Swan Princess Cuff', 'bracelet', SET,
           'Cuff with a procession of crowned swans on one long ripple: the largest in the middle, smaller '
           'ones swimming toward her.')
def build_s35_cuff_procession(size=None):
    def lay(L):
        y0 = -5.2
        put_swan(L, 'L', 0.4, y0, face=1)
        for sgn in (1, -1):
            put_swan(L, 'M', sgn * 13.5, y0, face=-sgn)
            put_swan(L, 'S', sgn * 24.5, y0, face=-sgn, crown_d=1.5)
        ripple(L, -30, 30, y0 + 0.25, 0.4, 13, r=0.5)
    return cuff('s35-cuff-procession', lay, w=6.0, t=1.6)


@set_piece('s35-bangle-kiss', 'Swan Kiss Bangle', 'bracelet', SET,
           'Slim closed bangle wrapped in a ripple wire set with white and blush stones, two kissing swans on top.')
def build_s35_bangle_kiss(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        C = 2 * math.pi * R
        swan_kiss(L, 'S', 0, -3.4, gem=2.0, ripples=False)
        ripple(L, -C / 2, C / 2, 0, 0.55, 22, r=0.45, z=0.45)
        n = 10
        for i in range(1, n):
            x = -C / 2 + i * C / n
            if abs(x) < 8:
                continue
            L.put(plate(sg.Point(x, 0).buffer(1.35, 32), 0.5, refine=None))
            L.seat('bezel', 2.0, x, 0, 0.5 + 0.25, 'white' if i % 2 else 'blush')
    return bangle('s35-bangle-kiss', lay, w=2.6, t=1.6)


@set_piece('s35-chain-bracelet', 'Swan Princess Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one crowned swan station on a ripple (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s35_chain_bracelet(size=None):
    def lay(L):
        put_swan(L, 'M', 0.2, -4.2)
        ripple(L, -5.0, 5.0, -4.0, 0.3, 2)
    return station('s35-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s35-pendant', 'Swan Kiss Heart Pendant', 'necklace', SET,
           'Two crowned swans with white pear wings meet beak to beak over a 5 mm blush heart, on a ripple; '
           '18 in chain.', bom=BOM['necklace18'])
def build_s35_pendant(size=None):
    def lay(L):
        info = swan_kiss(L, 'M', 0, -5.0, gem=('heart', 5))
        top = -5.0 + info['top']
        L.put(capsule_chain([[0, info['gem_y'] + 1.5, 0.55], [0, top + 0.3, 0.55]], 0.6, 10))
    return pendant('s35-pendant', lay)


@set_piece('s35-station-necklace', 'Swan Princess Bar Necklace', 'necklace', SET,
           'A ripple bar of white and blush stones with a little crowned swan swimming in from each end; '
           '16 in chain.', bom=BOM['necklace16'])
def build_s35_station_necklace(size=None):
    def lay(L):
        y0 = -3.0
        for sgn in (1, -1):
            put_swan(L, 'S', sgn * 8.2, y0, face=-sgn)
        stones = [(-3.0, 2.0, 'white'), (0.0, 2.5, 'blush'), (3.0, 2.0, 'white')]
        for x, d, col in stones:
            yy = y0 + 2.2
            L.put(plate(sg.Point(x, yy).buffer(d / 2 + 0.5, 32), PT, refine=None))
            if d < 2.3:
                L.seat('bezel', d, x, yy, PT + 0.25, col)
            else:
                L.seat('prong4', d, x, yy, PT + 0.43 * d + 0.45, col)
        L.put(plate(sg.box(-4.5, y0 + 1.6, 4.5, y0 + 2.8), PT, refine=None))
        ripple(L, -12.0, 12.0, y0 + 0.25, 0.3, 6)
    return station('s35-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s35-studs', 'Swan Princess Studs', 'earrings', SET,
           'Little crowned swan studs (pair) with a blush stone in each crown.', bom=BOM['stud'], qty=2)
def build_s35_studs(size=None):
    # earring() puts the post pad at the bounding-box centre, which on a swan is empty air beside the neck;
    # build the stud directly with the pad under the body, near the centre of mass
    lay = lambda L: put_swan(L, 'S', 0, -3.6, crown_d=1.5)
    pad = M.cylinder(0.9, 1.3, 1.3, 32).translate([-0.6, -3.6 + 1.4, -0.6])
    return flat_piece('s35-studs', 'earrings', lay, [pad])


@set_piece('s35-drops', 'Swan Princess Drops', 'earrings', SET,
           'A crowned swan with a white pear wing in an oval ripple hoop, on ear wires (pair).',
           bom=BOM['drop'], qty=2)
def build_s35_drops(size=None):
    def lay(L):
        a, b = 6.0, 6.9  # hoop semi-axes (centre line)
        y0 = -b + 1.2
        info = put_swan(L, 'M', 0.45, y0)  # body's mass centred under the loop, crown touching the hoop
        tt = np.linspace(0, 2 * np.pi, 97)
        L.put(capsule_chain([[a * math.sin(u), b * math.cos(u), 0.5] for u in tt], 0.5, 10))
        ripple(L, -4.6, 4.6, y0 + 0.25, 0.3, 2)
        L.put(M.sphere(0.6, 16).translate([0, b, 0.5]))
    return earring('s35-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s35-anklet', 'Swan Princess Anklet', 'anklet', SET,
           'Anklet chain with a little swan station on a long ripple (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s35_anklet(size=None):
    def lay(L):
        put_swan(L, 'S', 0.2, -3.5, crown_d=1.5)
        ripple(L, -6.0, 6.0, -3.3, 0.3, 3, r=0.42)
    return station('s35-anklet', 'anklet', lay)


def crown_front(L, x, y, w=8.0, h=6.0, center=('round', 2.5, 'white')):
    """a larger three-point crown (band bottom at y) with pearl-bead side tips and a stone on the centre point."""
    band = 0.3 * h
    geom = [sg.box(x - w / 2, y, x + w / 2, y + band).buffer(0.3).buffer(-0.3)]
    for k, dx in enumerate((-w / 2 + 0.9, 0.0, w / 2 - 0.9)):
        ty = y + (h if k == 1 else 0.78 * h)
        geom.append(sg.Polygon([(x + dx - 1.0, y + band - 0.2), (x + dx, ty), (x + dx + 1.0, y + band - 0.2)]))
        if k == 1:
            _, d, col = center
            geom.append(sg.Point(x + dx, ty).buffer(d / 2 + 0.5, 32))
            L.seat('prong4', d, x + dx, ty, PT + 0.43 * d + 0.45, col)
        else:
            L.put(M.sphere(0.65, 16).translate([x + dx, ty, PT * 0.5]))
    # a row of pearl beads along the band
    for bx in np.linspace(-w / 2 + 0.9, w / 2 - 0.9, 6):
        L.put(M.sphere(0.45, 14).translate([x + bx, y + band / 2, PT - 0.05]))
    L.put(plate(so.unary_union(geom).buffer(0.25).buffer(-0.25), PT, refine=None))


@set_piece('s35-tiara', 'Swan Princess Tiara', 'tiara', SET,
           'Two large crowned swans meet beak to beak over a 6 mm blush heart beneath a pearl-tipped crown; '
           'smaller swans swim toward them on a rippling lake, carrying a garland of white stones that rises '
           'to the centre. For a stock tiara band.', bom=BOM['tiara'])
def build_s35_tiara(size=None):
    def lay(L):
        y0 = 2.0
        info = swan_kiss(L, 'XL', 0, y0, gem=('heart', 6), ripples=False)
        crown_front(L, 0, info['gem_y'] + 2.6, w=7.0, h=6.5)
        tops = {}
        for sgn in (1, -1):
            for sz, x in (('M', 27.0), ('S', 47.0)):
                inf = put_swan(L, sz, sgn * x, y0, face=-sgn)
                s = SWAN[sz]['len'] / 10.0
                tops[(sgn, sz)] = (sgn * (x - (inf['head'][0] - 0.15 * s)), y0 + inf['top'] + 0.6)
        ripple(L, -63, 63, y0 + 0.3, 0.45, 16, r=0.5)
        s = SWAN['XL']['len'] / 10.0
        xl_cx = 10.35 - (3.25 * s - 0.15 * s)
        for sgn in (1, -1):
            pts = [(sgn * 63.5, 2.2), tops[(sgn, 'S')], tops[(sgn, 'M')],
                   (sgn * 15.0, 16.2), (sgn * (xl_cx + 1.6), y0 + info['top'] - 0.4)]
            pts = sorted(pts, key=lambda p: abs(p[0]), reverse=True)
            curve = _smooth(pts, 80)
            L.put(capsule_chain([[px, py, 0.55] for px, py in curve], 0.55, 10))
            # white stones along the garland, between the swans
            for xs in (55.5, 37.0, 19.0):
                j = int(np.argmin(np.abs(curve[:, 0] - sgn * xs)))
                px, py = curve[j]
                d = 2.5 if xs == 19.0 else 2.0
                L.put(plate(sg.Point(px, py).buffer(d / 2 + 0.5, 32), PT, refine=None))
                if d < 2.3:
                    L.seat('bezel', d, px, py, PT + 0.25, 'white')
                else:
                    L.seat('prong4', d, px, py, PT + 0.43 * d + 0.45, 'white')
    return tiara('s35-tiara', lay)
