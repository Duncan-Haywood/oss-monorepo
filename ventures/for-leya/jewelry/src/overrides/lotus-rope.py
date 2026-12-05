"""a03 refine: lotus-rope. Low, wide lotus: eight soft-pointed outer petals, eight upright inner petals that
cup a 4 mm lavender stone in six prongs, a calyx seat on the rope, and two leaves with a 1.5 mm aqua dewdrop
on each shoulder. (The old version stood on a narrow post, petals were knife-tipped and the
4.5 mm stone was not a stock size.)"""
from designs import *
import math
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a03lib_" + _os.path.basename(__file__)[:-3],
                                 _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a03_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)

LOTUS = dict(a=0.65, b=0.85)


def lily_pad(r=2.3, t=1.0):
    disc = sg.Point(0, 0).buffer(r, 48)
    wedge = sg.Polygon([(0, 0), (r * 1.3, -0.55), (r * 1.3, 0.55)])
    out = A.soft(disc.difference(wedge), 0.3)
    m = plate(out, t, refine=None)
    for k in range(5):  # radiating veins
        a = math.radians(40 + 70 * k)
        m = m - capsule_chain([[0.5 * math.cos(a), 0.5 * math.sin(a), t + 0.05],
                               [1.7 * math.cos(a), 1.7 * math.sin(a), t + 0.05]], 0.17, 8)
    return m.refine_to_length(0.35).warp_batch(lambda P: np.stack(
        [P[:, 0], P[:, 1], P[:, 2] + 0.08 * (P[:, 0] ** 2 + P[:, 1] ** 2)], 1))


@design('lotus-rope', 'Lotus on Rope', 'ring',
        'A low, wide lotus of two petal tiers cupping a 4 mm lavender stone, with two leaves and a tiny aqua '
        'dewdrop on each shoulder of a twisted rope shank.')
def build_lotus_rope(size=6.0):
    p = new_ring('lotus-rope', size, 'rope', wire_r=0.6, helix_r=0.5)
    L = Layout()
    parts = [M.cylinder(1.0, 2.2, 2.6, 40).translate([0, 0, -0.45])]  # calyx seat on the rope
    parts += A.ring_of(A.petal3d_n(5.0, 3.0, 1.0, LOTUS, 16, 0.22, 0.2, groove=True, vein=0.2, round_r=0.6), 8, rot0=0)
    parts += A.ring_of(A.petal3d_n(3.9, 2.5, 1.0, LOTUS, 52, 0.18, 0.2, groove=False, round_r=0.55), 8, rot0=22.5, r0=1.3, z=0.55)
    L.put(union(parts))
    L.seat('prong6', 4.0, 0, 0, 2.7, 'lavender')
    for sgn in (-1, 1):
        # a pair of lotus leaves lying along the rope, a tiny aqua dewdrop where they meet
        L.put(A.leaf_n(4.0, 2.1, tilt=2), x=sgn * 4.4, y=0.5 * sgn, z=-0.25, rot=(12 if sgn > 0 else 192))
        L.put(A.leaf_n(3.2, 1.8, tilt=2), x=sgn * 4.6, y=-0.4 * sgn, z=-0.25, rot=(-28 if sgn > 0 else 152))
        A.cup_seat(L, 1.5, sgn * 5.0, 0.05 * sgn, 0.75 + 0.43 * 1.5 + 0.25 - 0.35, 'aqua')
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
