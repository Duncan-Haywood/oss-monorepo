"""b06: cherry blossom branch.

b06-sakura-branch-ring : gnarled, knotty branch band with a twining side shoot; on top a spray with a full
                         five-pear blossom, a half-open three-pear blossom and two round-stone buds in calyxes.
b06-sakura-branch-cuff : open cuff forged as a gnarled branch, a spray of three pear blossoms across the top
                         and each branch end finishing in a bud.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


# ------------------------------------------------------------------ helpers

def b06_pear_head(L, W, pr=None):
    """jlib.fancy_head for a pear with the gallery rail dropped 0.8 mm and widened: the stock rail sits where the
    seat cutter's cone shaves it to a knife edge (about 7% thin surface on a 5x3 head; this one: under 1%)."""
    import jlib
    poly = fancy_outline('pear', L, W, 64)
    m = min(L, W)
    pr = max(0.5, 0.085 * m) if pr is None else pr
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


class B06Piece(Piece):
    """Piece whose prong-set pears use b06_pear_head (both variants); everything else as jlib."""

    def build(self, gems=True):
        import jlib
        metal = union(self.metal)
        cuts, stones, adds = list(self.cutters), [], []
        for s in self.seats:
            pear = s.shape_name == 'pear' and s.kind != 'bezel'
            if gems:
                add, cut, stone = seat_parts(s)
                if pear:
                    add = b06_pear_head(*s.d).transform(s.frame)
                if add is not None:
                    adds.append(add)
                cuts.append(cut)
                stones.append((stone, s))
            else:
                if pear:  # same domed cabochon, held in the fixed head
                    adds.append(fancy_bead(jlib.Seat('bezel', s.d, s.frame, s.color, s.bead, 'pear')))
                    adds.append(b06_pear_head(*s.d).transform(s.frame))
                else:
                    adds.append(bead_parts(s))
        metal = union([metal] + adds)
        if cuts:
            metal = metal - union(cuts)
        if self.finger_cut is not None:
            metal = metal - self.finger_cut
        metal, self.bridges = bridge_components(metal)
        return metal, stones


def _b06_wob(th, terms):
    """smooth periodic irregularity: sum of a*sin(k*th + ph)."""
    return sum(a * np.sin(k * th + ph) for a, k, ph in terms)


def b06_branch_band(Ri, r0=0.85, n=720):
    """closed gnarled branch around the finger: main limb of uneven thickness that wanders along the finger,
    with a thinner shoot twining round it with an uneven twist; inner face rests on Ri."""
    def main(th):
        r = r0 + _b06_wob(th, [(0.10, 3, 0.7), (0.07, 5, 2.1), (0.05, 9, 4.0)])
        r = r + 0.10 * np.sin(th) ** 8 * (np.sin(th) > 0)  # a little fuller at the top
        y = _b06_wob(th, [(0.45, 2, 0.3), (0.25, 5, 1.7)])
        return superellipse(Ri + r, y, r, r * 1.12, 2.2, 20)

    def shoot(th):
        r_m = r0 + _b06_wob(th, [(0.10, 3, 0.7), (0.07, 5, 2.1), (0.05, 9, 4.0)])
        y0 = _b06_wob(th, [(0.45, 2, 0.3), (0.25, 5, 1.7)])
        a = 5 * th + 1.3 * np.sin(2 * th + 0.5)  # uneven twist
        rr = 0.48 + 0.05 * np.sin(4 * th)
        off = r_m * 1.0
        return superellipse(Ri + r_m + 0.6 * off * np.cos(a), y0 + off * np.sin(a), rr, rr, 2, 14)

    parts = [sweep_closed(main, n), sweep_closed(shoot, n)]
    # knots / old bud scars at irregular places down the sides
    for th, s in [(math.radians(200), 0.62), (math.radians(250), 0.55), (math.radians(318), 0.6),
                  (math.radians(-20), 0.5)]:
        r = r0 + _b06_wob(th, [(0.10, 3, 0.7), (0.07, 5, 2.1), (0.05, 9, 4.0)])
        y = _b06_wob(th, [(0.45, 2, 0.3), (0.25, 5, 1.7)])
        rc = Ri + r + r * 0.55
        parts.append(M.sphere(s, 16).scale([1, 1.3, 0.8]).rotate([0, 0, 0])
                     .translate([rc * math.cos(th), y + 0.35, rc * math.sin(th)]))
    return union(parts), Ri + 2 * r0


def b06_twig(pts, r0, r1, z=0.15):
    """tapering twig through 2D points (local frame), slightly lumpy."""
    pts = np.asarray(pts, float)
    n = len(pts)
    rr = np.linspace(r0, r1, n) * (1 + 0.08 * np.sin(np.arange(n) * 2.3))
    P = np.c_[pts, np.full(n, z) + 0.12 * np.sin(np.arange(n) * 1.7)]
    return capsule_chain(P, np.maximum(rr, 0.45), 12)


def b06_pear_blossom(angles, r=3.1, pl=5, pw=3, colors=('pink',), center_d=2.0, center_color='champagne',
                     plate_t=0.95):
    """pear-stone petals (points inward) at given angles round a round centre; (metal, seats) in local frame."""
    m = min(pl, pw)
    seats, discs = [], [sg.Point(0, 0).buffer(center_d * 0.4 + 0.75)]
    for i, a in enumerate(angles):
        x, y = r * math.cos(math.radians(a)), r * math.sin(math.radians(a))
        rot = a + 180
        seats.append(dict(kind='prong', shape='pear', d=(pl, pw), pos=(x, y, plate_t + fz(m)), rot=rot,
                          color=colors[i % len(colors)]))
        discs.append(sa.translate(sa.rotate(sa.scale(fancy_outline('pear', pl, pw), 0.55, 0.55, origin=(0, 0)), rot,
                                            origin=(0, 0)), x, y).buffer(0.6))
    seats.append(dict(kind='prong4', d=center_d, pos=(0, 0, plate_t + fz(center_d) + 0.45), color=center_color))
    base = so.unary_union(discs).buffer(0.3).buffer(-0.3)
    metal = [plate(base, plate_t, refine=None),
             M.cylinder(0.75, center_d * 0.4 + 0.5, center_d * 0.35, 32).translate([0, 0, plate_t - 0.1])]
    # little stamen grains peeping between the petals near the centre
    for i in range(len(angles) - (0 if len(angles) >= 5 else 1)):
        a = angles[i] + ((angles[(i + 1) % len(angles)] - angles[i]) % 360) / 2
        rr = center_d / 2 + 0.75
        metal.append(M.sphere(0.4, 12).translate([rr * math.cos(math.radians(a)), rr * math.sin(math.radians(a)),
                                                   plate_t + 0.25]))
    return union(metal), seats


def b06_bud(d=2.5, color='pink', sepals=3, plate_t=0.95, back=180.0):
    """round stone in a low cup, cradled by pointed sepals that fan out toward `back` (where the stalk comes from)."""
    parts = [plate(sg.Point(0, 0).buffer(d * 0.5 + 0.4), plate_t, refine=None)]
    for i in range(sepals):
        a = back + (i - (sepals - 1) / 2) * (50 if sepals <= 3 else 72)
        sep = petal_outline(d * 0.5 + 1.9, 1.5, a=0.6, b=0.9, base=-0.2)
        parts.append(plate(sa.rotate(sep, a, origin=(0, 0)), plate_t, refine=None))
    seats = [dict(kind='cup', d=d, pos=(0, 0, plate_t + 0.43 * d + 0.25 - 0.55), color=color)]
    return union(parts), seats


# ------------------------------------------------------------------ ring

@design('b06-sakura-branch-ring', 'Sakura Branch Ring',
        blurb='Gnarled cherry branch band carrying a spray: pink pear-stone blossom, half-open blossom and round-stone buds.')
def build_b06_sakura_branch_ring(size=6.0):
    Ri = us_size_to_inner_d(size) / 2
    p = B06Piece('b06-sakura-branch-ring', 'ring', size)
    band, Rtop = b06_branch_band(Ri)
    p.add(band)
    p.finger_cut = finger_cylinder(Ri)
    p.Ri, p.Rtop = Ri, Rtop
    L = Layout()
    # twig across the top with short stalks to the buds (drawn first so the blossom sits on it)
    L.put(b06_twig([(-11.5, 1.2), (-9.0, 0.6), (-6.5, -0.1), (-3.5, -0.2), (0, 0.2), (3.5, -0.4), (6.5, -1.1),
                    (9.5, -1.4), (11.5, -0.9)], 0.8, 0.55))
    L.put(b06_twig([(-6.5, -0.1), (-5.6, -1.6), (-5.3, -2.5)], 0.55, 0.45))
    L.put(b06_twig([(-6.5, -0.1), (-5.4, 2.2), (-4.4, 3.9)], 0.55, 0.45))
    # main blossom: five pink pear petals, champagne heart
    m, s = b06_pear_blossom([90 + 72 * k for k in range(5)], colors=('pink', 'blush', 'pink', 'pink', 'blush'))
    L.put(m, s, x=0.0, y=0.2, rot=8)
    # buds nestled in the petal gaps
    for (x, y, d, c, back) in [(5.9, -0.9, 2.5, 'pink', 170), (-5.5, -2.7, 2.0, 'blush', 60),
                               (-4.3, 4.3, 1.8, 'pink', -60)]:
        m, s = b06_bud(d, c, back=back)
        L.put(m, s, x=x, y=y)
    # two young leaves in the remaining gaps
    L.put(leaf(3.6, 1.9, 0.0, 6), x=1.4, y=2.9, rot=62, z=0.1)
    L.put(leaf(3.6, 1.9, 0.0, 6), x=0.4, y=-2.8, rot=-82, z=0.1)
    L.apply(p, Wrap(Rtop - 0.45))
    return p


# ------------------------------------------------------------------ cuff

@design('b06-sakura-branch-cuff', 'Sakura Branch Cuff', 'bracelet',
        'Open cuff shaped as a gnarled cherry branch: three pink pear-stone blossoms on top, a bud at each end.')
def build_b06_sakura_branch_cuff(size=None):
    p = B06Piece('b06-sakura-branch-cuff', 'bracelet', None)
    ell = Ellipse(29.0, 24.0)
    half = ell.total / 2 - 13.0
    p.ell, p.half = ell, half
    r0 = 1.35

    def rr(x):
        u = x / half
        return r0 * (1 - 0.22 * u ** 2) + 0.12 * np.sin(0.31 * x + 0.4) + 0.08 * np.sin(0.83 * x + 1.9)

    def yy(x):
        return 0.9 * np.sin(0.09 * x + 0.5) + 0.35 * np.sin(0.27 * x + 2.0)

    def main(x):
        r = rr(x)
        return superellipse(r, yy(x), r, r * 1.12, 2.2, 22)

    def shoot(x):
        a = 0.42 * x + 0.9 * np.sin(0.05 * x)
        r = rr(x)
        off = r * 0.8
        return superellipse(r + 0.45 * off * np.cos(a), yy(x) + off * np.sin(a), 0.55, 0.55, 2, 14)

    p.add(ellipse_sweep(ell, main, -half, half, 900))
    p.add(ellipse_sweep(ell, shoot, -half + 8, half - 8, 900))
    # knots down the sides
    for x in (-38.0, -24.0, 27.0, 45.0):
        t = ell.t_of_x(np.array([x]))
        q = ell.point(t, np.array([rr(x) * 1.6]))[0]
        p.add(M.sphere(0.8, 16).scale([1, 1.3, 1]).translate([q[0], yy(x) + 0.4, q[1]]))

    L = Layout()
    z0 = 2 * r0 - 0.55
    # twigs off the limb on top
    L.put(b06_twig([(-2.0, 0.5), (-4.0, 3.0), (-6.5, 4.6)], 0.75, 0.5))
    L.put(b06_twig([(4.0, -0.2), (6.0, -2.6), (7.5, -4.2)], 0.7, 0.5))
    L.put(b06_twig([(-11.0, -0.8), (-13.0, -3.0)], 0.7, 0.5))
    # blossoms
    m, s = b06_pear_blossom([90 + 72 * k for k in range(5)], pl=6, pw=4, r=3.75,
                            colors=('pink', 'blush', 'pink', 'blush', 'pink'), center_d=2.5)
    L.put(m, s, x=0.0, y=0.2, rot=10)
    m, s = b06_pear_blossom([90 + 72 * k for k in range(5)], colors=('blush', 'pink', 'blush', 'pink', 'pink'))
    L.put(m, s, x=-12.6, y=1.0, rot=-14)
    m, s = b06_pear_blossom([-64, 0, 64], colors=('pink', 'blush', 'pink'), center_d=1.8, center_color='pink')
    L.put(m, s, x=11.4, y=1.0, rot=20)
    # buds along the spray
    for (x, y, d, c, back) in [(-7.0, 5.0, 2.5, 'pink', -60), (8.2, -4.6, 2.0, 'blush', 120), (-13.4, -3.6, 2.0, 'pink', 80),
                               (20.0, -0.2, 2.5, 'blush', 180), (-21.0, 0.3, 2.5, 'pink', 0)]:
        m, s = b06_bud(d, c, back=back)
        L.put(m, s, x=x, y=y)
    # leaves
    for (x, y, rot) in [(5.5, 3.0, 40), (-4.0, -1.5, 220), (16.5, 2.6, 20), (-17.5, -2.4, 200)]:
        L.put(leaf(4.2, 2.2, 0.0, 6), x=x, y=y, rot=rot, z=-0.1)
    # small sprigs further down each side so the spray trails off along the branch
    for sgn in (-1, 1):
        xs = sgn * 28.0
        yb = float(yy(xs))
        L.put(b06_twig([(xs - sgn * 2.0, yb), (xs, yb + sgn * 1.6), (xs + sgn * 0.8, yb + sgn * 2.8)], 0.6, 0.45))
        m, s_ = b06_bud(2.0, 'blush' if sgn > 0 else 'pink', back=(-90 if sgn > 0 else 90) - sgn * 20)
        L.put(m, s_, x=xs + sgn * 0.9, y=yb + sgn * 3.1)
        L.put(leaf(3.8, 2.0, 0.0, 6), x=xs - sgn * 1.2, y=yb - sgn * 0.6, rot=(-60 if sgn > 0 else 120), z=-0.1)
    # end buds finishing the branch
    for sgn in (-1, 1):
        xe = sgn * (half - 1.6)
        m, s = b06_bud(3.0, 'pink', sepals=5, back=(180 if sgn > 0 else 0))
        L.put(m, s, x=xe, y=float(yy(xe)), z=-0.7)
    L.apply(p, EllipseWrap(ell, z0))
    return p
