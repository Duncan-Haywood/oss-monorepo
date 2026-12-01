from designs import *
import math
import shapely.affinity as sa

# a01: heart petal clover refined (kept as the METAL-petal clover; heart-petal-stone-clover is the all-stone one).
# Four heart-shaped petals, bent like sheet metal (no knife-thin rims), each pierced with a tiny heart;
# a pink centre in a four-prong head, clean gaps between petals so each heart reads.


def bent_plate(outline, L, W, t=1.0, tilt=10, k_cross=0.15, k_len=0.05):
    m = plate(outline, t, 0.0, refine=None).refine_to_length(0.35)
    tr = math.radians(tilt)

    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        k = np.maximum(k_cross * (0.35 + 0.65 * np.clip(x / L, 0, 1)), 1e-4)
        R = 1.0 / k
        th = y / R
        y2 = (R - z) * np.sin(th)
        z2 = R - (R - z) * np.cos(th)
        R2 = 1.0 / k_len
        ph = np.clip(x, 0, None) / R2
        x3 = np.where(x > 0, (R2 - z2) * np.sin(ph), x)
        z3 = np.where(x > 0, R2 - (R2 - z2) * np.cos(ph), z2)
        return np.stack([x3 * np.cos(tr) - z3 * np.sin(tr), y2, x3 * np.sin(tr) + z3 * np.cos(tr)], 1)
    return m.warp_batch(f)


@design('heart-petal-clover', 'Heart Petal Clover', 'ring',
        'Four heart-shaped silver petals, each pierced with a tiny heart, round a 4 mm pink stone in four prongs.')
def build_heart_petal_clover(size=6.0):
    p = new_ring('heart-petal-clover', size, 'taper', w_top=3.0)
    d = 4.0
    Lp, Wp = 5.4, 4.3
    out = petal_outline(Lp, Wp, a=0.55, b=0.3, notch=0.9)
    hole = sa.translate(sa.rotate(heart(1.75), -90, origin=(0, 0)), 0.6 * Lp, 0)
    out = out.difference(hole)
    pet = bent_plate(out, Lp, Wp, 1.0, tilt=12, k_cross=0.2, k_len=0.07)
    parts = [pet.rotate([0, 0, 45 + 90 * i]) for i in range(4)]
    zc = 0.43 * d + 0.95
    parts.append(M.cylinder(zc - 1.2, 0.36 * d + 0.45, 0.36 * d + 0.45, 32))
    L = Layout().put(union(parts), [dict(kind='prong4', d=d, pos=(0, 0, zc), color='pink')])
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
