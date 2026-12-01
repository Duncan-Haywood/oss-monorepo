"""a05 refine: scalloped butterfly with pear-cut upper wings."""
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


@design('scalloped-butterfly', 'Scalloped Butterfly', 'ring',
        'Scalloped filigree wings, each upper wing set with a lavender 6x4 pear, each lower wing a 2.5 mm pink round; '
        'two white stones on the body, beaded band.')
def build_scalloped_butterfly(size=6.0):
    p = new_ring('scalloped-butterfly', size, 'beaded')
    span, t = 16.0, 1.0
    Lu = span / 2 * 1.02
    b, _, info = butterfly3d(span, 'scalloped', 'filigree', t, 0, 1.8, 1.8)
    L = Layout()
    L.put(b)
    for side in (1, -1):
        _a05_stone(L, side, 30, Lu * 0.55, 'prong', (6, 4), 'lavender', t, shape='pear')
        _a05_stone(L, side, -44, Lu * 0.43, 'prong4', 2.5, 'pink', t)
    for y, d in ((1.19, 2.0), (-2.0, 1.5)):
        L.seat('bezel', d, 0, y, t * 0.7 + 0.43 * d + 0.05, 'white')
    L.apply(p, chain(lift(8), Wrap(p.Rtop - 0.35)))
    return p
