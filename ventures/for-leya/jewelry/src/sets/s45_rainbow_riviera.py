"""Set s45, "Rainbow Riviera": a single row of pastel stones in rainbow order.

Theme: the riviera line. Round stones in clean four-prong heads or polished bezel cups, joined by a
slim polished rail and always in the same rainbow order: pink, peach, yellow, mint, aqua, lavender.
No milgrain, no leaves: the metal stays minimal so the colour sings.
Scale ladder (round stone diameter):
  XL  5.0 / 4.0 mm  (necklace fronts, statement and tiara centres)
  L   3.5 mm        (statement, bangle stations, pendant drop)
  M   3.0 mm        (bands, cuff, bezel half-eternity)
  S   2.5 mm        (eternity, stations, tiara spires)
  XS  2.0 / 1.8 mm  (bead set into the rail: stacker, drops, huggie-look studs)
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's45'
THEME = 'Rainbow Riviera'
RAINBOW = ['pink', 'peach', 'yellow', 'mint', 'aqua', 'lavender']
PLATE = 0.95


def _seat_z(d, kind, plate_t=PLATE):
    """girdle height above the base of the row for a round stone."""
    if kind == 'bezel' and d >= 2.3:
        return plate_t + 0.43 * d + 0.25           # bezel taper sinks 0.1 mm into the rail
    if d < 2.3:
        return plate_t + 0.15                      # bead set into the rail itself: the rail is the seat wall
    return plate_t + 0.43 * d + 0.75               # prong head


def _foot_r(d, kind):
    if d < 2.3:
        return d / 2 + 0.55
    if kind == 'bezel':
        return d / 2 + 0.4
    return 0.32 * d + 0.8 * prong_radius(d) + 0.45


def _boss(x, y, z, d, kind):
    """solid collet under a head, so the stub of the setting that hangs below a flat piece is not a thin tube."""
    if d < 2.3:
        bottom = z - (0.43 * d + 1.6)
    elif kind == 'bezel':
        bottom = z - (0.43 * d + 0.35)
    else:
        bottom = z - (0.43 * d + 0.6) - 1.8
    if bottom >= -0.05:
        return None
    r = 0.3 * d + 0.3 + 0.45 if d < 2.3 else _foot_r(d, kind) + 0.1
    foot = sg.Point(x, y).buffer(r, 32)
    return plate(foot, 0.4 - bottom + 0.25, bottom - 0.25, refine=None)


def riviera(L, stones, kind='prong4', rail_w=1.3, plate_t=PLATE, bosses=False, closed=False, extra=(), gallery=False):
    """A row of round stones. stones = [(x, y, d, color)], in order along the row. A slim polished rail
    (rail_w wide) joins the collets. bosses=True for flat pieces whose heads would hang below z=0;
    gallery=True makes those bosses one continuous polished gallery under the row instead of drums."""
    pts = [(x, y) for x, y, _, _ in stones]
    geoms = [sg.Point(x, y).buffer(_foot_r(d, kind), 40) for x, y, d, _ in stones]
    if len(pts) > 1:
        line = sg.LineString(pts + ([pts[0]] if closed else []))
        geoms.append(line.buffer(rail_w / 2, 16))
    geoms += list(extra)
    base = so.unary_union(geoms).buffer(0.25).buffer(-0.25)
    metal = [plate(base, plate_t, refine=None)]
    seats = []
    if gallery:
        bots, feet = [], []
        for x, y, d, c in stones:
            z = _seat_z(d, kind, plate_t)
            bots.append(z - (0.43 * d + 1.6) if d < 2.3 else z - (0.43 * d + 0.6) - 1.8)
            feet.append(sg.Point(x, y).buffer(0.3 * d + 0.6 if d < 2.3 else _foot_r(d, kind) - 0.15, 32))
        g = so.unary_union(feet + ([sg.LineString(pts).buffer(min(f.bounds[2] - f.bounds[0] for f in feet) / 2 - 0.1, 16)]
                                   if len(pts) > 1 else [])).buffer(0.3).buffer(-0.3)
        b = min(bots) - 0.25
        metal.append(plate(g, 0.4 - b, b, refine=None))
        bosses = False
    for x, y, d, c in stones:
        z = _seat_z(d, kind, plate_t)
        seats.append(dict(kind=kind, d=d, pos=(x, y, z), color=c))
        if bosses:
            b = _boss(x, y, z, d, kind)
            if b is not None:
                metal.append(b)
    L.put(union(metal), seats)
    return L


def line_x(ds, gap, y=0.0, colors=None, cx=0.0, kind='prong4', wrap=None):
    """stones of diameters ds laid along x, collet edge to collet edge `gap`, centred on cx.
    wrap=(ring size, shank top thickness): positions are arc length on the shank top, so they are
    pulled in by R/(R + girdle height); otherwise the stones fan apart at girdle height."""
    colors = colors or [RAINBOW[i % 6] for i in range(len(ds))]
    w = [2 * _outer_r(d, kind) for d in ds]
    total = sum(w) + gap * (len(ds) - 1)
    x = cx - total / 2
    out = []
    for d, wi, c in zip(ds, w, colors):
        out.append((x + wi / 2, y, d, c))
        x += wi + gap
    if wrap:
        R = us_size_to_inner_d(wrap[0]) / 2 + wrap[1] - 0.35
        out = [(cx + (px - cx) * R / (R + _seat_z(d, kind) + 0.35), py, d, c) for px, py, d, c in out]
    return out


def _outer_r(d, kind):
    """half-pitch of a head along the row (prongs sit on the diagonals, so neighbours nest)."""
    if d < 2.3:
        return d / 2 + 0.35 + 0.1
    if kind == 'bezel':
        return d / 2 + 0.03 + bezel_wall(d)
    pr = prong_radius(d)
    return max(d / 2 + 0.2, (d / 2 + pr - 0.18) * 0.7071 + pr)


def arc_row(ds, R, gap, colors=None, kind='prong4', a_mid=-90.0, cy=0.0):
    """stones along a circle of radius R (centre (0, cy)), centred on angle a_mid (deg)."""
    colors = colors or [RAINBOW[i % 6] for i in range(len(ds))]
    w = [2 * _outer_r(d, kind) for d in ds]
    total = sum(w) + gap * (len(ds) - 1)
    s = -total / 2
    out = []
    for d, wi, c in zip(ds, w, colors):
        a = math.radians(a_mid) + (s + wi / 2) / R
        out.append((R * math.cos(a), cy + R * math.sin(a), d, c))
        s += wi + gap
    return out


def ring_around(size, n, extra_t):
    """arc-length positions of n evenly spaced stones round the shank top."""
    R = us_size_to_inner_d(size) / 2 + extra_t - 0.35
    C = 2 * math.pi * R
    return [(i * C / n + C / 2) % C - C / 2 for i in range(n)], C


# ------------------------------------------------------------------ rings (6)

@set_piece('s45-ring-graduated', 'Rainbow Riviera Graduated Ring', 'ring', SET,
           'Statement half-riviera: six graduated round stones (3 to 4 mm) in rainbow order, four-prong set on a polished rail.')
def build_s45_ring_graduated(size=6.0):
    def lay(L):
        riviera(L, line_x([3.0, 3.5, 4.0, 4.0, 3.5, 3.0], 0.15, wrap=(size, 1.7)), rail_w=1.6)
    return ring('s45-ring-graduated', lay, size, 'taper', w_bot=2.0, w_top=2.6, t_top=1.7)


@set_piece('s45-ring-eternity', 'Rainbow Riviera Eternity Band', 'ring', SET,
           'Full eternity band: eighteen 2.5 mm stones all the way round, the rainbow three times over.')
def build_s45_ring_eternity(size=6.0):
    def lay(L):
        xs, C = ring_around(size, 18, 1.5)
        riviera(L, [(x, 0, 2.5, RAINBOW[i % 6]) for i, x in enumerate(sorted(xs))], rail_w=1.2)
    return ring('s45-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s45-ring-bezel-half', 'Rainbow Bezel Half-Eternity', 'ring', SET,
           'Half-eternity of six 3 mm stones in polished bezel cups, one full rainbow across the top.')
def build_s45_ring_bezel_half(size=6.0):
    def lay(L):
        riviera(L, line_x([3.0] * 6, 0.1, kind='bezel', wrap=(size, 1.6)), kind='bezel', rail_w=1.4)
    return ring('s45-ring-bezel-half', lay, size, 'slim', w_bot=1.8, w_top=2.2, t_bot=1.5, t_top=1.6)


@set_piece('s45-ring-stacker', 'Rainbow Riviera Stacker', 'ring', SET,
           'Dainty stacking band with a short line of six 2 mm bead-set stones in rainbow order.')
def build_s45_ring_stacker(size=6.0):
    def lay(L):
        riviera(L, line_x([2.0] * 6, 0.2, wrap=(size, 1.4)), rail_w=1.3)
    return ring('s45-ring-stacker', lay, size, 'slim', w_bot=1.5, w_top=1.7, t_bot=1.3, t_top=1.4)


@set_piece('s45-ring-bypass', 'Rainbow Riviera Bypass Ring', 'ring', SET,
           'Open bypass: a warm trio (pink, peach, yellow) on one end passes a cool trio (mint, aqua, lavender) on the other.')
def build_s45_ring_bypass(size=6.0):
    def end(cols, sign):
        def f():
            L = Layout()
            st = line_x([2.5, 3.0, 3.5][::sign], 0.15, colors=cols, wrap=(size, 1.3))
            riviera(L, st, rail_w=1.3)
            return union(L.parts), L.seats
        return f
    return bypass('s45-ring-bypass', size, end(['pink', 'peach', 'yellow'], 1), end(['mint', 'aqua', 'lavender'], -1),
                  leaves=False, overlap_deg=48, y_sep=3.4)


@set_piece('s45-ring-chevron', 'Rainbow Chevron Ring', 'ring', SET,
           'A V of six 2.5 mm stones in rainbow order, pointing down the finger, for stacking with the bands.')
def build_s45_ring_chevron(size=6.0):
    def lay(L):
        pitch = 2 * _outer_r(2.5, 'prong4') + 0.15
        st = []
        for i in range(6):
            k = i - 2.5
            ax = abs(k)
            st.append((k * pitch * 0.8 * 0.78, -1.9 + ax * pitch * 0.6, 2.5, RAINBOW[i]))   # x pulled in for the ring curve
        riviera(L, st, rail_w=1.3)
    return ring('s45-ring-chevron', lay, size, 'slim', w_bot=1.7, w_top=2.0, t_bot=1.4, t_top=1.6)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s45-cuff-riviera', 'Rainbow Riviera Cuff', 'bracelet', SET,
           'Cuff with a riviera of twelve 3 mm stones across the top, the rainbow twice, four-prong set.')
def build_s45_cuff_riviera(size=None):
    def lay(L):
        riviera(L, line_x([3.0] * 12, 0.2), rail_w=1.5)
    return cuff('s45-cuff-riviera', lay, w=3.4, t=1.7)


@set_piece('s45-bangle-stations', 'Rainbow Station Bangle', 'bracelet', SET,
           'Slim closed bangle with twelve 3 mm bezel stations spaced round it, the rainbow twice.')
def build_s45_bangle_stations(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        C = 2 * math.pi * R
        for i in range(12):
            x = (i * C / 12 + C / 2) % C - C / 2
            riviera(L, [(x, 0, 3.0, RAINBOW[i % 6])], kind='bezel')
    return bangle('s45-bangle-stations', lay, w=2.6, t=1.6)


@set_piece('s45-chain-bracelet', 'Rainbow Riviera Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one cast riviera station of six graduated stones (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s45_chain_bracelet(size=None):
    return station('s45-chain-bracelet', 'bracelet',
                   lambda L: riviera(L, line_x([2.5, 3.0, 3.5, 3.5, 3.0, 2.5], 0.2), rail_w=1.3, bosses=True))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s45-pendant-drop', 'Rainbow Riviera Drop Pendant', 'necklace', SET,
           'A vertical riviera drop: six stones graduating from 2.5 mm pink at the top to a 5 mm lavender, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s45_pendant_drop(size=None):
    def lay(L):
        ds = [2.5, 3.0, 3.0, 3.5, 4.0, 5.0]
        st = line_x(ds, 0.2)
        riviera(L, [(0, -x, d, c) for x, _, d, c in st], rail_w=1.4, bosses=True)
    return pendant('s45-pendant-drop', lay)


@set_piece('s45-riviera-necklace', 'Rainbow Riviera Necklace', 'necklace', SET,
           'Riviera front: one cast curve of eleven graduated stones (2.5 to 5 mm), a mirrored rainbow with a pink centre, on a 16 in chain.',
           bom=BOM['necklace16'])
def build_s45_riviera_necklace(size=None):
    ds = [2.5, 3.0, 3.0, 3.5, 4.0, 5.0, 4.0, 3.5, 3.0, 3.0, 2.5]
    cols = RAINBOW[::-1][:5] + ['pink'] + RAINBOW[1:6]
    R = 26.0
    st = arc_row(ds, R, 0.1, cols, cy=R)
    y_end = st[0][1]
    st = [(x, y - y_end, d, c) for x, y, d, c in st]
    # chain loops continue the curve past each end stone, so the front hangs as one smooth arc
    ends = []
    for (x, y, d, _), sgn in ((st[0], -1), (st[-1], 1)):
        a = math.atan2(y + y_end - R, x) + sgn * (_foot_r(d, 'prong4') + 0.75) / R
        ends.append((R * math.cos(a), R * math.sin(a) + R - y_end))
    loops = [jump_loop(ex, ey, 0.5, 1.1) for ex, ey in ends]
    return flat_piece('s45-riviera-necklace', 'necklace',
                      lambda L: riviera(L, st, rail_w=1.4, bosses=True), loops)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s45-studs-huggie', 'Rainbow Huggie-look Studs', 'earrings', SET,
           'Huggie-look studs (pair): a crescent of six 2 mm bead-set stones in rainbow order that hugs the lobe.',
           bom=BOM['stud'], qty=2)
def build_s45_studs_huggie(size=None):
    # a C of stones that follows the lobe edge; the post sits behind the middle of the curve
    st = arc_row([1.8] * 6, 5.6, 0.3, a_mid=180.0)
    pad = M.cylinder(0.9, 1.2, 1.2, 32).translate([-5.6, 0, -0.6 - 1.3])
    return flat_piece('s45-studs-huggie', 'earrings', lambda L: riviera(L, st, rail_w=1.2, bosses=True, gallery=True), [pad])


@set_piece('s45-drops', 'Rainbow Riviera Drops', 'earrings', SET,
           'Line drops (pair) on ear wires: six stones from 2 mm pink to a 3 mm lavender, the rainbow falling.',
           bom=BOM['drop'], qty=2)
def build_s45_drops(size=None):
    def lay(L):
        st = line_x([2.0, 2.0, 2.5, 2.5, 3.0, 3.0], 0.2)
        riviera(L, [(0, -x, d, c) for x, _, d, c in st], rail_w=1.2, bosses=True)
    return earring('s45-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s45-anklet', 'Rainbow Bezel Anklet', 'anklet', SET,
           'Anklet chain with one cast station of six 2.5 mm stones in polished bezel cups (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s45_anklet(size=None):
    return station('s45-anklet', 'anklet',
                   lambda L: riviera(L, line_x([2.5] * 6, 0.15, kind='bezel'), kind='bezel', rail_w=1.2, bosses=True))


@set_piece('s45-tiara', 'Rainbow Riviera Tiara', 'tiara', SET,
           'Seven riviera arches across the brow, tallest in the centre, each a mirrored rainbow from lavender at its feet to a larger pink stone at its crown; for a stock tiara band.',
           bom=BOM['tiara'])
def build_s45_tiara(size=None):
    arches = [(0.0, 14.5, 5, [4.0, 3.5, 3.0, 3.0, 3.0, 2.5]),
              (25.5, 11.0, 4, [3.5, 3.0, 3.0, 2.5, 2.5]),
              (45.0, 8.5, 3, [3.0, 2.5, 2.5, 2.5]),
              (59.25, 5.75, 2, [2.5, 2.5, 2.5])]
    yb, a0 = 1.2, math.radians(9.0)

    def lay(L):
        for cx0, R, k, ds in arches:
            for cx in ([cx0] if cx0 == 0 else [-cx0, cx0]):
                n = 2 * k + 1
                st = []
                for i in range(n):
                    a = a0 + (math.pi - 2 * a0) * i / (n - 1)
                    j = abs(i - k)                       # steps from the crown
                    st.append((cx + R * math.cos(a), yb + R * math.sin(a), ds[j], RAINBOW[j]))
                legs = [sg.LineString([(st[0][0], st[0][1]), (cx + R, 1.0)]).buffer(0.75, 12),
                        sg.LineString([(st[-1][0], st[-1][1]), (cx - R, 1.0)]).buffer(0.75, 12)]
                riviera(L, st, rail_w=1.5, bosses=True, gallery=True, extra=legs)
    return tiara('s45-tiara', lay)
