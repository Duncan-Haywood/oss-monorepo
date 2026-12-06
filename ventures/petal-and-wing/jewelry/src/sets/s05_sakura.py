"""Set s05, "Sakura": cherry blossom on gnarled twig branches.

Theme: five-petal cherry blossoms on knotty, tapering twigs, with round-stone buds cradled in pointed sepals
and small young leaves. Soft pink and blush stones, champagne hearts in the big pear-stone blossoms.
One motif family at a ladder of scales, so every piece reads as the same branch in bloom:
  XL  pear-stone blossom: five 6x4 pear petals round a 2.5 mm centre  (statement ring, pendant, cuff, tiara)
  L   pear-stone blossom: five 5x3 pear petals round a 2 mm centre    (cluster, bypass, drops, cuff, tiara)
  M   metal blossom: five notched 4.0 mm petals, 2.5 mm centre         (toi et moi, studs, bangle, stations)
  S   flat floret: five notched 3.0 mm petals, 2 mm centre            (half eternity, stations, tiara)
  XS  flat floret: five 2.3 mm petals, 1.5 mm centre                  (stacker, anklet, tiara ends)
  bud round stone (1.8-3 mm) in a low cup with sepals; twig = tapering, slightly lumpy wire (>= 0.9 mm).
The gnarled branch band (uneven limb + a thin shoot twining round it + knots) is the set's signature: it is
the shank of the statement ring and stacker, the closed bangle and the cuff.
Helpers adapted from new/b06.py (cherry branch).
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

SET = 's05'
THEME = 'Sakura'
METAL = dict(M=(4.0, 3.6, 2.5), S=(3.0, 2.7, 2.0), XS=(2.3, 2.1, 1.5))
PEAR = dict(XL=dict(pl=6, pw=4, r=3.75, center_d=2.5), L=dict(pl=5, pw=3, r=3.1, center_d=2.0))
PINKS = ('pink', 'blush', 'pink', 'pink', 'blush')


# ------------------------------------------------------------------ motifs

def _s05_wob(th, terms):
    return sum(a * np.sin(k * th + ph) for a, k, ph in terms)


def s05_branch_band(Ri, r0=0.85, shoot=True, knots=True, n=720):
    """closed gnarled branch round the finger (or wrist): uneven limb that wanders along y, an optional thinner
    shoot twining round it, and a few knots. Inner face rests on Ri. Returns (metal, Rtop)."""
    W1 = [(0.10, 3, 0.7), (0.07, 5, 2.1), (0.05, 9, 4.0)]
    W2 = [(0.45, 2, 0.3), (0.25, 5, 1.7)]

    def main(th):
        r = r0 + _s05_wob(th, W1)
        r = r + 0.10 * np.sin(th) ** 8 * (np.sin(th) > 0)
        return superellipse(Ri + r, _s05_wob(th, W2), r, r * 1.12, 2.2, 20)

    def sh(th):
        r_m = r0 + _s05_wob(th, W1)
        a = 5 * th + 1.3 * np.sin(2 * th + 0.5)
        rr = 0.48 + 0.05 * np.sin(4 * th)
        return superellipse(Ri + r_m + 0.6 * r_m * np.cos(a), _s05_wob(th, W2) + r_m * np.sin(a), rr, rr, 2, 14)

    parts = [sweep_closed(main, n)]
    if shoot:
        parts.append(sweep_closed(sh, n))
    if knots:
        for th, s in [(math.radians(200), 0.62), (math.radians(250), 0.55), (math.radians(318), 0.6),
                      (math.radians(-20), 0.5)]:
            r = r0 + _s05_wob(th, W1)
            rc = Ri + r + r * 0.55
            parts.append(M.sphere(s * r0 / 0.85, 16).scale([1, 1.3, 0.8])
                         .translate([rc * math.cos(th), _s05_wob(th, W2) + 0.35, rc * math.sin(th)]))
    return union(parts), Ri + 2 * r0


def twig(L, pts, r0=0.75, r1=0.5, z=0.15):
    """tapering, slightly lumpy twig through 2D points (never under 0.9 mm across)."""
    pts = np.asarray(pts, float)
    n = len(pts)
    rr = np.linspace(r0, r1, n) * (1 + 0.08 * np.sin(np.arange(n) * 2.3))
    P = np.c_[pts, np.full(n, z) + 0.12 * np.sin(np.arange(n) * 1.7)]
    L.put(capsule_chain(P, np.maximum(rr, 0.47), 12))


def pear_blossom(size='L', angles=None, colors=PINKS, center_color='champagne', plate_t=0.95):
    """pear-stone petals (points inward) round a round centre, with stamen grains; (metal, seats)."""
    q = PEAR[size]
    pl, pw, r, cd = q['pl'], q['pw'], q['r'], q['center_d']
    angles = angles or [90 + 72 * k for k in range(5)]
    m = min(pl, pw)
    seats, discs = [], [sg.Point(0, 0).buffer(cd * 0.4 + 0.75)]
    for i, a in enumerate(angles):
        x, y = r * math.cos(math.radians(a)), r * math.sin(math.radians(a))
        rot = a + 180
        seats.append(dict(kind='prong', shape='pear', d=(pl, pw), pos=(x, y, plate_t + fz(m)), rot=rot,
                          color=colors[i % len(colors)]))
        discs.append(sa.translate(sa.rotate(sa.scale(fancy_outline('pear', pl, pw), 0.55, 0.55, origin=(0, 0)), rot,
                                            origin=(0, 0)), x, y).buffer(0.6))
    seats.append(dict(kind='prong4', d=cd, pos=(0, 0, plate_t + fz(cd) + 0.45), color=center_color))
    base = so.unary_union(discs).buffer(0.3).buffer(-0.3)
    metal = [plate(base, plate_t, refine=None),
             M.cylinder(0.75, cd * 0.4 + 0.5, cd * 0.35, 32).translate([0, 0, plate_t - 0.1])]
    for i in range(len(angles)):
        a = angles[i] + ((angles[(i + 1) % len(angles)] - angles[i]) % 360) / 2
        rr = cd / 2 + 0.75
        metal.append(M.sphere(0.4, 12).translate([rr * math.cos(math.radians(a)), rr * math.sin(math.radians(a)),
                                                   plate_t + 0.25]))
    return union(metal), seats


def bloom(L, size='M', x=0.0, y=0.0, rot=0.0, color='pink', z=0.0, center='champagne', kind='prong4'):
    """the one blossom placer for the whole ladder (XL/L pear stones, M/S/XS notched metal petals)."""
    if size in PEAR:
        m, s = pear_blossom(size, colors=PINKS if color == 'pink' else ('blush', 'pink', 'blush', 'blush', 'pink'),
                            center_color=center)
    elif size == 'M':
        pl, pw, d = METAL[size]
        m, s = blossom(d, kind, color, 5, pl, pw, HEART, 12)
    else:
        pl, pw, d = METAL[size]
        m, s = floret(d, 'bezel', color, 5, pl, pw)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def bud(L, x, y, d=2.0, color='pink', back=180.0, sepals=3, z=0.0, plate_t=0.95):
    """round stone in a low cup cradled by pointed sepals that fan toward `back` (where the stalk comes from)."""
    parts = [plate(sg.Point(0, 0).buffer(d * 0.5 + 0.4), plate_t, refine=None)]
    for i in range(sepals):
        a = back + (i - (sepals - 1) / 2) * (50 if sepals <= 3 else 72)
        sep = petal_outline(d * 0.5 + 1.9, 1.5, a=0.6, b=0.9, base=-0.2)
        parts.append(plate(sa.rotate(sep, a, origin=(0, 0)), plate_t, refine=None))
    seats = [dict(kind='cup', d=d, pos=(0, 0, plate_t + 0.43 * d + 0.25 - 0.55), color=color)]
    L.put(union(parts), seats, x=x, y=y, z=z)


def s05_pear_head(L, W, pr=None):
    """jlib.fancy_head with sturdier prongs (at least 0.92 mm), the gallery rail dropped and widened and the prong
    tips a touch taller (adapted from b06): the stock 5x3 head reads as thin metal on flat pieces."""
    import jlib
    poly = fancy_outline('pear', L, W, 64)
    m = min(L, W)
    pr = max(prong_radius(m), 0.46) if pr is None else pr  # 5x3: 0.92 mm prongs, not 0.78 (thin-check flagged them)
    base_z = -(0.43 * m + 0.6)
    top_z = 0.12 * m + 0.3
    parts = []
    for q in jlib._prong_points('pear', poly, L, W):
        nrm = q / (np.linalg.norm(q) + 1e-9)
        top = q + nrm * (pr - 0.22)
        bot = q * 0.45
        knee = M.sphere(pr, 14).translate([top[0], top[1], -0.25 * m])
        parts.append(M.batch_hull([M.sphere(pr, 14).translate([bot[0], bot[1], base_z]), knee]))
        parts.append(M.batch_hull([knee, M.sphere(pr, 14).translate([top[0], top[1], top_z])]))
    gal = sa.scale(poly, 0.75, 0.75, origin=(0, 0))
    parts.append(plate(gal.difference(gal.buffer(-1.0)), 0.7, -0.3 * m - 1.15, refine=None))
    parts.append(plate(sa.scale(poly, 0.45, 0.45, origin=(0, 0)).buffer(pr), 2.4, base_z - 1.8, refine=None))
    return union(parts)


class S05Piece(Piece):
    """Piece whose prong-set pears use s05_pear_head (both variants); everything else as jlib."""

    def build(self, gems=True):
        import jlib
        metal = union(self.metal)
        cuts, stones, adds = list(self.cutters), [], []
        for s in self.seats:
            pear = s.shape_name == 'pear' and s.kind != 'bezel'
            if gems:
                add, cut, stone = seat_parts(s)
                if pear:
                    add = s05_pear_head(*s.d).transform(s.frame)
                if add is not None:
                    adds.append(add)
                cuts.append(cut)
                stones.append((stone, s))
            else:
                if pear:
                    adds.append(fancy_bead(jlib.Seat('bezel', s.d, s.frame, s.color, s.bead, 'pear')))
                    adds.append(s05_pear_head(*s.d).transform(s.frame))
                else:
                    adds.append(bead_parts(s))
        metal = union([metal] + adds)
        if cuts:
            metal = metal - union(cuts)
        if self.finger_cut is not None:
            metal = metal - self.finger_cut
        metal, self.bridges = bridge_components(metal)
        return metal, stones


def s05(p):
    """swap in the sturdier pear head (library builders create plain Pieces)."""
    p.__class__ = S05Piece
    return p


def sprig(L, x, y, rot, length=3.6, z=0.1):
    L.put(leaf(length, length * 0.53, 0.0, 6), x=x, y=y, rot=rot, z=z)


# ------------------------------------------------------------------ branch-shank builders

def branch_ring(name, layout, size=6.0, r0=0.85, shoot=True):
    Ri = us_size_to_inner_d(size) / 2
    p = Piece(name, 'ring', size)
    band, Rtop = s05_branch_band(Ri, r0, shoot)
    p.add(band)
    p.finger_cut = finger_cylinder(Ri)
    p.Ri, p.Rtop = Ri, Rtop
    L = Layout()
    layout(L)
    L.apply(p, Wrap(Rtop - 0.45))
    return p


def branch_bangle(name, layout, inner_d=None, r0=1.25):
    Ri = (inner_d or SIZES['bangle_inner_d']) / 2
    p = Piece(name, 'bracelet', None)
    band, Rtop = s05_branch_band(Ri, r0, True, True, 1400)
    p.add(band)
    p.finger_cut = finger_cylinder(Ri, 60)
    L = Layout()
    layout(L)
    L.apply(p, Wrap(Rtop - 0.5))
    return p, Rtop - 0.5


def branch_cuff(name, layout, wrist_mm=None, gap=27.0, r0=1.3):
    """open cuff forged as a gnarled branch, sized like pieces.cuff (inner perimeter = wrist + 12 mm)."""
    wrist_mm = wrist_mm or SIZES['wrist_mm']
    ax, az = ellipse_axes_for_perimeter(wrist_mm + 12.0)
    p = Piece(name, 'bracelet', None)
    ell = Ellipse(ax, az)
    half = ell.total / 2 - gap / 2
    p.ell, p.half = ell, half
    p.finger_cut = M.cylinder(90, 1.0, 1.0, 256, center=True).rotate([90, 0, 0]).scale([ax, 1, az])

    def rr(x):
        u = x / half
        return r0 * (1 - 0.22 * u ** 2) + 0.12 * np.sin(0.31 * x + 0.4) + 0.08 * np.sin(0.83 * x + 1.9)

    def yy(x):
        return 0.9 * np.sin(0.09 * x + 0.5) + 0.35 * np.sin(0.27 * x + 2.0)

    def main(x):
        r = rr(x)
        return superellipse(r, yy(x), r, r * 1.12, 2.2, 22)

    def sh(x):
        a = 0.42 * x + 0.9 * np.sin(0.05 * x)
        r = rr(x)
        off = r * 0.8
        return superellipse(r + 0.45 * off * np.cos(a), yy(x) + off * np.sin(a), 0.55, 0.55, 2, 14)

    p.add(ellipse_sweep(ell, main, -half, half, 900))
    p.add(ellipse_sweep(ell, sh, -half + 8, half - 8, 900))
    for x in (-38.0, -24.0, 27.0, 45.0):
        t = ell.t_of_x(np.array([x]))
        q = ell.point(t, np.array([rr(x) * 1.6]))[0]
        p.add(M.sphere(0.8, 16).scale([1, 1.3, 1]).translate([q[0], yy(x) + 0.4, q[1]]))
    L = Layout()
    layout(L, half, yy)
    L.apply(p, EllipseWrap(ell, 2 * r0 - 0.55))
    return p


# ------------------------------------------------------------------ rings (6)

@set_piece('s05-ring-statement', 'Sakura Statement Ring', 'ring', SET,
           'Gnarled branch band carrying one big cherry blossom of five pink 6x4 pear stones, two buds and young leaves.')
def build_s05_ring_statement(size=6.0):
    def lay(L):
        twig(L, [(-11.5, 1.0), (-8.5, 0.4), (-5.5, -0.2), (0, 0.0), (5.5, -0.4), (8.5, -1.0), (11.5, -0.8)], 0.8, 0.55)
        bloom(L, 'XL', 0, 0.2, 8)
        bud(L, 8.6, -1.6, 2.5, 'blush', back=170)
        bud(L, -8.4, 1.6, 2.0, 'pink', back=-10)
        sprig(L, 6.2, 0.6, 50, 3.4)
        sprig(L, -6.2, -0.4, 230, 3.4)
    return s05(branch_ring('s05-ring-statement', lay, size, 0.9))


@set_piece('s05-ring-cluster', 'Sakura Hanami Cluster Ring', 'ring', SET,
           'Pear-stone blossom with two small florets and a bud tucked round it, on a tapered band.')
def build_s05_ring_cluster(size=6.0):
    def lay(L):
        twig(L, [(-9.5, -1.6), (-6.5, -1.4), (0, 0), (6.5, 1.4), (9.5, 1.6)], 0.7, 0.5)
        bloom(L, 'L', 0, 0, 0)
        bloom(L, 'S', 6.4, -2.0, 20, 'blush')
        bloom(L, 'S', -6.4, 2.0, -10, 'blush')
        bud(L, -5.4, -3.6, 2.0, 'pink', back=40)
        bud(L, 5.4, 3.6, 1.8, 'pink', back=220)
    return s05(ring('s05-ring-cluster', lay, size, 'taper', w_top=3.2))


@set_piece('s05-ring-half-eternity', 'Sakura Petal Rain Half Eternity', 'ring', SET,
           'Half eternity of five notched-petal florets with blush accent stones between them.')
def build_s05_ring_half_eternity(size=6.0):
    def lay(L):
        cols = ['pink', 'blush', 'pink', 'blush', 'pink']
        for i, x in enumerate((-12.4, -6.2, 0.0, 6.2, 12.4)):
            bloom(L, 'S', x, 0, i * 23, cols[i])
        for x in (-9.3, -3.1, 3.1, 9.3):
            L.put(M.cylinder(0.9, 1.25, 1.25, 32), [dict(kind='bezel', d=1.8, pos=(0, 0, 0.9 + 0.2),
                                                         color='blush' if abs(x) > 5 else 'pink')], x=x, y=0)
    return ring('s05-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.4, t_top=1.5)


@set_piece('s05-ring-stacker', 'Sakura Twig Stacker', 'ring', SET,
           'Dainty knotted twig band with one tiny blossom, a bud and a leaf.')
def build_s05_ring_stacker(size=6.0):
    def lay(L):
        twig(L, [(-4.6, 0.3), (-2.0, 0.0), (2.0, -0.2), (4.6, -0.6)], 0.62, 0.47)
        bloom(L, 'XS', 0, 0.1, 15)
        bud(L, 3.8, -1.2, 1.8, 'blush', back=150)
        sprig(L, -3.3, 1.3, 150, 2.8)
    return branch_ring('s05-ring-stacker', lay, size, 0.7, shoot=False)


@set_piece('s05-ring-bypass', 'Sakura Bypass Ring', 'ring', SET,
           'Open bypass: one end blooms in a pink pear-stone blossom, the other in a metal blossom and bud.')
def build_s05_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); bloom(L, 'L'); return union(L.parts), L.seats

    def end_b():
        L = Layout(); bloom(L, 'S', color='blush'); bud(L, 3.4, -2.6, 1.8, 'pink', back=140)
        return union(L.parts), L.seats
    return s05(bypass('s05-ring-bypass', size, end_a, end_b, leaves=True))


@set_piece('s05-ring-toi-et-moi', 'Sakura Toi et Moi', 'ring', SET,
           'Two blossoms meeting on a twig, pink and blush, with a leaf at each end, on a split band.')
def build_s05_ring_toi_et_moi(size=6.0):
    def lay(L):
        twig(L, [(-8.8, -2.4), (-4.0, -1.6), (0, 0), (4.0, 1.6), (8.8, 2.4)], 0.7, 0.5)
        bloom(L, 'M', -3.6, -1.5, 10, 'pink')
        bloom(L, 'M', 3.6, 1.5, -26, 'blush')
        sprig(L, -8.0, 0.4, 150, 3.2)
        sprig(L, 8.0, -0.4, -30, 3.2)
    return ring('s05-ring-toi-et-moi', lay, size, 'split', gap_top=4.4)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s05-cuff-branch', 'Sakura Branch Cuff', 'bracelet', SET,
           'Open cuff forged as a gnarled cherry branch, a spray of pear-stone blossoms and buds across the top.')
def build_s05_cuff_branch(size=None):
    def lay(L, half, yy):
        twig(L, [(-2.0, 0.5), (-4.0, 3.0), (-6.5, 4.6)], 0.75, 0.5)
        twig(L, [(4.0, -0.2), (6.0, -2.6), (7.5, -4.2)], 0.7, 0.5)
        bloom(L, 'XL', 0, 0.2, 10)
        bloom(L, 'L', -13.0, 1.0, -14, 'blush')
        bloom(L, 'L', 13.0, -0.6, 20)
        bloom(L, 'M', -23.0, float(yy(-23.0)), 0, 'blush')
        bloom(L, 'M', 23.0, float(yy(23.0)), 30, 'blush')
        for (x, y, d, c, back) in [(-7.0, 5.0, 2.5, 'pink', -60), (8.2, -4.6, 2.0, 'blush', 120)]:
            bud(L, x, y, d, c, back)
        for (x, y, rot) in [(5.8, 3.2, 40), (-4.3, -2.5, 220)]:
            sprig(L, x, y, rot, 4.0, -0.1)
        for (x, dy, rot) in [(18.2, 1.0, 25), (-18.2, -1.0, 205)]:
            sprig(L, x, float(yy(x)) + dy, rot, 4.0, 0.1)
        for sgn in (-1, 1):
            xs = sgn * 31.0
            yb = float(yy(xs))
            twig(L, [(xs - sgn * 2.0, yb), (xs, yb + sgn * 1.6), (xs + sgn * 0.8, yb + sgn * 2.8)], 0.6, 0.47)
            bud(L, xs + sgn * 0.9, yb + sgn * 3.1, 2.0, 'blush' if sgn > 0 else 'pink',
                back=(-90 if sgn > 0 else 90) - sgn * 20)
            sprig(L, xs - sgn * 1.2, yb - sgn * 0.6, (-60 if sgn > 0 else 120), 3.6, -0.1)
            xe = sgn * (half - 1.6)
            bud(L, xe, float(yy(xe)), 3.0, 'pink', back=(180 if sgn > 0 else 0), sepals=5, z=-0.7)
    return s05(branch_cuff('s05-cuff-branch', lay))


@set_piece('s05-bangle-branch', 'Sakura Branch Bangle', 'bracelet', SET,
           'Closed bangle shaped as a twining cherry branch: a pear-stone blossom on top, metal blossoms and leaves round it.')
def build_s05_bangle_branch(size=None):
    def lay(L):
        twig(L, [(-9.0, 0.6), (-5.0, 0.2), (0, 0.4), (5.0, 0.0), (9.0, -0.4)], 0.7, 0.55)
        bloom(L, 'L', 0, 0.3, 0)
        bud(L, 7.6, -1.0, 2.0, 'blush', back=160)
        bud(L, -7.6, 1.4, 2.0, 'blush', back=-20)
        for x in (-50.0, -25.0, 25.0, 50.0):
            th = math.pi / 2 - x / 34.4
            yb = 0.45 * math.sin(2 * th + 0.3) + 0.25 * math.sin(5 * th + 1.7)
            bloom(L, 'M' if abs(x) < 40 else 'S', x, yb, x * 3, 'pink' if abs(x) < 40 else 'blush')
            sprig(L, x + (4.4 if abs(x) < 40 else 3.6), yb + 1.0, 30, 3.0)
            sprig(L, x - (4.4 if abs(x) < 40 else 3.6), yb - 1.0, 210, 3.0)
    p, _ = branch_bangle('s05-bangle-branch', lay)
    return s05(p)


@set_piece('s05-chain-bracelet', 'Sakura Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one cherry-twig station: a blossom, a bud and a leaf (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s05_chain_bracelet(size=None):
    def lay(L):
        twig(L, [(-6.0, 0.0), (-3.0, 0.4), (0, 0.0), (3.0, -0.4), (6.0, 0.0)], 0.6, 0.5)
        bloom(L, 'S', -1.2, 0.3, 10, 'pink')
        bud(L, 3.8, 0.9, 1.8, 'blush', back=200)
        sprig(L, 3.6, -1.6, -40, 2.8)
    return station('s05-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s05-pendant', 'Sakura Blossom Pendant', 'necklace', SET,
           'Big pear-stone cherry blossom hanging from a knotted twig with a bud and a leaf, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s05_pendant(size=None):
    def lay(L):
        twig(L, [(0.0, 9.6), (0.6, 7.6), (-0.2, 5.6), (0.3, 3.0)], 0.75, 0.6)
        twig(L, [(0.5, 7.4), (-1.6, 8.4), (-3.0, 8.2)], 0.55, 0.47)
        bloom(L, 'XL', 0, 0, 0)
        bud(L, -3.6, 8.0, 2.0, 'blush', back=10)
        sprig(L, 1.4, 6.8, 20, 3.4)
    return s05(pendant('s05-pendant', lay))


@set_piece('s05-station-necklace', 'Sakura Branch Bar Necklace', 'necklace', SET,
           'A short cherry twig bar with three blossoms and two buds, on a 16 in chain (stations at each end).',
           bom=BOM['necklace16'])
def build_s05_station_necklace(size=None):
    def lay(L):
        twig(L, [(-11.0, 0.0), (-6.0, 0.6), (-2.0, 0.0), (2.0, -0.4), (6.0, 0.0), (11.0, 0.4)], 0.7, 0.55)
        bloom(L, 'S', -6.8, 0.6, 0, 'blush')
        bloom(L, 'M', 0, 0, 20, 'pink')
        bloom(L, 'S', 6.8, 0.2, 40, 'blush')
        bud(L, -3.4, -2.2, 1.8, 'pink', back=90)
        bud(L, 3.6, 2.3, 1.8, 'pink', back=-90)
    return station('s05-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s05-studs', 'Sakura Blossom Studs', 'earrings', SET,
           'Notched-petal cherry blossom studs (pair) with bezel-set pink centres.', bom=BOM['stud'], qty=2)
def build_s05_studs(size=None):
    return earring('s05-studs', lambda L: bloom(L, 'M', 0, 0, 0, 'pink', kind='bezel'), 'stud')


@set_piece('s05-drops', 'Sakura Twig Drops', 'earrings', SET,
           'Pear-stone blossom hanging from a short twig with a bud and a leaf (pair) on ear wires.',
           bom=BOM['drop'], qty=2)
def build_s05_drops(size=None):
    def lay(L):
        twig(L, [(0.0, 9.0), (0.5, 7.4), (-0.2, 5.6), (0.2, 3.4)], 0.6, 0.5)
        bloom(L, 'L', 0, 0, 0)
        bud(L, -2.4, 7.4, 1.8, 'blush', back=-20)
        sprig(L, 0.6, 6.0, 30, 2.8)
    return s05(earring('s05-drops', lay, 'drop'))


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s05-anklet', 'Sakura Anklet', 'anklet', SET,
           'Anklet chain with a little cherry twig station: two small blossoms and two leaves (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s05_anklet(size=None):
    def lay(L):
        twig(L, [(-6.0, 0.0), (-3.0, 0.3), (0, 0.0), (3.0, -0.3), (6.0, 0.0)], 0.55, 0.47)
        bloom(L, 'S', -3.2, 0.3, 0, 'blush')
        bloom(L, 'S', 3.0, -0.3, 36, 'pink')
        sprig(L, 0.2, -2.0, -80, 3.0)
        sprig(L, -0.2, 2.0, 100, 2.6)
    return station('s05-anklet', 'anklet', lay)


@set_piece('s05-tiara', 'Sakura Branch Tiara', 'tiara', SET,
           'A flowering cherry branch arching across the brow, rising to a big pear-stone blossom, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s05_tiara(size=None):
    def h(x):
        return 3.6 + 9.0 * math.cos(min(abs(x) / 62.0, 1.0) * math.pi / 2) ** 1.6

    def lay(L):
        xs = np.linspace(-62, 62, 41)
        pts = [(x, h(x) + 0.5 * math.sin(x * 0.31)) for x in xs]
        twig(L, pts, 0.85, 0.85)
        # supports up from the rail, as little side branches
        for x in (-54, -42, -30, -18, -6, 6, 18, 30, 42, 54):
            twig(L, [(x - 1.5 * np.sign(x), 1.0), (x, h(x) * 0.5), (x + 0.6 * np.sign(x), h(x))], 0.7, 0.6)
        bloom(L, 'XL', 0, h(0) + 1.6, 0)
        for s in (-1, 1):
            bloom(L, 'L', s * 13.5, h(13.5) + 0.8, s * 14, 'blush')
            bloom(L, 'M', s * 25.5, h(25.5) + 0.4, s * 30, 'pink')
            bloom(L, 'S', s * 36.0, h(36.0) + 0.3, s * 20, 'blush')
            bloom(L, 'S', s * 46.5, h(46.5) + 0.2, s * 50, 'pink')
            bloom(L, 'XS', s * 56.5, h(56.5) + 0.2, s * 10, 'blush')
            bud(L, s * 7.6, h(7.6) + 5.4, 2.5, 'pink', back=-90 - s * 30)
            bud(L, s * 19.6, h(19.6) + 4.0, 2.0, 'blush', back=-90 - s * 30)
            bud(L, s * 31.0, h(31.0) + 3.4, 2.0, 'pink', back=-90 - s * 30)
            bud(L, s * 41.2, h(41.2) - 2.6, 1.8, 'pink', back=90 + s * 30)
            sprig(L, s * 19.4, h(19.4) - 2.2, -90 - s * 40, 3.6)
            sprig(L, s * 51.5, h(51.5) + 1.5, 90 - s * 40, 3.2)
            twig(L, [(s * 7.0, h(7.0) + 1.2), (s * 7.6, h(7.6) + 4.0)], 0.55, 0.47)
            twig(L, [(s * 19.0, h(19.0) + 0.8), (s * 19.6, h(19.6) + 2.8)], 0.55, 0.47)
            twig(L, [(s * 31.0, h(31.0) + 0.6), (s * 31.0, h(31.0) + 2.2)], 0.55, 0.47)
    return s05(tiara('s05-tiara', lay))

