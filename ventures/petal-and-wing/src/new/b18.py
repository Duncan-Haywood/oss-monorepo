"""b18: statement cuffs.

(1) b18-pastel-cascade-cuff: a big asymmetric mixed-cut pastel cluster (pears, ovals, octagons, rounds) on top of a
    tapered cuff, trailing off into scattered small bezel-set rounds along one side.
(2) b18-bypass-cluster-cuff: a bypass (crossover) cuff whose two ends pass each other side by side on top of the
    wrist, each end carrying its own mixed-cut pastel cluster.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

PT = 0.9  # gallery plate thickness


def _b18_poly(sh, l_, w_, x, y, rot):
    if sh == 'round':
        return sg.Point(x, y).buffer(l_ / 2, 32)
    return sa.translate(sa.rotate(fancy_outline(sh, l_, w_), rot, origin=(0, 0)), x, y)


def _b18_relax(stones, gap=0.8, iters=600, pull=0.015, shrink=1.0, groups=None, cross_gap=2.6):
    """stones: list of [sh, l, w, x, y, rot, color]; push girdles apart to >= gap, weak pull back to the sketch
    (shrunk about its centroid by `shrink`, so the cluster packs tight)."""
    P = np.array([[s[3], s[4]] for s in stones], float)
    c = P.mean(0)
    T = c + (P - c) * shrink
    P = T.copy()
    for _ in range(iters):
        polys = [_b18_poly(s[0], s[1], s[2], P[i, 0], P[i, 1], s[5]) for i, s in enumerate(stones)]
        F = np.zeros_like(P)
        moved = False
        for i in range(len(stones)):
            for j in range(i + 1, len(stones)):
                d = polys[i].distance(polys[j])
                g = gap if groups is None or groups[i] == groups[j] else cross_gap
                if d < g:
                    v = P[j] - P[i]
                    if groups is not None and groups[i] != groups[j]:
                        v = np.array([0.0, 1.0]) * (1 if groups[j] == 0 else -1) + 0.3 * v / (np.hypot(*v) + 1e-9)
                    n = np.hypot(*v) + 1e-9
                    push = (g - d + 0.05) * 0.5 * v / n
                    F[i] -= push
                    F[j] += push
                    moved = True
        F += pull * (T - P)
        P += F
        if not moved and _ > 30:
            break
    out = []
    for s, (x, y) in zip(stones, P):
        out.append([s[0], s[1], s[2], float(x), float(y), s[5], s[6]])
    return out


def _b18_min_gap(stones):
    polys = [_b18_poly(s[0], s[1], s[2], s[3], s[4], s[5]) for s in stones]
    return min(polys[i].distance(polys[j]) for i in range(len(polys)) for j in range(i + 1, len(polys)))


def _b18_cluster(L, stones, dome=(0.9, 9.0, 7.0), cx=0.0, cy=0.0, gallery=True):
    """prong-set mixed cuts on a gallery plate; dome lifts the middle stones like a mounded bouquet."""
    seats, discs = [], []
    hd, rx, ry = dome
    for sh, l_, w_, x, y, rot, col in stones:
        m = min(l_, w_)
        lift_ = hd * max(0.0, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2)
        if sh == 'round':
            seats.append(dict(kind='prong4' if l_ < 4 else 'prong6', d=l_, pos=(x, y, PT + fz(l_) + lift_), rot=45,
                              color=col, bead='dome_gran'))
        else:
            seats.append(dict(kind='prong', shape=sh, d=(l_, w_), pos=(x, y, PT + fz(m) + lift_), rot=rot, color=col))
        discs.append(sa.scale(_b18_poly(sh, l_, w_, x, y, rot), 0.8, 0.8, origin=(x, y)))
    base = so.unary_union(discs).buffer(2.4).buffer(-2.4)
    geoms = getattr(base, 'geoms', [base])
    base = so.unary_union([sg.Polygon(g.exterior) for g in geoms])  # no pin holes in the gallery
    # silver granules (milgrain beads) dotted through the gallery gaps between the stones
    polys = [_b18_poly(st[0], st[1], st[2], st[3], st[4], st[5]) for st in stones]
    allst = so.unary_union(polys)
    inner = base.buffer(-0.5)
    gran = []
    minx, miny, maxx, maxy = inner.bounds
    for x in np.arange(minx, maxx, 0.25):
        for y in np.arange(miny, maxy, 0.25):
            q = sg.Point(x, y)
            if inner.contains(q) and allst.distance(q) >= 1.05 and \
                    all(np.hypot(x - gx, y - gy) >= 1.15 for gx, gy in gran):
                gran.append((x, y))
    parts = [plate(base, PT + 0.2, z0=-0.2, refine=None)]
    parts += [M.sphere(0.48, 14).translate([x, y, PT - 0.12]) for x, y in gran]
    L.put(union(parts), seats)
    return base


def _b18_turn(stones, ang, cx=-3.0, cy=0.0):
    c, s_ = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    out = []
    for sh, l_, w_, x, y, rot, col in stones:
        dx, dy = x - cx, y - cy
        out.append([sh, l_, w_, cx + c * dx - s_ * dy, cy + s_ * dx + c * dy, rot + ang, col])
    return out


# ------------------------------------------------------------------------------------------- (1) cascade cuff
CASCADE = [
    # shape, L, W, x, y, rot, colour  (x = around the wrist, y = along the arm)
    ['octagon', 8, 6, -3.0, 0.5, 72, 'pink'],
    ['pear', 8, 5, -10.5, 4.0, 160, 'lavender'],
    ['oval', 7, 5, 3.5, 4.5, 25, 'aqua'],
    ['pear', 7, 5, -9.5, -4.8, 205, 'peach'],
    ['oval', 6, 4, 2.5, -4.5, -30, 'mint'],
    ['octagon', 6, 4, -4.5, 8.8, 0, 'yellow'],
    ['pear', 6, 4, -3.0, -8.8, 265, 'lavender'],
    ['round', 4, 4, 8.5, 0.2, 0, 'blush'],
    ['round', 3.5, 3.5, -15.5, -0.5, 0, 'aqua'],
    ['round', 3, 3, 8.5, 6.5, 0, 'pink'],
    ['round', 3, 3, 7.5, -6.0, 0, 'yellow'],
    ['round', 2.5, 2.5, -14.5, 5.5, 0, 'mint'],
    ['round', 2.5, 2.5, 12.0, 3.5, 0, 'lavender'],
    ['round', 2.5, 2.5, 12.0, -3.0, 0, 'peach'],
    ['round', 2, 2, -13.5, -5.5, 0, 'pink'],
    ['round', 2, 2, 2.0, 9.5, 0, 'mint'],
]
# scattered trail of small bezel rounds running down the +x side of the cuff (and a short one on -x)
TRAIL = [(15.8, 0.4, 3.0, 'pink'), (19.6, -1.0, 2.5, 'aqua'), (23.0, 0.9, 2.5, 'lavender'), (26.3, -0.6, 2.0, 'mint'),
         (29.2, 0.8, 2.0, 'peach'), (32.0, -0.5, 1.8, 'pink'), (34.6, 0.6, 1.8, 'yellow'), (37.1, -0.3, 1.5, 'lavender'),
         (39.4, 0.4, 1.5, 'aqua'), (41.6, 0.0, 1.5, 'pink'),
         (-19.6, 0.5, 2.5, 'lavender'), (-22.9, -0.6, 2.0, 'pink'), (-25.8, 0.4, 1.8, 'mint'), (-28.4, -0.2, 1.5, 'aqua')]


@design('b18-pastel-cascade-cuff', 'Pastel Cascade Cuff', 'bracelet',
        'Statement cuff: an off-centre mounded cluster of pastel pear, oval, octagon and round stones (pink octagon '
        'heart) that spills down one side of the band as a trail of ever-smaller bezel-set stones.')
def build_b18_pastel_cascade_cuff(size=None):
    p = new_cuff('b18-pastel-cascade-cuff', w=5.2, t=1.8, gap=27, taper=0.45)
    L = Layout()
    stones = _b18_relax(_b18_turn(CASCADE, -18), shrink=0.8)
    _b18_cluster(L, stones, dome=(1.0, 12.0, 9.0), cx=-2.0, cy=0.0)
    for x, y, d, col in TRAIL:
        x = x - 2.4 if x > 0 else x + 1.2
        L.seat('bezel', d, x, y, 0.55, col)
    L.apply(p, cuff_wrap(p))
    return p


# ------------------------------------------------------------------------------------------- (2) bypass cuff
class _B18LoopEllipse(Ellipse):
    """ellipse whose arc-length parameter wraps round, so a band can run more than one full turn."""

    def t_of_x(self, x):
        return np.interp(np.mod(self.s_top - x, self.total), self.s, self.t)


# cluster on end A (sits at +y, left of top); end B gets the point-reflected cluster with other cuts/colours
BYP_A = [['oval', 8, 6, 0.0, 0.0, 65, 'pink'],
         ['pear', 7, 5, -7.0, 0.8, 175, 'lavender'],
         ['pear', 6, 4, -2.5, 6.3, 115, 'aqua'],
         ['octagon', 6, 4, 5.3, 3.6, 25, 'mint'],
         ['round', 4, 4, -5.6, -4.2, 0, 'peach'],
         ['round', 3, 3, 1.6, -5.2, 0, 'yellow'],
         ['round', 3, 3, 4.6, 8.4, 0, 'blush'],
         ['round', 2.5, 2.5, -8.0, 5.8, 0, 'mint'],
         ['round', 2.5, 2.5, 8.8, 0.0, 0, 'lavender'],
         ['round', 2, 2, -10.4, -2.5, 0, 'pink'],
         ['round', 2, 2, 0.8, 9.8, 0, 'peach'],
         ['round', 1.8, 1.8, 9.2, 5.0, 0, 'aqua']]
BYP_B_SWAP = {'oval': ('octagon', 7, 5), 'octagon': ('oval', 6, 4)}
BYP_B_COL = {'pink': 'aqua', 'lavender': 'pink', 'aqua': 'peach', 'mint': 'lavender', 'peach': 'mint',
             'yellow': 'blush', 'blush': 'yellow'}


def _b18_bypass_stones(ca=(-4.5, 6.8), cb=(4.5, -6.8)):
    st, grp = [], []
    for sh, l_, w_, x, y, rot, col in BYP_A:
        st.append([sh, l_, w_, ca[0] + x, ca[1] + y, rot, col]); grp.append(0)
    for sh, l_, w_, x, y, rot, col in BYP_A:
        if sh in BYP_B_SWAP:
            sh, l_, w_ = BYP_B_SWAP[sh]
        st.append([sh, l_, w_, cb[0] - x, cb[1] - y, rot + 180, BYP_B_COL.get(col, col)]); grp.append(1)
    return _b18_relax(st, shrink=0.88, groups=grp, cross_gap=3.3), grp


@design('b18-bypass-cluster-cuff', 'Bypass Cluster Cuff', 'bracelet',
        'Crossover cuff: the band\'s two ends slide past each other on top of the wrist, each crowned with its own '
        'mounded cluster of pastel pear, oval, octagon and round stones, one pink-hearted and one aqua-hearted.')
def build_b18_bypass_cluster_cuff(size=None):
    ax, az, w, t, ov, Y = 29.0, 24.0, 3.8, 1.6, 6.0, 6.2
    p = Piece('b18-bypass-cluster-cuff', 'bracelet', None)
    ell = _B18LoopEllipse(ax, az)
    p.ell, p.t, p.w = ell, t, w
    p.finger_cut = M.cylinder(90, 1.0, 1.0, 256, center=True).rotate([90, 0, 0]).scale([ax, 1, az])
    x0, x1 = -ov / 2, ell.total + ov / 2

    def prof(x):
        u = (x - x0) / (x1 - x0)
        yc = Y * math.cos(math.pi * u)
        end = min(u, 1 - u) * (x1 - x0)  # mm from the nearest tip: round the tips off
        ww = w * (0.75 + 0.25 * min(1.0, end / 3.0))
        return superellipse(t / 2, yc, t / 2, ww / 2, 2.6, 36)
    p.add(ellipse_sweep(ell, prof, x0, x1, 1100))
    L = Layout()
    stones, grp = _b18_bypass_stones()
    _b18_cluster(L, [s_ for s_, g in zip(stones, grp) if g == 0], dome=(0.9, 9.0, 8.0), cx=-4.5, cy=6.8)
    _b18_cluster(L, [s_ for s_, g in zip(stones, grp) if g == 1], dome=(0.9, 9.0, 8.0), cx=4.5, cy=-6.8)
    L.apply(p, EllipseWrap(Ellipse(ax, az), t - 0.35))
    return p


if __name__ == '__main__':
    st, grp = _b18_bypass_stones()
    pa = so.unary_union([_b18_poly(r[0], r[1], r[2], r[3], r[4], r[5]) for r, g in zip(st, grp) if g == 0])
    pb = so.unary_union([_b18_poly(r[0], r[1], r[2], r[3], r[4], r[5]) for r, g in zip(st, grp) if g == 1])
    print('bypass min gap', round(_b18_min_gap(st), 2), 'A-B', round(pa.distance(pb), 2),
          'A', [round(v, 1) for v in pa.bounds], 'B', [round(v, 1) for v in pb.bounds])

    s = _b18_relax(_b18_turn(CASCADE, -18), shrink=0.8)
    print('cascade min gap', round(_b18_min_gap(s), 2))
    for r in s:
        print([r[0], r[1], r[2], round(r[3], 1), round(r[4], 1)])
    allp = so.unary_union([_b18_poly(r[0], r[1], r[2], r[3], r[4], r[5]) for r in s])
    print('bounds', [round(v, 1) for v in allp.bounds])
