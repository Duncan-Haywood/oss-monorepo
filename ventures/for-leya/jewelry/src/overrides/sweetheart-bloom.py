"""a03 refine: sweetheart-bloom. A 6 mm pink heart-cut stone in prongs sits in a bloom of six notched heart
petals; a little silver heart with a 1.5 mm stone on each shoulder of a softly twisting ribbon band."""
from designs import *
import math
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a03lib_" + _os.path.basename(__file__)[:-3],
                                 _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a03_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('sweetheart-bloom', 'Sweetheart Bloom', 'ring',
        'A 6 mm pink heart-cut stone in a bloom of six heart-shaped petals, with a small stone-set silver heart '
        'on each shoulder of a softly twisting ribbon band.')
def build_sweetheart_bloom(size=6.0):
    p = new_ring('sweetheart-bloom', size, 'ribbon', twist_turns=0.5, w=2.6, t=1.5)
    L = Layout()
    parts = A.ring_of(A.petal3d_n(5.6, 4.4, 1.0, HEART, 9, 0.18, 0.15, groove=True), 6, rot0=0)
    parts.append(M.cylinder(1.6, 2.4, 2.2, 40))
    L.put(union(parts))
    L.seats.append(dict(kind='prong', shape='heart', d=(6, 6), pos=(0, 0.3, 3.3),
                        rot=-90, color='pink'))
    for sgn in (-1, 1):
        x = sgn * 7.0
        h = A.soft(heart(4.2), 0.3)
        L.put(plate(h, 1.0, refine=None), x=x, z=-0.25, rot=-90 * sgn)
        A.cup_seat(L, 1.5, x - sgn * 0.25, 0, 0.75 + 0.43 * 1.5 + 0.25 - 0.1, 'blush')
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
