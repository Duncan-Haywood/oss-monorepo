"""a05 refine: jewelled eye-spot butterfly."""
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
        L.seat('bezel', d, px, py, t + 0.43 * d - 0.2, color)
    elif kind == 'cup':
        L.seat('cup', d, px, py, t + 0.43 * d - 0.05, color)
    else:
        L.seat(kind, d, px, py, t + 0.43 * m + 0.3, color)
    if pad:
        L.put(plate(sg.Point(px, py).buffer(0.5 * m + 0.5, 32), t))
    return px, py


@design('spotted-butterfly', 'Jewelled Spot Butterfly', 'ring',
        'Classic butterfly with an engraved border line and four bezel-set eye spots '
        '(3.5 mm pink upper, 2.5 mm lavender lower), a white stone on the thorax.')
def build_spotted_butterfly(size=6.0):
    p = new_ring('spotted-butterfly', size, 'taper', w_top=2.8)
    span, t = 15.5, 1.0
    Lu = span / 2 * 1.02
    b, _, info = butterfly3d(span, 'classic', 'spots', t, 0, 1.8, 2.0)
    L = Layout()
    L.put(b)
    for side in (1, -1):
        _a05_stone(L, side, 28, Lu * 0.6, 'bezel', 3.5, 'pink', t)
        _a05_stone(L, side, -42, Lu * 0.45, 'bezel', 2.5, 'lavender', t)
    L.seat('bezel', 2.0, 0, info['body_len'] * 0.12, t * 0.7 + 0.43 * 2.0 + 0.05, 'white')
    L.apply(p, chain(lift(7), Wrap(p.Rtop - 0.35)))
    return p
