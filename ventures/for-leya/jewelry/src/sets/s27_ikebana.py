"""Set s27, "Ikebana": the classical three-line arrangement as jewellery.

Every piece carries the same composition, at a ladder of scales:
  shin   (heaven) the tall line, leaning about 16 deg off upright with a gentle bow, a bud at its tip
  soe    (man)    the medium line, about 0.6 of shin, leaning the other way at about 42 deg
  hikae  (earth)  the low line, about 0.35 of shin, almost horizontal on the shin side
  one bloom       a single five-petal plum blossom where the lines spring, with the piece's one stone
Mostly polished metal wire with generous negative space: one stone per piece, no pave.
The lines are tapered cast wire (1.2-0.9 mm across, 1.5 mm on the tiara); the bud at each tip
keeps the ends round. The pendant and drops hang the arrangement in a round "moon window" frame,
the stations stand it on a level line (the rim of a shallow suiban dish).
Scale ladder (shin length, centre stone, petal length x width):
  XL  14 mm, 4.0 mm   petals 4.2 x 3.8   (statement ring, cocktail ring, tiara centre)
  L   11 mm, 3.0 mm   petals 3.6 x 3.2   (cuff, pendant, bypass, station necklace)
  M    8 mm, 2.0 mm   floret 2.8 x 2.5   (signet, bangle, chain bracelet, drops, studs)
  S  5.5 mm, 1.5 mm   floret 2.2 x 2.0   (stacker, branch band, anklet)
Palette: blush (lead), champagne on the signet, bangle and anklet.
"""
from pieces import *  # noqa: F401,F403

SET = 's27'
THEME = 'Ikebana'
# shin length H, stone d, petal length, petal width, line radius at the base
SC = dict(XL=(14.0, 4.0, 4.2, 3.8, 0.62), L=(11.0, 3.0, 3.6, 3.2, 0.58),
          M=(8.0, 2.0, 2.8, 2.5, 0.54), S=(5.5, 1.5, 2.2, 2.0, 0.5))
TIP_R = 0.46            # 0.92 mm wire at the tips
# (angle from upright, deg, + = right; length as a fraction of H; bow as a fraction of length)
LINES = dict(shin=(-16.0, 1.0, 0.10), soe=(42.0, 0.62, -0.10), hikae=(-72.0, 0.36, 0.12))
# on a band the same three lines fan less, so they hug the finger or wrist instead of reaching off it
BAND = dict(shin=(-9.0, 1.0, 0.12), soe=(26.0, 0.58, -0.12), hikae=(-36.0, 0.34, 0.14))


def bez(p0, p2, bow, n=None):
    """quadratic curve from p0 to p2, bulging sideways by bow * length."""
    p0, p2 = np.asarray(p0, float), np.asarray(p2, float)
    d = p2 - p0
    ln = float(np.linalg.norm(d))
    perp = np.array([d[1], -d[0]]) / max(ln, 1e-9)
    p1 = (p0 + p2) / 2 + perp * bow * ln
    n = n or max(8, int(ln / 0.45))
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t ** 2 * p2


def line(L, pts, r0, r1=TIP_R, bud=True, z=0.0):
    """a tapered cast line through 2D points, lying on the base (z), with a round bud at the end."""
    pts = np.asarray(pts, float)
    rr = np.linspace(r0, r1, len(pts))
    P = [[p[0], p[1], z + r] for p, r in zip(pts, rr)]
    L.put(capsule_chain(P, rr, 10))
    if bud:
        b = r1 + 0.28
        L.put(M.sphere(b, 16).scale([1, 1, 0.85]).translate([pts[-1][0], pts[-1][1], z + b * 0.85]))


def plum(size, color):
    _, d, pl, pw, _ = SC[size]
    if size in ('S', 'M'):
        return floret(d, 'bezel', color, 5, pl, pw, shape=ROUND)   # flat round plum petals: casts cleanly
    return blossom(d, 'prong4', color, 5, pl, pw, ROUND, 10)


def arrangement(L, size='M', x=0.0, y=0.0, rot=0.0, mirror=False, color='blush', H=None, leafy=None, z=0.0,
                lines=None, bloom=True):
    """the three lines + one bloom, base at (x, y), 'up' = +y rotated by rot (deg)."""
    H0, d, pl, pw, r0 = SC[size]
    H = H or H0
    sg_ = -1.0 if mirror else 1.0
    A = Layout()
    tips = {}
    for name, (a, f, bow) in (lines or LINES).items():
        ln = pl * 0.9 + f * H
        a = math.radians(a * sg_)
        tip = (ln * math.sin(a), ln * math.cos(a))
        pts = bez((0, 0), tip, bow * sg_)
        line(A, pts, r0 if name == 'shin' else r0 - 0.04)
        tips[name] = pts
    if leafy if leafy is not None else size in ('XL', 'L'):
        pts = tips['shin']
        i = int(len(pts) * 0.5)
        dx, dy = pts[i + 1] - pts[i - 1]
        ang = math.degrees(math.atan2(dy, dx)) - 38 * sg_
        A.put(leaf(0.3 * H, 0.15 * H, 0.0, 4), x=pts[i][0], y=pts[i][1], z=0.1, rot=ang)
    if bloom:
        m, s = plum(size, color)
        A.put(m, s)
    L.put(union(A.parts), A.seats, x=x, y=y, z=z, rot=rot)


def moon(L, R, w=1.1, t=1.0, y=0.0):
    """the round 'moon window' frame."""
    ring_ = sg.Point(0, y).buffer(R, 96).difference(sg.Point(0, y).buffer(R - w, 96))
    L.put(plate(ring_, t, refine=None))


def bar(L, x0, x1, y=0.0, r=0.5):
    L.put(capsule_chain([[x0, y, r], [x1, y, r]], r, 10))


# ------------------------------------------------------------------ rings (6)

@set_piece('s27-ring-statement', 'Ikebana Statement Ring', 'ring', SET,
           'A full three-line arrangement lying along the finger: one plum blossom with a 4 mm blush stone, '
           'heaven, man and earth lines tipped with buds.')
def build_s27_ring_statement(size=6.0):
    def lay(L):
        arrangement(L, 'XL', x=-5.0, y=0.0, rot=-90, lines=BAND)
    return ring('s27-ring-statement', lay, size, 'taper', w_top=2.8)


@set_piece('s27-ring-suiban', 'Ikebana Suiban Cocktail Ring', 'ring', SET,
           'Cocktail ring: the arrangement rising out of an open oval dish rim, one 4 mm blush stone.')
def build_s27_ring_suiban(size=6.0):
    def lay(L):
        rim = sa.scale(sg.Point(0, 0).buffer(1, 96), 7.2, 5.6).difference(
            sa.scale(sg.Point(0, 0).buffer(1, 96), 6.1, 4.5))
        L.put(plate(rim, 1.0, refine=None))
        arrangement(L, 'XL', x=-3.6, y=-0.8, rot=-90, H=10.5, leafy=False, z=0.2, lines=BAND)
    return ring('s27-ring-suiban', lay, size, 'taper', w_top=3.2)


@set_piece('s27-ring-branch-band', 'Ikebana Branch Half-Eternity', 'ring', SET,
           'Half-eternity of a single branch round the top of the band, budding twigs on alternate sides '
           'and one small blossom (1.5 mm) in the middle.')
def build_s27_ring_branch_band(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        half = math.pi * R / 2
        xs = np.linspace(-half, half, 80)
        pts = [[x, 0.35 * math.sin(x * 0.9), 0.5] for x in xs]
        L.put(capsule_chain(pts, 0.5, 10))
        k = 0
        for x in np.arange(-half + 1.6, half - 1.0, 2.6):
            if abs(x) < 2.4:
                continue
            side = 1 if k % 2 else -1
            k += 1
            lean = 1 if x > 0 else -1
            y0 = 0.35 * math.sin(x * 0.9)
            line(L, bez((x, y0), (x + lean * 1.6, y0 + side * 1.5), 0.15 * side * lean, 6), 0.46, 0.45)
        arrangement(L, 'S', rot=-90, H=3.0, lines=dict(shin=(-16.0, 1.0, 0.1)))
    return ring('s27-ring-branch-band', lay, size, 'slim', w_bot=1.7, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s27-ring-stacker', 'Ikebana Stacker', 'ring', SET,
           'Dainty band with the smallest arrangement: a 1.5 mm blush blossom and three fine lines.')
def build_s27_ring_stacker(size=6.0):
    def lay(L):
        arrangement(L, 'S', x=-2.2, y=0.0, rot=-90, lines=BAND)
    return ring('s27-ring-stacker', lay, size, 'slim', w_bot=1.8, w_top=1.9, t_bot=1.5, t_top=1.5)


@set_piece('s27-ring-bypass', 'Ikebana Bypass Ring', 'ring', SET,
           'Open bypass like a bent branch: one end blooms (3 mm blush), the other ends in a budding twig.')
def build_s27_ring_bypass(size=6.0):
    def end_a():
        A = Layout()
        m, s = blossom(3.0, 'prong4', 'blush', 5, 3.5, 3.2, ROUND, 4)   # flatter petals over the wire end
        A.put(m, s)
        return union(A.parts), A.seats
    def end_b():
        A = Layout()
        line(A, bez((0, 0), (3.8, 1.0), 0.12), 0.58)
        line(A, bez((0, 0), (1.9, -1.7), -0.15), 0.54)
        A.put(M.sphere(0.95, 18).scale([1, 1, 0.8]).translate([0, 0, 0.75]))
        return union(A.parts), A.seats
    return bypass('s27-ring-bypass', size, end_a, end_b, leaves=False, color='blush')


@set_piece('s27-ring-signet', 'Ikebana Signet', 'ring', SET,
           'Soft-square signet face with the arrangement in relief across it and a 2 mm blush stone.')
def build_s27_ring_signet(size=6.0):
    def lay(L):
        face = sg.box(-4.6, -5.0, 4.6, 5.0).buffer(-1.6).buffer(1.6)
        L.put(plate(face, 1.0, refine=None))
        arrangement(L, 'M', x=-2.6, y=1.3, rot=-90, H=4.6, color='champagne', z=0.9, lines=BAND)
    return ring('s27-ring-signet', lay, size, 'taper', w_top=3.4)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s27-cuff', 'Ikebana Cuff', 'bracelet', SET,
           'Slim cuff with one long arrangement across the top: the heaven line runs a third of the way round '
           'the wrist, one 3 mm blush stone.')
def build_s27_cuff(size=None):
    def lay(L):
        arrangement(L, 'L', x=-9.0, y=0.0, rot=-90, H=26.0, lines=BAND)
    return cuff('s27-cuff', lay, w=3.4, t=1.7)


@set_piece('s27-bangle', 'Ikebana Bangle', 'bracelet', SET,
           'Slim closed bangle with one long arrangement across the top and a 3 mm champagne stone.')
def build_s27_bangle(size=None):
    def lay(L):
        arrangement(L, 'L', x=-8.0, y=0.0, rot=-90, H=20.0, color='champagne', lines=BAND)
    return bangle('s27-bangle', lay, w=3.0, t=1.7)


@set_piece('s27-chain-bracelet', 'Ikebana Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one arrangement station lying along the chain (2 mm blush stone).',
           bom=BOM['chain_bracelet'])
def build_s27_chain_bracelet(size=None):
    return station('s27-chain-bracelet', 'bracelet', lambda L: arrangement(L, 'M', x=-3.0, y=0.0, rot=-80))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s27-pendant', 'Ikebana Moon Window Pendant', 'necklace', SET,
           'The arrangement standing in a round moon-window frame, one 3 mm blush stone, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s27_pendant(size=None):
    def lay(L):
        moon(L, 10.5)
        arrangement(L, 'L', x=1.6, y=-7.2, H=10.5)
    return pendant('s27-pendant', lay)


@set_piece('s27-station-necklace', 'Ikebana Station Necklace', 'necklace', SET,
           'A level bar (the rim of the dish) with the arrangement set off-centre, one 3 mm blush stone, '
           'on a 16 in chain.', bom=BOM['necklace16'])
def build_s27_station_necklace(size=None):
    def lay(L):
        bar(L, -11.0, 11.0)
        arrangement(L, 'L', x=-3.5, y=0.0, H=9.0)
    return station('s27-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s27-studs', 'Ikebana Studs', 'earrings', SET,
           'Small three-line arrangement studs (pair), 2 mm blush stones.', bom=BOM['stud'], qty=2)
def build_s27_studs(size=None):
    return earring('s27-studs', lambda L: arrangement(L, 'M', H=4.2), 'stud')


@set_piece('s27-drops', 'Ikebana Moon Window Drops', 'earrings', SET,
           'Moon-window drops (pair) on ear wires, each framing a small arrangement with a 2 mm blush stone.',
           bom=BOM['drop'], qty=2)
def build_s27_drops(size=None):
    def lay(L):
        moon(L, 7.0, w=1.0)
        arrangement(L, 'M', x=1.0, y=-4.6, H=6.2)
    return earring('s27-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s27-anklet', 'Ikebana Anklet', 'anklet', SET,
           'Anklet chain with a small arrangement station (1.5 mm champagne stone), 9 in chain for a 7.5 in ankle.',
           bom=BOM['anklet'])
def build_s27_anklet(size=None):
    return station('s27-anklet', 'anklet', lambda L: arrangement(L, 'S', x=-2.4, y=0.0, rot=-80, color='champagne'))


@set_piece('s27-tiara', 'Ikebana Tiara', 'tiara', SET,
           'An asymmetric arrangement across the brow: one large blossom (5 mm blush), a tall heaven line, '
           'and low branches running along the band, touching it as they go.', bom=BOM['tiara'])
def build_s27_tiara(size=None):
    def lay(L):
        bx, by = -7.0, 6.8
        H0, d, pl, pw, r0 = SC['XL']
        # the three main lines, thicker for a tiara
        for (a, ln, bow, r) in ((-14, 38.0, 0.09, 0.9), (40, 24.0, -0.10, 0.8), (-66, 15.0, 0.12, 0.75)):
            ar = math.radians(a)
            line(L, bez((bx, by), (bx + ln * math.sin(ar), by + ln * math.cos(ar)), bow), r, 0.55)
        # leaf on the heaven line
        L.put(leaf(5.5, 2.7, 0.0, 4), x=bx - 3.6, y=by + 17.0, z=0.1, rot=125)
        # low branches along the band: irregular arcs that dip to touch the rail, longer on the heaven side,
        # a few budding twigs leaning outward
        for sgn, touch, hts, twigs in ((-1, (0, 9.5, 21.0, 34.5, 47.0), (5.2, 6.0, 4.6, 3.4), (1, 2)),
                                       (1, (0, 12.0, 27.0, 41.0), (5.6, 4.2, 3.0), (0, 1))):
            pts = []
            for k in range(len(hts)):
                u = np.linspace(0, 1, 40)[:-1] if k < len(hts) - 1 else np.linspace(0, 1, 40)
                for uu in u:
                    xx = touch[k] + (touch[k + 1] - touch[k]) * uu
                    pts.append([bx + sgn * xx, 1.6 + hts[k] * math.sin(math.pi * uu)])
            pts = np.asarray(pts)
            rr = np.linspace(0.72, 0.52, len(pts))
            L.put(capsule_chain([[p[0], p[1], r] for p, r in zip(pts, rr)], rr, 10))
            # the branch runs on past the last touch point, rising to a bud
            x_last = bx + sgn * touch[-1]
            line(L, bez((x_last, 1.6), (x_last + sgn * 9.0, 5.2), 0.12 * sgn), 0.52)
            for j in twigs:
                xm = (touch[j] + touch[j + 1]) / 2
                x0, y0 = bx + sgn * xm, 1.6 + hts[j]
                line(L, bez((x0 - sgn * 0.6, y0 - 0.3), (x0 + sgn * 2.6, y0 + 5.5 - j * 0.8), -0.14 * sgn), 0.6, 0.5)
        m, s = blossom(5.0, 'prong4', 'blush', 5, 5.6, 5.0, ROUND, 10)   # the one bloom, a size up for the brow
        L.put(m, s, x=bx, y=by)
    return tiara('s27-tiara', lay)
