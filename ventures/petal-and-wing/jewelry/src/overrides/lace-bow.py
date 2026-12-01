"""a13 refine: lace-bow -> puffed ribbon bow whose loops are filigree lace (frame + fan veins + open cells)
with a picot bead edge, a prong-set stone in the knot and notched tails each tipped with a tiny stone."""
from designs import *
import math
import numpy as np


def _along(line, step):
    n = max(3, int(round(line.length / step)))
    return [line.interpolate(i * line.length / n) for i in range(n)]


@design('lace-bow', 'Lace Bow',
        blurb='Puffed bow with open filigree-lace loops, a picot edge, a stone in the knot and stone-tipped tails.')
def build_lace_bow(size=6.0):
    p = new_ring('lace-bow', size, 'slim', w_top=2.4)
    t = 0.95
    loop = petal_outline(6.4, 5.4, a=0.5, b=0.3, base=0.4)
    parts, picots = [], []
    for sgn in (-1, 1):
        lp = sa.scale(loop, sgn, 1, origin=(0, 0))
        veins = []
        for ang in (-38, 0, 38):
            a = math.radians(ang)
            veins.append([(0, 0), (sgn * 7 * math.cos(a), 7 * math.sin(a))])
        shp = openwork(lp, 0.95, veins, 0.85)
        parts.append(plate(shp, t, refine=None))
        # picot beads on the outer edge (skip the part hidden under the knot)
        for q in _along(lp.exterior, 1.15):
            if abs(q.x) > 1.9:
                picots.append(M.sphere(0.52, 12).translate([q.x, q.y, t * 0.5]))
        tail = petal_outline(5.2, 2.0, a=0.4, b=0.15, base=0.0, notch=0.55)
        tail = sa.rotate(tail, -90 - sgn * 24, origin=(0, 0))
        parts.append(plate(tail, t, refine=None))
    loops = union(parts + picots).refine_to_length(0.4)

    def puff(P):
        P = P.copy()
        r = np.hypot(P[:, 0], P[:, 1])
        up = P[:, 1] > -1.0
        P[:, 2] += 1.2 * np.sin(np.clip(r / 6.6, 0, 1) * np.pi) * up + 0.18 * np.abs(P[:, 1]) * (~up)
        return P
    loops = loops.warp_batch(puff)
    knot = M.sphere(1.9, 32).scale([0.95, 1.15, 0.7]).translate([0, 0, 0.8])
    L = Layout().put(union([loops, knot]))
    L.seat('prong4', 3.0, 0, 0, 0.8 + 1.3 + 0.2, 'white')
    # stone at each tail tip (tails fall toward -y)
    for sgn in (-1, 1):
        a = math.radians(-90 - sgn * 24)
        r = 3.3
        x, y = r * math.cos(a), r * math.sin(a)
        L.put(M.cylinder(1.0, 1.05, 1.05, 24), x=x, y=y, z=0.5 + 0.18 * abs(y) - 0.3)
        L.seat('cup', 1.5, x, y, 0.5 + 0.18 * abs(y) + 0.75, 'pink')
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
