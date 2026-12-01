"""a12 refine: Forget-me-not Cluster -- a raised prong-set centre bloom ringed by six smaller
round-petal forget-me-nots, aqua and blush stones; petals sized so each flower reads."""
from designs import *
import math


def _fmn(d, Lp, color, rot, tilt=16):
    layers = [dict(n=5, L=Lp, W=Lp * 0.98, t=0.95, tilt=tilt, cup=0.22, cross=0.3, shape=ROUND, groove=Lp > 3.0, rot=rot)]
    k = 'prong4' if d >= 2 else 'cup'
    return flower3d(layers, dict(d=d, kind=k, color=color, z=0.45 + 0.43 * d + (0.3 if k != 'cup' else 0)))


@design('forget-me-not-cluster', 'Forget-me-not Cluster', blurb='A raised centre forget-me-not with a prong-set '
        '2.5 mm aqua stone, ringed by six smaller round-petal blooms in aqua and blush (pink buds).')
def build_forget_me_not_cluster(size=6.0):
    p = new_ring('forget-me-not-cluster', size, 'taper', w_top=3.2)
    L = Layout()
    for i in range(6):
        a = 2 * math.pi * i / 6 + 0.25
        d = 1.8 if i % 2 == 0 else 1.5
        m, s = _fmn(d, d / 2 + 1.75, 'aqua' if i % 2 == 0 else 'blush', 40 * i + 7)
        L.put(m, s, x=4.4 * math.cos(a) * 1.08, y=4.4 * math.sin(a) * 0.9, z=-0.1)
    m, s = _fmn(2.5, 3.2, 'aqua', 18, tilt=20)
    L.put(m, s, z=0.45)
    L.put(M.cylinder(0.8, 1.9, 1.9, 32), z=-0.2)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
