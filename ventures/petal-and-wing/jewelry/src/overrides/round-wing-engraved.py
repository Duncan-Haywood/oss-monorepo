"""a05 refine: engraved round-wing butterfly with dewdrop accents."""
from designs import *
import math
import numpy as np
import shapely.geometry as sg


def _a05_stone(L, side, ang, dist, kind, d, color, t, shape=None, point_in=True, pad=True):
    """stone on a wing at polar (ang, dist) from the body; girdle sits just above a solid pad."""
    a = math.radians(ang)
    px, py = side * dist * math.cos(a), dist * math.sin(a)
    m = min(d) if isinstance(d, tuple) else d
    if shape:
        out = math.degrees(math.atan2(py, px))
        L.seats.append(dict(kind='prong', shape=shape, d=d, pos=(px, py, t + 0.43 * m + 0.3),
                            rot=out + 180 if point_in else out, color=color))
    elif kind == 'bezel':
        L.seat('bezel', d, px, py, t + 0.43 * d + 0.1, color)
    elif kind == 'cup':
        L.seat('cup', d, px, py, t + 0.43 * d - 0.05, color)
    else:
        L.seat(kind, d, px, py, t + 0.43 * m + 0.3, color)
    if pad:
        L.put(plate(sg.Point(px, py).buffer(0.5 * m + 0.5, 32), t))
    return px, py


@design('round-wing-engraved', 'Round-wing Engraved Butterfly', 'ring',
        'Solid rounded wings with engraved veins and border, a 1.5 mm white dewdrop in each wing, '
        'two blush stones (2.5 and 1.8 mm) bezel-set on the body.')
def build_round_wing_engraved(size=6.0):
    p = new_ring('round-wing-engraved', size, 'taper')
    span, t = 15.0, 1.0
    Lu = span / 2 * 1.02
    b, _, info = butterfly3d(span, 'round', 'engraved', t, 0, 1.8, 1.8)
    L = Layout()
    L.put(b)
    for side in (1, -1):
        _a05_stone(L, side, 32 + 9, Lu * 0.62, 'bezel', 1.5, 'white', t, pad=False)
        _a05_stone(L, side, -38 + 8, Lu * 0.5, 'bezel', 1.5, 'white', t, pad=False)
    for y, d in ((0.9, 2.5), (-2.6, 1.8)):
        L.seat('bezel', d, 0, y, t * 0.7 + 0.43 * d + 0.05, 'blush')
    L.apply(p, chain(lift(6), Wrap(p.Rtop - 0.35)))
    return p
