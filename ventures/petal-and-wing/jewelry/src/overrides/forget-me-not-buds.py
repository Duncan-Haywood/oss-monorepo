"""a03 refine: forget-me-not-buds. A forget-me-not whose five petals are 3 mm aqua stones in four-prong heads
(neighbouring prongs meet like shared prongs) around a 2.5 mm yellow eye, silver petals peeping between them,
and on each shoulder a little pink-eyed bud and a leaf, on a woven vine shank."""
from designs import *
import math
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a03lib_" + _os.path.basename(__file__)[:-3],
                                 _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a03_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('forget-me-not-buds', 'Forget-me-not with Buds', 'ring',
        'Five 3 mm aqua stones form a forget-me-not around a yellow eye, silver petals peeping between; a pink-eyed '
        'bud and a leaf on each shoulder of a woven vine shank.')
def build_forget_me_not_buds(size=6.0):
    p = new_ring('forget-me-not-buds', size, 'vine', wire_r=0.62)
    L = Layout()
    # base disc + silver petals between the stone petals
    parts = [plate(sg.Point(0, 0).buffer(4.3, 64), 0.95, refine=None)]
    parts += A.ring_of(A.petal3d_n(6.0, 3.4, 1.0, ROUND, 6, 0.12, 0.1, groove=True), 5, rot0=36, z=0.1)
    L.put(union(parts))
    r, d = 3.5, 3.0
    zg = 0.95 + 0.43 * d + 0.6 - 0.25
    for k in range(5):
        a = 72.0 * k
        L.put(M.cylinder(zg - 0.43 * d - 0.6 + 0.2, 1.25, 1.25, 24).translate(
            [r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), 0.5]))
        L.seats.append(dict(kind='prong4', d=d, pos=(r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), zg),
                            rot=a, color='aqua'))
    L.put(M.cylinder(zg - 0.4, 1.4, 1.4, 24).translate([0, 0, 0.5]))
    A.cup_seat(L, 2.5, 0, 0, zg + 0.1, 'yellow')
    # shoulders: bud + leaf
    for sgn in (-1, 1):
        bx = sgn * 7.6
        bud = A.ring_of(A.petal3d_n(2.5, 2.2, 1.0, ROUND, 12, 0.12, 0.1, groove=False), 5, rot0=18)
        bud.append(M.cylinder(1.0, 1.0, 1.0, 24))
        L.put(union(bud), x=bx, y=0.5 * sgn, z=-0.2)
        A.cup_seat(L, 1.5, bx, 0.5 * sgn, 0.75 + 0.43 * 1.5 + 0.25, 'pink')
        L.put(A.leaf_n(4.0, 2.1), x=sgn * 5.0, y=-1.2 * sgn, rot=(-35 if sgn > 0 else 145))
        L.put(A.leaf_n(3.0, 1.8), x=bx + sgn * 1.2, y=0.6 * sgn, rot=(20 if sgn > 0 else 200), z=-0.2)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
