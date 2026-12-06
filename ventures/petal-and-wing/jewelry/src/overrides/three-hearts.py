"""a20: Three Hearts, redone as a compact trefoil: a 6 mm pink heart and two 5 mm blush hearts, points meeting
round a 2 mm white centre stone ringed by three 2 mm white accents, all prong set on a low gallery plate. Compact (11 x 11 mm) so the wrap
barely tilts the side stones. No-gems: domed metal hearts sitting in the same prongs."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _a20_lib import *

PT = 0.9
Y0 = -1.3  # centre the cluster on the band


def three_hearts_layout(L):
    discs = [sg.Point(0, Y0).buffer(1.6)]
    for a, s, r, col in ((90, 6.0, 4.6, 'pink'), (210, 5.0, 4.1, 'blush'), (330, 5.0, 4.1, 'blush')):
        x, y = r * math.cos(math.radians(a)), Y0 + r * math.sin(math.radians(a))
        rot = a + 180  # jlib's heart outline has its point at +X, so +180 points it at the centre
        L.seats.append(dict(kind='prong', shape='heart', d=(s, s), pos=(x, y, PT + fz(s) - 0.3), rot=rot, color=col))
        o = sa.translate(sa.rotate(fancy_outline('heart', s, s), rot, origin=(0, 0)), x, y)
        discs.append(sa.scale(o, 0.7, 0.7, origin=(x, y)))
        discs.append(sg.LineString([(0, Y0), (x, y)]).buffer(0.9))
    L.seat('prong4', 2.0, 0, Y0, PT + fz(2.0) + 0.2, 'white')
    for a in (30, 150, 270):  # white accents in the gaps between the lobes
        x, y = 2.6 * math.cos(math.radians(a)), Y0 + 2.6 * math.sin(math.radians(a))
        L.seat('prong4', 2.0, x, y, PT + fz(2.0), 'white')
    discs.append(sg.box(-6.0, -0.9, 6.0, 0.9))  # seat the gallery along the band
    base = so.unary_union(discs).buffer(0.5).buffer(-0.5)
    L.put(plate(base, PT, refine=None))
    return L


@design('three-hearts', 'Three Hearts', 'ring',
        'Trefoil of heart stones (6 mm pink, two 5 mm blush), points meeting round a sparkle of four small white stones.')
def build_three_hearts(size=6.0):
    p = nice(new_ring('three-hearts', size, 'taper', w_top=2.8, t_top=1.7, w_bot=1.8))
    L = Layout()
    three_hearts_layout(L)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
