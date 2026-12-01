"""a03 refine: starflower-pave-shoulders. Six soft-pointed star petals, each set with a 1.8 mm pink stone,
a second tier of small petals, a 4 mm white centre in six prongs, and three graduated stones (2/1.8/1.5 mm)
flush-set along each shoulder."""
from designs import *
import math
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a03lib_" + _os.path.basename(__file__)[:-3],
                                 _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a03_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)

STAR = dict(a=0.55, b=0.7)


@design('starflower-pave-shoulders', 'Starflower with Stone Shoulders', 'ring',
        'Six star petals each set with a tiny pink stone around a 4 mm white centre; three graduated stones '
        'flush-set along each shoulder.')
def build_starflower_pave_shoulders(size=6.0):
    p = new_ring('starflower-pave-shoulders', size, 'taper', w_top=3.4, t_top=1.9, w_bot=2.0)
    L = Layout()
    Lp, tilt, t, cup = 6.0, 10, 1.0, 0.15
    pet = A.petal3d_n(Lp, 4.0, t, STAR, tilt, cup, 0.15, groove=False, round_r=0.65)
    parts = A.ring_of(pet, 6)
    parts += A.ring_of(A.petal3d_n(3.4, 2.1, t, STAR, 26, 0.15, 0.12, groove=False, round_r=0.6), 6, rot0=30, z=0.45)
    parts.append(M.cylinder(2.2, 1.9, 1.7, 32))
    L.put(union(parts))
    # a 1.5 mm stone on each petal
    xs = 4.0
    s = cup * Lp * (xs / Lp) ** 2 + t
    tr = math.radians(tilt)
    X, Z = xs * math.cos(tr) - s * math.sin(tr), xs * math.sin(tr) + s * math.cos(tr)
    for i in range(6):
        a = math.radians(60 * i)
        A.cup_seat(L, 1.8, X * math.cos(a), X * math.sin(a), Z + 0.43 * 1.8 + 0.25 - 0.3, 'pink')
    # centre
    L.seat('prong6', 4.0, 0, 0, 2.2 + 0.43 * 4.0 + 0.35, 'white')
    # shoulders: graduated cups on the band top
    for sgn in (-1, 1):
        for x, d, c in ((7.4, 2.0, 'pink'), (9.9, 1.8, 'white'), (12.1, 1.5, 'pink')):
            # flush (gypsy) set into the band top: no snag, nothing to bend
            L.seat('flush', d, sgn * x, 0, 0.12 - (x - 7.4) * 0.035, c)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
