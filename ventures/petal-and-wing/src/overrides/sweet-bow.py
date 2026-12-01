"""a12 refine: Sweet Bow -- puffed ribbon bow whose loops are edged with a row of tiny beads,
a prong-set pink knot stone and notched ribbon tails."""
from designs import *
import math


@design('sweet-bow', 'Sweet Bow', blurb='Puffed ribbon bow with bead-edged loops, a prong-set pink stone '
        'in the knot and notched ribbon tails.')
def build_sweet_bow(size=6.0):
    p = new_ring('sweet-bow', size, 'slim')
    loop = petal_outline(6.2, 5.0, a=0.5, b=0.3, base=0.0)
    inner = petal_outline(4.6, 2.6, a=0.5, b=0.35, base=1.0)
    parts, tail_pts = [], []
    for sgn in (-1, 1):
        lp = sa.scale(loop, sgn, 1, origin=(0, 0))
        hole = sa.scale(inner, sgn, 1, origin=(0, 0))
        parts.append(plate(lp.difference(hole), 0.95, refine=None))
        # milgrain beads along the outer edge of the loop
        ring = lp.buffer(-0.45).exterior
        n = int(ring.length / 0.95)
        for i in range(n):
            q = ring.interpolate(i / n, normalized=True)
            if abs(q.x) < 2.0:
                continue
            parts.append(M.sphere(0.36, 10).translate([q.x, q.y, 0.95]))
        tail = petal_outline(5.2, 2.5, a=0.4, b=0.15, base=0.0, notch=0.7)
        ang = -90 - sgn * 22
        tail = sa.rotate(tail, ang, origin=(0, 0))
        parts.append(plate(tail, 0.95, refine=None))
        r = 3.1
        tail_pts.append((r * math.cos(math.radians(ang)), r * math.sin(math.radians(ang))))
    loops = union(parts).refine_to_length(0.4)

    def puff(P):
        P = P.copy()
        r = np.hypot(P[:, 0], P[:, 1])
        P[:, 2] += 1.3 * np.sin(np.clip(r / 6.2, 0, 1) * np.pi) * (P[:, 1] > -1.0) + 0.2 * np.abs(P[:, 1]) * (P[:, 1] < -1.0)
        return P
    loops = loops.warp_batch(puff)
    knot = M.sphere(1.9, 32).scale([1.0, 1.15, 0.75]).translate([0, 0, 0.7])
    L = Layout().put(union([loops, knot]))
    L.seat('prong4', 3.0, 0, 0, 1.6 + 0.43 * 3.0 * 0.4 + 0.3, 'pink')
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
