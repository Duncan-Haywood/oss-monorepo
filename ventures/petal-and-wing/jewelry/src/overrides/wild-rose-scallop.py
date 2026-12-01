"""a03 refine: wild-rose-scallop. Five notched, gently cupped petals, a 4 mm pink stone in six prongs ringed
by twelve beaded stamens, and a rosebud with leaves on each shoulder of a scalloped band."""
from designs import *
import math
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a03lib_" + _os.path.basename(__file__)[:-3],
                                 _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a03_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


def rosebud(t=1.0):
    """closed bud: three wrapped petals around a dome, plus a two-sepal calyx."""
    parts = A.ring_of(A.petal3d_n(2.2, 2.2, t, ROUND, 62, 0.15, 0.25, groove=False, round_r=0.4), 3, r0=0.2, z=0.2)
    parts.append(M.sphere(1.05, 20).scale([1, 1, 1.15]).translate([0, 0, 1.4]))
    parts.append(M.cylinder(1.0, 1.1, 1.1, 24))
    return union(parts)


@design('wild-rose-scallop', 'Wild Rose on Scallops', 'ring',
        'A wild rose of five notched petals with a ring of beaded stamens around a 4 mm pink stone, and a rosebud '
        'with leaves on each shoulder of a scalloped band.')
def build_wild_rose_scallop(size=6.0):
    p = new_ring('wild-rose-scallop', size, 'scallop', w=2.8, t=1.6)
    L = Layout()
    parts = A.ring_of(A.petal3d_n(5.0, 4.6, 1.0, dict(a=0.55, b=0.3, notch=0.8), 8, 0.18, 0.15, groove=True), 5)
    parts.append(M.cylinder(1.7, 2.0, 1.8, 40))
    # stamens: twelve 0.8 mm wires with 0.9 mm beads, fanning out from under the stone
    for k in range(12):
        a = 2 * math.pi * (k + 0.5) / 12
        tip = [3.0 * math.cos(a), 3.0 * math.sin(a), 1.95]
        parts.append(capsule_chain([[1.2 * math.cos(a), 1.2 * math.sin(a), 1.0], tip], 0.4, 10))
        parts.append(M.sphere(0.48, 12).translate(tip))
    L.put(union(parts))
    L.seat('prong6', 4.0, 0, 0, 1.7 + 0.43 * 4.0 + 0.45, 'pink')
    for sgn in (-1, 1):
        x = sgn * 7.1
        L.put(rosebud(), x=x, z=-0.1)
        L.put(A.leaf_n(3.2, 1.9), x=sgn * 5.0, y=1.0 * sgn, rot=(28 if sgn > 0 else 208), z=-0.1)
        L.put(A.leaf_n(3.0, 1.7), x=x + sgn * 0.8, y=-0.6 * sgn, rot=(-22 if sgn > 0 else 158), z=-0.1)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
