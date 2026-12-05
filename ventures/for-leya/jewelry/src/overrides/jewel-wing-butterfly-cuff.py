"""a20: Jewel-wing Butterfly Cuff, refined. Three stone-wing butterflies with CALIBRATED stones (the original
scaled the side ones to 5.6x3.6 / 4x2.6 pears that no supplier stocks), clearance-solved wings on milgrain
wing plates, and a trail of graduated white stones down each side. No-gems: domed metal stones in the prongs."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _a20_lib import *
from _a20_bfly import jewel_butterfly


@design('jewel-wing-butterfly-cuff', 'Jewel-wing Butterfly Cuff', 'bracelet',
        'Slim cuff with three stone-wing butterflies (pear wings, marquise bodies) and white stones trailing down the sides.')
def build_jewel_wing_butterfly_cuff(size=None):
    p = nice(new_cuff('jewel-wing-butterfly-cuff', w=3.8, t=1.8, taper=0.25))
    L = Layout()
    sub = Layout()
    jewel_butterfly(sub, ('pear', 7, 5), ('pear', 5, 3), ('pink', 'peach'), body=('marquise', 6, 3, 'white'),
                    accent=None, openwork=False)
    L.put(union(sub.parts), sub.seats, x=0)
    for sgn, cols in ((-1, ('lavender', 'pink')), (1, ('aqua', 'mint'))):
        sub = Layout()
        jewel_butterfly(sub, ('pear', 6, 4), ('pear', 5, 3), cols, body=('marquise', 5, 2.5, 'white'),
                        accent=None, openwork=False)
        L.put(union(sub.parts), sub.seats, x=sgn * 18.5, rot=-sgn * 14)
        for x_, d_ in ((27.5, 2.5), (31.0, 2.0), (34.0, 1.8), (36.7, 1.5)):
            L.put(M.cylinder(1.0, d_ / 2 + 0.55, d_ / 2 + 0.45, 24).translate([sgn * x_, 0, 0]))
            L.seat('prong4', d_, sgn * x_, 0, 1.0 + fz(d_) - 0.25, 'white')
    L.apply(p, cuff_wrap(p))
    return p
