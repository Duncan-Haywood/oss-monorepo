"""a08 refine: Forget-me-not Eternity -- notched five-petal blooms with 2 mm aqua stones, leaf sprigs between."""
from designs import *
import math

FMN = dict(a=0.5, b=0.3, notch=0.35)


def a08_fmn(d, color, rot=0.0):
    layers = [dict(n=5, L=2.7, W=2.6, t=0.95, tilt=12, cup=0.2, cross=0.28, shape=FMN, groove=True, rot=rot)]
    return flower3d(layers, dict(d=d, kind='bezel', color=color, z=0.45 + 0.43 * d))


def a08_sprig():
    lf = leaf3d(2.7, 1.6, 0.95, 0.0, 8, 0.12, False)
    m = union([lf.rotate([0, 0, 60]), lf.rotate([0, 0, -120]),
               M.sphere(0.75, 16).scale([1, 1, 0.8]).translate([0, 0, 0.6])])
    return m


@design('forget-me-not-eternity', 'Forget-me-not Eternity',
        blurb='Seven notched forget-me-nots with aqua stones, linked by little leaf sprigs all the way round.')
def build_forget_me_not_eternity(size=6.0):
    p = new_ring('forget-me-not-eternity', size, 'slim', w_bot=1.9, w_top=1.9, t_bot=1.5, t_top=1.5)
    R = p.Rtop - 0.35
    circ = 2 * math.pi * R
    L = Layout()
    n = 7
    for i in range(n):
        x = i * circ / n
        x = x - circ if x > circ / 2 else x
        m, s = a08_fmn(2.0, 'aqua', rot=90 + 13 * i)
        L.put(m, s, x=x)
        xs = x + circ / (2 * n)
        xs = xs - circ if xs > circ / 2 else xs
        L.put(a08_sprig(), x=xs, z=0.05, rot=0 if i % 2 else 180)
    L.apply(p, Wrap(R))
    return p
