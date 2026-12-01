"""Set s36, "Dragonfly Garden": jewelled dragonflies over a garden of florets and small butterflies.

Theme: dragonflies with four slim wings (marquise stones, or openwork "leaded glass" at the tiara), a
round-stone thorax, big metal eyes and a long segmented body; small butterflies and five-petal florets
around them. Airy and light. Palette: aqua (fore wings), mint (hind wings), lavender (thorax, florets,
butterflies), white accents. One motif family at a ladder of scales:
  XL  fore wings marquise 8x4, hind 6x3, 3 mm thorax, 11 mm body   (statement, pendant, tiara centre)
  L   fore wings marquise 6x3, hind 5x2.5, 2.5 mm thorax, 9 mm body (cuff, tiara, bypass)
  M   fore wings marquise 5x2.5, hind 4x2, 2 mm thorax, 7.5 mm body (toi et moi, stations, drops)
  S   metal wings 4.4x1.7 with a raised vein, 1.5 mm thorax, 6 mm body (stacker, studs, bangle, anklet)
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import types
import shapely.ops as so
import jlib as _J
from pieces import *  # noqa: F401,F403

SET = 's36'
THEME = 'Dragonfly Garden'

# wings: ('stone', fore (l, w), hind (l, w)) or ('metal'|'open', fore (l, w), hind (l, w)); thorax d; body length; eye r
DFLY = dict(XL=dict(wing='stone', fore=(8, 4), hind=(6, 3), thorax=3.0, body=11.0, eye=0.85, seg=0.95, root=1.25),
            L=dict(wing='stone', fore=(6, 3), hind=(5, 2.5), thorax=2.5, body=9.0, eye=0.8, seg=0.85, root=1.05),
            M=dict(wing='stone', fore=(5, 2.5), hind=(4, 2), thorax=2.0, body=7.5, eye=0.72, seg=0.78, root=0.9),
            S=dict(wing='metal', fore=(4.4, 1.7), hind=(3.9, 1.5), thorax=1.5, body=6.0, eye=0.62, seg=0.66, root=0.75),
            OL=dict(wing='open', fore=(9.5, 3.8), hind=(8.5, 3.4), thorax=2.5, body=9.5, eye=0.8, seg=0.85, root=1.05))
WING_ANGS = (0, 90, 180, 270)


def wpr(w):
    return 0.5 if w <= 2.5 else 0.55 if w <= 3 else 0.6


FLORET = dict(M=(3.0, 2.7, 2.0), S=(2.3, 2.1, 1.5))
FORE_A, HIND_A = 18.0, -20.0     # wing angles from the body's cross axis (deg); fore wings sweep forward

# ------------------------------------------------------------------ marquise wing heads
# jlib's stock fancy head scales its prongs to the marquise width, so 4x2 to 6x3 wing stones measured
# 10-24 % thin metal (prongs under 0.5 mm). These heads are copied from s04 (Marquise Daisy): fixed
# 0.5-0.6 mm prongs, a solid gallery, and a domed metal cabochon for the no-gem variant.

class MarqD(tuple):
    """(length, width) of a marquise seat that also carries its prong plan through Layout/Seat."""

    def __new__(cls, L, W, angs, pr):
        t = super().__new__(cls, (L, W))
        t.angs, t.pr = angs, pr
        return t


def _prong_xy(L, W, angs, pr):
    poly = fancy_outline('marquise', L, W, 64)
    out = []
    for a in angs:
        a = math.radians(a)
        q = poly.exterior.intersection(sg.LineString([(0, 0), (3 * L * math.cos(a), 3 * L * math.sin(a))]))
        if q.geom_type == 'MultiPoint':
            q = max(q.geoms, key=lambda g: g.distance(sg.Point(0, 0)))
        q = np.array([q.x, q.y])
        out.append(q + q / (np.linalg.norm(q) + 1e-9) * (pr - 0.22))
    return out


def _head(L, W, angs, pr):
    poly = fancy_outline('marquise', L, W, 64)
    m = min(L, W)
    base_z, top_z = -(0.43 * m + 0.6), 0.12 * m + 0.3
    parts = []
    for top in _prong_xy(L, W, angs, pr):
        bot = top * 0.42
        knee = M.sphere(pr, 14).translate([top[0], top[1], -0.25 * m])
        parts.append(M.batch_hull([M.sphere(pr, 14).translate([bot[0], bot[1], base_z]), knee]))
        parts.append(M.batch_hull([knee, M.sphere(pr, 14).translate([top[0], top[1], top_z])]))
    parts.append(plate(sa.scale(poly, 0.9, 0.9, origin=(0, 0)), 0.7, -0.27 * m - 0.8, refine=None))  # solid gallery
    parts.append(plate(sa.scale(poly, 0.45, 0.45, origin=(0, 0)).buffer(pr), 2.4, base_z - 1.8, refine=None))
    return union(parts)


def _cutter(L, W):
    poly = fancy_outline('marquise', L, W, 64)
    m = min(L, W)
    big, hole = poly.buffer(0.03), sa.scale(poly, 0.42, 0.42, origin=(0, 0))
    return union([M.hull_points(np.concatenate([_J._poly_pts(big, -0.01 * m), _J._poly_pts(big, 0.7 * m),
                                                _J._poly_pts(hole, -0.27 * m)])),
                  M.hull_points(np.concatenate([_J._poly_pts(hole, -0.26 * m), _J._poly_pts(hole, -(m + 1.6))]))])


def _dome(L, W, angs, pr):
    """no-gem version: a smooth domed metal cabochon of the marquise outline in the same head."""
    poly = fancy_outline('marquise', L, W, 64)
    m = min(L, W)
    layers = [_J._poly_pts(sa.scale(poly, 0.6, 0.6, origin=(0, 0)), -(0.43 * m)), _J._poly_pts(poly, -0.02 * m)]
    for ph in np.linspace(0.15, 1.45, 9):
        layers.append(_J._poly_pts(sa.scale(poly, math.cos(ph), math.cos(ph), origin=(0, 0)), 0.3 * m * math.sin(ph)))
    return union([M.hull_points(np.concatenate(layers)), _head(L, W, angs, pr)])


def finish(piece):
    """Swap the stock fancy head for the shared-prong head on every MarqD seat of a built piece."""
    def build(self, gems=True):
        metal = union(self.metal)
        cuts, stones, adds = list(self.cutters), [], []
        for s in self.seats:
            T = s.frame
            if isinstance(s.d, MarqD):
                L, W = s.d
                if gems:
                    adds.append(_head(L, W, s.d.angs, s.d.pr).transform(T))
                    cuts.append(_cutter(L, W).transform(T))
                    stones.append((_J.fancy_stone('marquise', L, W).transform(T), s))
                else:
                    adds.append(_dome(L, W, s.d.angs, s.d.pr).transform(T))
            elif gems:
                add, cut, stone = _J.seat_parts(s)
                if add is not None:
                    adds.append(add)
                cuts.append(cut)
                stones.append((stone, s))
            else:
                adds.append(_J.bead_parts(s))
        metal = union([metal] + adds)
        if cuts:
            metal = metal - union(cuts)
        if self.finger_cut is not None:
            metal = metal - self.finger_cut
        metal, self.bridges = _J.bridge_components(metal)
        return metal, stones
    piece.build = types.MethodType(build, piece)
    return piece



def _wing_outline(l_, w_):
    """Slim dragonfly wing: a long rounded blade, a little wider toward the tip, root at the origin, along +x."""
    xs = np.linspace(0, l_, 48)
    u = xs / l_
    half = np.maximum(0.42, w_ / 2 * np.sin(np.pi * np.clip(0.08 + 0.92 * u, 0, 1)) ** 0.45 * (0.78 + 0.22 * u))
    pts = list(zip(xs, half)) + list(zip(xs[::-1], -half[::-1]))
    return sg.Polygon(pts).buffer(0.25).buffer(-0.25)


def dragonfly(L, size='M', x=0.0, y=0.0, rot=0.0, fore='aqua', hind='mint', thorax='lavender', hang=0.0, t=0.95):
    """Dragonfly in the local frame, head toward +y (rot=90 points the head to -x, rot=-90 to +x).
    hang > 0 adds a stem from the head up by that much (for a bail or ear-wire loop on the centre line)."""
    P = DFLY[size]
    style, root, td = P['wing'], P['root'], P['thorax']
    metal, seats, flat = [], [], []
    yf, yh = td * 0.42, -td * 0.42                      # fore / hind wing roots on the thorax
    for side in (1, -1):
        for (yr, ang, (l_, w_), col) in ((yf, FORE_A, P['fore'], fore), (yh, HIND_A, P['hind'], hind)):
            a = math.radians(ang)
            rx = side * root
            dirx, diry = side * math.cos(a), math.sin(a)
            rotd = math.degrees(math.atan2(diry, dirx))
            if style == 'stone':
                dist = l_ / 2 + 0.35
                cx, cy = rx + dirx * dist, yr + diry * dist
                seats.append(dict(kind='prong', shape='marquise', d=MarqD(l_, w_, WING_ANGS, wpr(w_)), pos=(cx, cy, t + fz(w_)), rot=rotd, color=col))
                o = sa.scale(fancy_outline('marquise', l_, w_), 0.55, 0.5, origin=(0, 0)).buffer(0.55)
                flat.append(sa.translate(sa.rotate(o, rotd, origin=(0, 0)), cx, cy))
                flat.append(sg.LineString([(0, yr), (cx, cy)]).buffer(0.55, cap_style=1))
            else:
                o = _wing_outline(l_, w_)
                if style == 'open':
                    n = max(2, int(l_ / 2.3))
                    veins = [[(l_ * (i + 0.6) / (n + 0.4), -w_), (l_ * (i + 0.6) / (n + 0.4) + 0.5, w_)] for i in range(n)]
                    o = openwork(o, rim=0.85, vein_lines=veins, vein_w=0.85)
                o = sa.translate(sa.rotate(o, rotd, origin=(0, 0)), rx, yr)
                flat.append(o)
                flat.append(sg.LineString([(0, yr), (rx, yr)]).buffer(0.6, cap_style=1))
                if style == 'metal':     # raised vein along the wing
                    vx, vy = rx + dirx * (l_ * 0.8), yr + diry * (l_ * 0.8)
                    metal.append(capsule_chain([[rx, yr, t], [vx, vy, t]], 0.32, 8))
    metal.append(plate(so.unary_union(flat).buffer(0.2).buffer(-0.2), t, refine=None))
    # thorax: a round stone on a collar
    zc = t + 0.43 * td + 0.35
    metal.append(M.cylinder(zc, 0.36 * td + 0.45, 0.36 * td + 0.45, 32))
    seats.append(dict(kind='prong4' if td >= 2.5 else 'bezel', d=td, pos=(0, 0, zc), color=thorax))
    # head: two big eyes
    hy = td * 0.5 + P['eye'] * 0.8
    for sx in (-1, 1):
        metal.append(M.sphere(P['eye'], 20).scale([1, 1, 0.85]).translate([sx * P['eye'] * 0.62, hy, P['eye'] * 0.85]))
    # body: segmented abdomen on a core wire, tapering to the tail
    y0, bl, r0 = -td * 0.5 - 0.1, P['body'], P['seg']
    n = max(4, int(round(bl / (1.45 * r0))))
    core = 0.42
    metal.append(capsule_chain([[0, y0 + 0.4, core], [0, y0 - bl, core]], core, 10))
    for i in range(n):
        u = i / (n - 1)
        r = r0 * (1 - 0.42 * u)
        yy = y0 - r0 * 0.6 - u * (bl - r0 * 1.1)
        metal.append(M.sphere(r, 18).scale([1, 1.15, 0.85]).translate([0, yy, r * 0.85]))
    if hang:
        metal.append(capsule_chain([[0, hy, 0.55], [0, hy + hang, 0.55]], 0.55, 10))
    L.put(union(metal), seats, x=x, y=y, rot=rot)
    return dict(head_y=hy + P['eye'], tail_y=y0 - bl)


def bfly(L, span=8.0, x=0.0, y=0.0, rot=0.0, color='lavender', pattern='engraved', stone=1.5):
    """Small butterfly (head toward +y) with one body stone."""
    b, bs, info = butterfly3d(span, 'classic', pattern, 1.0, 1, stone, 1.5)
    for s in bs:
        s['color'] = color
    L.put(b, bs, x=x, y=y, rot=rot)
    return info


def flo(L, size='S', x=0.0, y=0.0, rot=0.0, color='lavender'):
    pl, pw, d = FLORET[size]
    b, bs = floret(d, 'bezel', color, 5, pl, pw)
    L.put(b, bs, x=x, y=y, rot=rot)


def stem(L, pts, r=0.5, z=0.5):
    L.put(capsule_chain([[p[0], p[1], z] for p in pts], r, 10))


# ------------------------------------------------------------------ rings (6)

@set_piece('s36-ring-statement', 'Dragonfly Garden Statement Ring', 'ring', SET,
           'A big jewelled dragonfly lying across the finger: aqua 8x4 and mint 6x3 marquise wings, lavender thorax.')
def build_s36_ring_statement(size=6.0):
    return finish(ring('s36-ring-statement', lambda L: dragonfly(L, 'XL', 2.0, 0, -90), size, 'taper', w_top=3.0))


@set_piece('s36-ring-toi-et-moi', 'Dragonfly & Butterfly Toi et Moi', 'ring', SET,
           'A marquise-wing dragonfly and a small lavender butterfly side by side on a split shank.')
def build_s36_ring_toi_et_moi(size=6.0):
    def lay(L):
        dragonfly(L, 'M', -3.0, 0, -90)
        bfly(L, 8.5, 5.6, 0.3, -20)
    return finish(ring('s36-ring-toi-et-moi', lay, size, 'split', gap_top=4.0))


@set_piece('s36-ring-cluster', 'Dragonfly Garden Posy Ring', 'ring', SET,
           'A posy cluster: a lavender-centred blossom ringed by aqua and mint florets.')
def build_s36_ring_cluster(size=6.0):
    def lay(L):
        b, bs = blossom(3.0, 'prong4', 'lavender', 5, 4.0, 3.6, HEART, 12)
        for (s, a, r, c) in (('M', 90, 5.6, 'aqua'), ('M', 270, 5.6, 'mint'), ('S', 20, 5.3, 'mint'),
                             ('S', 160, 5.3, 'aqua'), ('S', 200, 5.3, 'lavender'), ('S', 340, 5.3, 'lavender')):
            flo(L, s, r * math.cos(math.radians(a)) * 1.1, r * math.sin(math.radians(a)) * 0.75, a, c)
        L.put(b, bs, z=0.25)
    return finish(ring('s36-ring-cluster', lay, size, 'taper', w_top=3.0))


@set_piece('s36-ring-half-eternity', 'Dragonfly Garden Half-Eternity Band', 'ring', SET,
           'Half band of nine small florets in aqua, mint and lavender.')
def build_s36_ring_half_eternity(size=6.0):
    def lay(L):
        cols = ['aqua', 'mint', 'lavender']
        for i in range(9):
            flo(L, 'S', (i - 4) * 2.75, 0, i * 37, cols[i % 3])
    return finish(ring('s36-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5))


@set_piece('s36-ring-stacker', 'Dragonfly Stacker', 'ring', SET,
           'Dainty band with one little metal-winged dragonfly and a lavender thorax stone.')
def build_s36_ring_stacker(size=6.0):
    return finish(ring('s36-ring-stacker', lambda L: dragonfly(L, 'S', 1.0, 0.6, -62), size, 'slim',
                w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5))


@set_piece('s36-ring-bypass', 'Dragonfly Bypass Ring', 'ring', SET,
           'Open bypass: a marquise-wing dragonfly at one end, a lavender floret at the other.')
def build_s36_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); dragonfly(L, 'M', 0, 0, -90); return union(L.parts), L.seats
    def end_b():
        L = Layout(); flo(L, 'M', 0, 0, 0, 'lavender'); L.put(leaf(3.0, 1.6), x=2.6, y=-2.2, rot=-60)
        return union(L.parts), L.seats
    return finish(bypass('s36-ring-bypass', size, end_a, end_b, leaves=False))


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s36-cuff', 'Dragonfly Garden Cuff', 'bracelet', SET,
           'Cuff with a jewelled dragonfly in the centre, butterflies and florets drifting out to each side.')
def build_s36_cuff(size=None):
    def lay(L):
        dragonfly(L, 'L', 2.5, 0, -90)
        for sx in (-1, 1):
            flo(L, 'M', sx * 12.5, 1.2 * sx, sx * 20, 'lavender')
            bfly(L, 8.0, sx * 19.0, -0.6, sx * -70)
            flo(L, 'S', sx * 25.0, 0.8, 0, 'mint')
            stem(L, [(sx * 8.8, 0), (sx * 27, 0)], 0.5, 0.5)
    return finish(cuff('s36-cuff', lay, w=4.0, t=1.7))


@set_piece('s36-bangle', 'Dragonfly Garden Bangle', 'bracelet', SET,
           'Slim closed bangle with four little dragonflies flying round it between florets.')
def build_s36_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        C = 2 * math.pi * R
        for i in range(8):
            x = (i * C / 8 + math.pi * R) % C - math.pi * R
            if i % 2 == 0:
                dragonfly(L, 'S', x, 0.3, -62)
            else:
                flo(L, 'M', x, 0, i * 30, 'aqua' if i % 4 == 1 else 'lavender')
    return finish(bangle('s36-bangle', lay, w=2.6, t=1.6))


@set_piece('s36-chain-bracelet', 'Dragonfly Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one marquise-wing dragonfly station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s36_chain_bracelet(size=None):
    return finish(station('s36-chain-bracelet', 'bracelet', lambda L: dragonfly(L, 'M', 1.6, 0, -90)))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s36-pendant', 'Dragonfly Garden Pendant', 'necklace', SET,
           'Large jewelled dragonfly pendant over a lavender floret, on an 18 in chain.', bom=BOM['necklace18'])
def build_s36_pendant(size=None):
    def lay(L):
        dragonfly(L, 'XL', 0, 0, 0, hang=3.2)
    return finish(pendant('s36-pendant', lay))


@set_piece('s36-station-necklace', 'Dragonfly Garden Station Necklace', 'necklace', SET,
           'Bar of a small dragonfly between two florets, on a 16 in chain (stations at each end).',
           bom=BOM['necklace16'])
def build_s36_station_necklace(size=None):
    def lay(L):
        dragonfly(L, 'M', 1.6, 0, -90)
        flo(L, 'S', -9.6, 0, 0, 'lavender'); flo(L, 'S', 9.4, 0, 36, 'mint')
    return finish(station('s36-station-necklace', 'necklace', lay))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s36-studs', 'Dragonfly Studs', 'earrings', SET,
           'Little metal-winged dragonfly studs (pair) with lavender thorax stones.', bom=BOM['stud'], qty=2)
def build_s36_studs(size=None):
    return finish(earring('s36-studs', lambda L: dragonfly(L, 'S', 0, 0, 0), 'stud'))


@set_piece('s36-drops', 'Dragonfly Drops', 'earrings', SET,
           'Marquise-wing dragonflies hanging from a small floret (pair) on ear wires.', bom=BOM['drop'], qty=2)
def build_s36_drops(size=None):
    def lay(L):
        info = dragonfly(L, 'M', 0, 0, 0, hang=2.4)
        flo(L, 'S', 0, info['head_y'] + 2.3, 0, 'lavender')
    return finish(earring('s36-drops', lay, 'drop'))


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s36-anklet', 'Dragonfly Anklet', 'anklet', SET,
           'Anklet chain with a little dragonfly station (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s36_anklet(size=None):
    return finish(station('s36-anklet', 'anklet', lambda L: dragonfly(L, 'S', 0.8, 0.5, -62)))


@set_piece('s36-tiara', 'Dragonfly Garden Tiara', 'tiara', SET,
           'A jewelled dragonfly rising from a garden of florets, with openwork dragonflies and butterflies '
           'either side, for a stock tiara band.', bom=BOM['tiara'])
def build_s36_tiara(size=None):
    def lay(L):
        # centre: XL dragonfly, head up
        dragonfly(L, 'XL', 0, 17.0, 0)
        stem(L, [(0, 1.0), (0, 6.0)], 0.6)
        for sx in (-1, 1):
            flo(L, 'M', sx * 5.2, 5.2, sx * 20, 'aqua')
            stem(L, [(sx * 4.6, 1.0), (sx * 5.0, 4.0)], 0.55)
        # openwork dragonflies flying outward
        for sx in (-1, 1):
            dragonfly(L, 'OL', sx * 24.0, 11.0, sx * -55, fore='aqua', hind='mint')
            stem(L, [(sx * 24.0, 1.0), (sx * 24.0, 7.0)], 0.55)
            bfly(L, 9.0, sx * 44.0, 7.0, sx * -20)
            stem(L, [(sx * 44.0, 1.0), (sx * 44.0, 3.5)], 0.55)
        # florets along the rail
        for x in (-56, -36, -12, 12, 36, 56):
            ax = abs(x)
            s = 'M' if ax < 40 else 'S'
            h = 4.0 if ax < 40 else 3.2
            flo(L, s, x, h, x * 7, 'lavender' if ax in (12, 56) else 'mint')
            stem(L, [(x, 1.0), (x, h - 1.0)], 0.55)
    return finish(tiara('s36-tiara', lay))
