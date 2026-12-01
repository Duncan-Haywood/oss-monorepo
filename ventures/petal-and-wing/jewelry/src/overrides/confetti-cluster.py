"""a19 refine: confetti-cluster as a dense, softly domed pastel cluster on a solid gallery plate."""
from designs import *
import math
import numpy as np


def _relax_pack(sizes, gap=0.8, aspect=1.3, seed=11, iters=1400):
    """compact packing of round stones: repel to keep girdle gap, pull toward an elliptical centre."""
    rng = np.random.default_rng(seed)
    n = len(sizes)
    r = np.array(sizes) / 2.0
    P = rng.normal(0, 3.0, (n, 2))
    P[0] = 0
    for it in range(iters):
        F = np.zeros_like(P)
        for i in range(n):
            for j in range(i + 1, n):
                d = P[j] - P[i]
                dist = np.hypot(*d) + 1e-9
                need = r[i] + r[j] + gap
                if dist < need:
                    push = (need - dist) * 0.5 * d / dist
                    F[i] -= push
                    F[j] += push
        pull = P * np.array([1.0, aspect])
        if it < iters - 250:
            F -= 0.02 * pull
        F[0] -= 0.2 * P[0]  # keep the big stone central
        P += F
    return P


def confetti(L):
    plate_t = 0.9
    spec = [(4.0, 'pink'), (3.0, 'lavender'), (3.0, 'aqua'), (2.5, 'mint'), (2.5, 'peach'), (2.5, 'yellow'),
            (2.0, 'lavender'), (2.0, 'pink'), (2.0, 'aqua'), (1.8, 'peach'), (1.8, 'mint'), (1.8, 'yellow'),
            (1.5, 'pink'), (1.5, 'lavender'), (1.5, 'aqua')]
    sizes = [d for d, _ in spec]
    P = _relax_pack(sizes)
    discs = []
    for (d, col), (x, y) in zip(spec, P):
        dome = 0.55 * max(0.0, 1 - (x / 7.5) ** 2 - (y / 6.0) ** 2)
        L.seat('prong4' if d < 3.5 else 'prong6', d, float(x), float(y), plate_t + fz(d) + dome, col, bead='dome_gran')
        discs.append(sg.Point(x, y).buffer(d / 2 + 0.1))
    base = so.unary_union(discs).buffer(0.7).buffer(-0.9)
    L.put(plate(base, plate_t + 0.5, z0=-0.5, refine=None))
    return L


mk_fancy('confetti-cluster', 'Confetti Cluster', 'taper', confetti, dict(w_top=3.4, t_top=1.8),
         'Softly domed cluster of fifteen pastel rounds (1.5-4 mm) packed tight on a solid gallery: '
         'pink, lavender, aqua, mint, peach and yellow confetti.')

if __name__ == '__main__':
    P = _relax_pack([4, 3, 3, 2.5, 2.5, 2.5, 2, 2, 2, 1.8, 1.8, 1.8, 1.5, 1.5, 1.5])
    s = [4, 3, 3, 2.5, 2.5, 2.5, 2, 2, 2, 1.8, 1.8, 1.8, 1.5, 1.5, 1.5]
    g = min(np.hypot(*(P[i] - P[j])) - (s[i] + s[j]) / 2 for i in range(len(s)) for j in range(i + 1, len(s)))
    print('min gap', round(g, 2), 'bbox', P.min(0) - 2, P.max(0) + 2)
