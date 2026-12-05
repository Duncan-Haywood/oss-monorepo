"""Set s28, "Hogarth Curve": the flower arranger's S-curve, the "line of beauty".

Every piece is one graceful S-shaped stem (a 1 mm round wire) carrying a spray of blossoms, buds and
leaves: the biggest bloom sits at the crossing point in the middle of the S, smaller florets crowd in
beside it, and the spray thins out along both arms to leaves and closed buds at the tips. The stem
curve is y = sin(pi t)(1 - t^2), so both ends leave along the axis (loops and bails sit on the line)
and the two lobes swell near the centre.
Scale ladder (petal length, petal width, centre stone; leaf length x width; bud length):
  XL  blossom 5.0 / 4.4 / 4.0 mm, leaf 5.0 x 2.6   (statement ring, pendant, cuff and tiara centre)
  L   blossom 3.8 / 3.4 / 3.0 mm, leaf 4.2 x 2.2   (cluster, toi et moi, bypass, bangle, drops)
  M   floret  3.0 / 2.7 / 2.0 mm, leaf 3.5 x 1.9   (bands, studs, stations)
  S   floret  2.3 / 2.1 / 1.5 mm, leaf 2.8 x 1.55  (stacker, eternity, anklet, tips of every spray)
Palette: pink (focal blooms), peach (middle florets), champagne (small florets at the tips).
"""
from pieces import *  # noqa: F401,F403

SET = 's28'
THEME = 'Hogarth Curve'
SCALE = dict(XL=(5.0, 4.4, 4.0), L=(3.8, 3.4, 3.0), M=(3.0, 2.7, 2.0), S=(2.3, 2.1, 1.5))
LEAF = dict(XL=(5.0, 2.6), L=(4.2, 2.2), M=(3.5, 1.9), S=(2.8, 1.55))
BUD = dict(L=(3.4, 1.15), M=(2.8, 0.95), S=(2.3, 0.8))      # length, base radius
COLOR = dict(XL='pink', L='pink', M='peach', S='champagne')
_SMAX = max(math.sin(math.pi * t) * (1 - t * t) for t in np.linspace(0, 1, 2001))


# ------------------------------------------------------------------ the line of beauty

class SCurve:
    """S-shaped stem from (-half, 0) to (half, 0) in its own frame, lobes +-amp, then rotated by `rot`
    degrees and moved to (x0, y0). t runs -1..1; t = 0 is the crossing point at the centre."""

    def __init__(self, half, amp, x0=0.0, y0=0.0, rot=0.0):
        self.half, self.amp, self.x0, self.y0 = half, amp, x0, y0
        self.c, self.s, self.rot = math.cos(math.radians(rot)), math.sin(math.radians(rot)), rot

    def local(self, t):
        return self.half * t, -self.amp * math.sin(math.pi * t) * (1 - t * t) / _SMAX

    def pt(self, t, off=0.0):
        """point at t, moved `off` mm along the left-hand normal."""
        x, y = self.local(t)
        a = math.radians(self.ang(t) - self.rot)
        x, y = x - off * math.sin(a), y + off * math.cos(a)
        return self.x0 + self.c * x - self.s * y, self.y0 + self.s * x + self.c * y

    def ang(self, t, e=1e-4):
        (x0, y0), (x1, y1) = self.local(t - e), self.local(t + e)
        return math.degrees(math.atan2(y1 - y0, x1 - x0)) + self.rot

    def stem(self, L, r=0.5, t0=-1.0, t1=1.0, z=None):
        n = max(12, int(self.half * abs(t1 - t0) / 0.4))
        z = r if z is None else z
        L.put(capsule_chain([[*self.pt(t), z] for t in np.linspace(t0, t1, n)], r, 10))


def bloom(L, size, x, y, rot=0.0, color=None, z=0.0, double=None):
    pl, pw, d = SCALE[size]
    color = color or COLOR[size]
    if size in ('S', 'M'):
        b, bs = floret(d, 'bezel', color, 5, pl, pw)          # flat at small sizes: casts cleanly
    else:
        b, bs = blossom(d, 'prong4', color, 5, pl, pw, ROUND, 12, layers2=(size == 'XL') if double is None else double)
    L.put(b, bs, x=x, y=y, z=z, rot=rot)


def bud_metal(size):
    ln, r = BUD[size]
    body = M.batch_hull([M.sphere(r, 20).translate([0, 0, r * 0.8]),
                         M.sphere(r * 0.42, 14).translate([ln - r * 0.42, 0, r * 0.62])])
    body = body.scale([1, 1, 0.85])
    # a little round calyx where the bud meets the stem
    return union([body, M.sphere(r * 0.75, 16).scale([1, 1, 0.8]).translate([-r * 0.55, 0, r * 0.6])])


def put_bud(L, size, x, y, ang):
    L.put(bud_metal(size), x=x, y=y, rot=ang)


def put_leaf(L, size, x, y, ang, z=0.0):
    l, w = LEAF[size]
    L.put(leaf(l, w, 0.0, 4), x=x, y=y, z=z, rot=ang)


def spray(L, C, items, stem_r=0.5, stem=(-1.0, 1.0), double=None):
    """Dress an S-curve. items: (t, what, size, off[, extra]) with what in bloom/bud/leaf.
    off: mm off the stem (normal); leaves take `extra` = splay in degrees (+ left of the stem's way out),
    buds and leaves point away from the centre of the S along the stem."""
    for rng in ([stem] if stem and not isinstance(stem[0], tuple) else (stem or [])):
        C.stem(L, stem_r, *rng)   # several ranges leave the stem out under a big bloom's seat
    for it in items:
        t, what, size, off = it[:4]
        x, y = C.pt(t, off)
        out = C.ang(t) + (0 if t >= 0 else 180)
        if what == 'bloom':
            bloom(L, size, x, y, rot=t * 97 + off * 13, double=double)
        elif what == 'bud':
            put_bud(L, size, x, y, out + (it[4] if len(it) > 4 else 0))
        else:
            put_leaf(L, size, x, y, out + (it[4] if len(it) > 4 else 0))


def mirror(items):
    """the same dressing on both arms (t -> -t; lobes swap sides, so the offsets flip too)."""
    out = list(items)
    for it in items:
        if it[0] != 0:
            q = list(it)
            q[0], q[3] = -it[0], -it[3]
            if len(q) > 4:
                q[4] = -q[4]
            out.append(tuple(q))
    return out


def loops_at(C, loop_r=1.1, z=0.5):
    """chain loops on the axis just past both stem ends, each tied to the stem by a short bar."""
    parts = []
    for t in (-1.0, 1.0):
        x, y = C.pt(t)
        a = math.radians(C.ang(t) + (0 if t > 0 else 180))
        cx, cy = x + (loop_r - 0.15) * math.cos(a), y + (loop_r - 0.15) * math.sin(a)
        parts.append(jump_loop(cx, cy, z, loop_r))
        parts.append(capsule_chain([[x - 0.6 * math.cos(a), y - 0.6 * math.sin(a), z], [cx - 0.6 * math.cos(a), cy - 0.6 * math.sin(a), z]], 0.5, 10))
    return parts


def s_station(name, kind, layout, C, loop_r=1.1):
    return flat_piece(name, kind, layout, loops_at(C, loop_r))


def s_pendant(name, layout, C, bail_r=1.6):
    """bail standing up off the top end of a vertical S (hole along x for the chain)."""
    x, y = C.pt(1.0)
    bail = CS([superellipse(bail_r, 0, 0.55, 0.55, 2, 16)]).revolve(40).rotate([0, 90, 0]) \
        .translate([x, y + bail_r + 0.1, bail_r * 0.55])
    stem = capsule_chain([[x, y - 1.0, 0.55], [x, y + 0.6, 0.6]], 0.6, 10)
    return flat_piece(name, 'necklace', layout, [bail, stem])


def s_drop(name, layout, C):
    x, y = C.pt(1.0)
    return flat_piece(name, 'earrings', layout, [jump_loop(x, y + 1.0, 0.5, 1.05, 0.45),
                                                 capsule_chain([[x, y - 0.8, 0.5], [x, y + 0.3, 0.5]], 0.5, 10)])


# ------------------------------------------------------------------ rings (6)

@set_piece('s28-ring-statement', 'Hogarth Statement Ring', 'ring', SET,
           'A big pink blossom at the heart of an S-shaped spray of florets, leaves and closed buds that sweeps across the finger.')
def build_s28_ring_statement(size=6.0):
    def lay(L):
        C = SCurve(10.5, 3.6)
        spray(L, C, mirror([(0, 'bloom', 'XL', 0), (0.52, 'leaf', 'M', 0, 30), (0.66, 'bloom', 'S', 0.1),
                            (0.86, 'bud', 'S', 0)]), stem=(-0.86, 0.86))
    return ring('s28-ring-statement', lay, size, 'taper', w_top=2.8)


@set_piece('s28-ring-cluster', 'Hogarth Cluster Ring', 'ring', SET,
           'Cocktail cluster: a pink blossom crowded by peach and champagne florets, all tumbling along one S.')
def build_s28_ring_cluster(size=6.0):
    def lay(L):
        C = SCurve(8.0, 2.2)
        spray(L, C, mirror([(0, 'bloom', 'L', 0), (0.42, 'bloom', 'M', 0.4), (0.7, 'bloom', 'S', -0.3),
                            (0.92, 'bud', 'S', 0, 10), (0.38, 'leaf', 'S', -0.4, -65)]), stem=(-0.92, 0.92))
    return ring('s28-ring-cluster', lay, size, 'split', gap_top=4.0)


@set_piece('s28-ring-eternity', 'Hogarth Half-Eternity', 'ring', SET,
           'Half band of graduated florets riding a gentle S-wave stem, peach at the centre and champagne to the sides.')
def build_s28_ring_eternity(size=6.0):
    def lay(L):
        C = SCurve(14.0, 1.8)
        spray(L, C, [(0, 'bloom', 'M', 0), (0.34, 'bloom', 'S', 0), (-0.34, 'bloom', 'S', 0),
                     (0.64, 'bloom', 'S', 0), (-0.64, 'bloom', 'S', 0),
                     (0.18, 'leaf', 'S', 0.5, 55), (-0.18, 'leaf', 'S', -0.5, -55),
                     (0.49, 'leaf', 'S', -0.5, -55), (-0.49, 'leaf', 'S', 0.5, 55),
                     (0.86, 'leaf', 'S', 0, 0), (-0.86, 'leaf', 'S', 0, 0)], stem=(-0.86, 0.86))
    return ring('s28-ring-eternity', lay, size, 'slim', w_bot=1.7, w_top=2.0, t_bot=1.4, t_top=1.5)


@set_piece('s28-ring-stacker', 'Hogarth Stacker', 'ring', SET,
           'Dainty stacking band with a tiny S of stem: one champagne floret, a leaf on one arm and a bud on the other.')
def build_s28_ring_stacker(size=6.0):
    def lay(L):
        C = SCurve(5.6, 1.5)
        spray(L, C, [(0, 'bloom', 'S', 0), (0.55, 'leaf', 'S', 0, 0), (-0.62, 'bud', 'S', 0, 0)], stem_r=0.45,
              stem=(-0.62, 0.55))
    return ring('s28-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s28-ring-bypass', 'Hogarth Bypass Ring', 'ring', SET,
           'Open bypass that is itself the S: one end blooms pink with a bud, the other ends in a peach floret and a leaf.')
def build_s28_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); bloom(L, 'L', 0, 0); put_bud(L, 'S', -2.2, 2.6, 125); return union(L.parts), L.seats
    def end_b():
        L = Layout(); bloom(L, 'M', 0, 0, 20); put_leaf(L, 'M', 2.2, -0.9, -15); return union(L.parts), L.seats
    return bypass('s28-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s28-ring-toi-et-moi', 'Hogarth Toi et Moi', 'ring', SET,
           'Two pink blossoms, one in each lobe of an S-shaped stem, with leaves along the stem between them.')
def build_s28_ring_toi_et_moi(size=6.0):
    def lay(L):
        C = SCurve(9.5, 3.0)
        spray(L, C, mirror([(0.42, 'bloom', 'L', 0), (0.08, 'leaf', 'S', 0, 70), (0.76, 'leaf', 'S', 0, 0)]),
              stem=(-0.86, 0.86))
    return ring('s28-ring-toi-et-moi', lay, size, 'taper', w_top=2.6)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s28-cuff', 'Hogarth Cuff', 'bracelet', SET,
           'Cuff carrying one long S-spray: a large pink bloom at the centre, florets thinning to leaves and buds at each end.')
def build_s28_cuff(size=None):
    def lay(L):
        C = SCurve(28.0, 4.6)
        spray(L, C, mirror([(0, 'bloom', 'XL', 0), (0.2, 'bloom', 'L', 0.3), (0.34, 'bloom', 'M', -0.6),
                            (0.5, 'bloom', 'M', 0), (0.66, 'bloom', 'S', 0),
                            (0.28, 'leaf', 'M', 1.0, 60), (0.42, 'leaf', 'M', -0.8, -60), (0.58, 'leaf', 'S', 0.6, 50),
                            (0.76, 'leaf', 'S', -0.5, -40), (0.88, 'bud', 'S', 0)]),
              stem=(-0.88, 0.88))
    return cuff('s28-cuff', lay, w=4.0, t=1.7)


@set_piece('s28-bangle', 'Hogarth Bangle', 'bracelet', SET,
           'Closed bangle (64 mm, slips over the hand) with an S-spray of blossoms and buds across the front.')
def build_s28_bangle(size=None):
    def lay(L):
        C = SCurve(24.0, 3.4)
        spray(L, C, mirror([(0, 'bloom', 'L', 0), (0.24, 'bloom', 'M', 0), (0.46, 'bloom', 'S', 0),
                            (0.37, 'leaf', 'S', -0.6, -55), (0.63, 'leaf', 'S', 0.5, 45), (0.82, 'bud', 'S', 0)]),
              stem=(-0.82, 0.82))
    return bangle('s28-bangle', lay, w=3.0, t=1.6)


@set_piece('s28-chain-bracelet', 'Hogarth Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one cast S-spray station, its stem running straight into the chain at both ends.',
           bom=BOM['chain_bracelet'])
def build_s28_chain_bracelet(size=None):
    C = SCurve(9.0, 1.8)
    def lay(L):
        spray(L, C, mirror([(0, 'bloom', 'M', 0), (0.45, 'bloom', 'S', 0), (0.72, 'leaf', 'S', 0.3, 35)]))
    return s_station('s28-chain-bracelet', 'bracelet', lay, C)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s28-pendant', 'Hogarth Pendant', 'necklace', SET,
           'A hanging S-spray on an 18 in chain: pink focal bloom, florets, leaves and a bud trailing to the tip.',
           bom=BOM['necklace18'])
def build_s28_pendant(size=None):
    C = SCurve(14.0, 3.4, rot=90)
    def lay(L):
        spray(L, C, [(0, 'bloom', 'XL', 0), (0.45, 'bloom', 'M', 0), (-0.42, 'bloom', 'M', 0),
                     (0.7, 'leaf', 'S', 0, 35), (-0.66, 'bloom', 'S', 0), (-0.25, 'leaf', 'S', 0.5, -60),
                     (-0.84, 'leaf', 'S', 0, -30), (-0.95, 'bud', 'S', 0)],
              stem=(-0.95, 1.0), double=False)
    return s_pendant('s28-pendant', lay, C)


@set_piece('s28-station-necklace', 'Hogarth Station Necklace', 'necklace', SET,
           'A 30 mm S-spray bar on a 16 in chain: pink bloom at the centre, graduated florets and leaves to each end.',
           bom=BOM['necklace16'])
def build_s28_station_necklace(size=None):
    C = SCurve(15.0, 2.2)
    def lay(L):
        spray(L, C, mirror([(0, 'bloom', 'L', 0), (0.3, 'bloom', 'M', 0.2), (0.52, 'bloom', 'S', 0),
                            (0.41, 'leaf', 'S', -0.5, -55), (0.68, 'leaf', 'S', 0.5, 45), (0.84, 'bud', 'S', 0, 0)]))
    return s_station('s28-station-necklace', 'necklace', lay, C)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s28-studs', 'Hogarth Studs', 'earrings', SET,
           'A peach floret with a leaf curling off one side and a bud off the other: a tiny S (pair).',
           bom=BOM['stud'], qty=2)
def build_s28_studs(size=None):
    def lay(L):
        C = SCurve(5.0, 1.6, rot=35)
        spray(L, C, [(0, 'bloom', 'M', 0), (0.5, 'leaf', 'S', 0, 0), (-0.55, 'bud', 'S', 0, 0)], stem_r=0.45,
              stem=(-0.55, 0.5))
    return earring('s28-studs', lay, 'stud')


@set_piece('s28-drops', 'Hogarth Drops', 'earrings', SET,
           'A falling S-spray on ear wires: pink blossom, a champagne floret, a leaf and a bud at the tip (pair).',
           bom=BOM['drop'], qty=2)
def build_s28_drops(size=None):
    C = SCurve(9.5, 2.0, rot=90)
    def lay(L):
        spray(L, C, [(0.05, 'bloom', 'L', 0), (0.5, 'leaf', 'S', 0.2, 35), (-0.42, 'bloom', 'S', 0),
                     (-0.66, 'leaf', 'S', 0.3, 30), (-0.86, 'bud', 'S', 0)], stem=(-0.86, 1.0))
    return s_drop('s28-drops', lay, C)


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s28-anklet', 'Hogarth Anklet', 'anklet', SET,
           'Anklet chain (9 in for a 7.5 in ankle) with a small S-spray station: champagne florets and leaves.',
           bom=BOM['anklet'])
def build_s28_anklet(size=None):
    C = SCurve(7.0, 1.5)
    def lay(L):
        spray(L, C, [(0, 'bloom', 'S', 0), (0.48, 'leaf', 'S', 0.2, 30), (-0.48, 'leaf', 'S', -0.2, -30)], stem_r=0.45)
    return s_station('s28-anklet', 'anklet', lay, C)


@set_piece('s28-tiara', 'Hogarth Tiara', 'tiara', SET,
           'Two S-curves rise from the temples to meet in a crest of blossoms at the centre front, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s28_tiara(size=None):
    def lay(L):
        H, h0, X = 17.0, 4.0, 60.0
        def hgt(x):
            u = 1 - abs(x) / X
            return h0 + (H - h0) * u * u * (3 - 2 * u)
        xs = np.linspace(-X, X, 241)
        L.put(capsule_chain([[x, hgt(x), 0.55] for x in xs], 0.6, 10))
        def slope(x):
            return math.degrees(math.atan2(hgt(x + 0.3) - hgt(x - 0.3), 0.6))
        # posts down to the rail
        for x in (-52, -40, -28, -16, 16, 28, 40, 52):
            L.put(capsule_chain([[x, 1.0, 0.55], [x, hgt(x) - 0.8, 0.55]], 0.55, 10))
        L.put(capsule_chain([[0, 1.0, 0.55], [0, H - 3.0, 0.55]], 0.6, 10))
        bloom(L, 'XL', 0, H + 0.5)
        for sgn in (-1, 1):
            for ax, s, dy in ((8.5, 'L', 0.0), (16, 'L', -0.3), (23, 'M', 0.0), (30, 'M', 0.0), (37, 'M', 0.0),
                              (44, 'S', 0.0), (50, 'S', 0.0), (56, 'S', 0.0)):
                x = sgn * ax
                bloom(L, s, x, hgt(x) + dy, rot=x * 7)
            for ax, side in ((12.5, 1), (19.5, -1), (26.5, 1), (33.5, -1), (40.5, 1), (47, -1), (53, 1)):
                x = sgn * ax
                out = slope(x) + (0 if sgn > 0 else 180)
                put_leaf(L, 'M' if ax < 30 else 'S', x, hgt(x), out + side * sgn * 50)
            put_bud(L, 'S', sgn * X, hgt(sgn * X), 0 if sgn > 0 else 180)
    return tiara('s28-tiara', lay)
