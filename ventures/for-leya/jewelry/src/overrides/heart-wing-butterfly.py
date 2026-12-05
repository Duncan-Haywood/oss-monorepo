"""a05 refine: heart-wing butterfly with heart-cut stones in the wings."""
from designs import *
import math
import numpy as np
import shapely.geometry as sg


def _a05_wing_stone(L, side, ang, dist, shape, d, color, t, point_in=True):
    a = math.radians(ang)
    px, py = side * dist * math.cos(a), dist * math.sin(a)
    out = math.degrees(math.atan2(py, px))
    rot = out + 180 if point_in else out
    m = min(d) if isinstance(d, tuple) else d
    L.seats.append(dict(kind='prong', shape=shape, d=d, pos=(px, py, t + 0.43 * m + 0.3), rot=rot, color=color))
    # solid pad under the head so the post stands on metal
    L.put(plate(sg.Point(px, py).buffer(0.5 * m + 0.5, 32), t))
    return px, py


@design('heart-wing-butterfly', 'Heart-wing Butterfly', 'ring',
        'Heart-shaped wings outlined with an engraved line, each set with a pink heart stone (5 mm upper, 4 mm lower), '
        'two white rounds on the body, slim band.')
def build_heart_wing_butterfly(size=6.0):
    p = new_ring('heart-wing-butterfly', size, 'slim', w_top=2.4)
    span, t = 16.0, 1.0
    b, _, info = butterfly3d(span, 'heart', 'spots', t, 0, 1.8, 1.8)
    L = Layout()
    L.put(b)
    Lu = span / 2 * 1.02
    for side in (1, -1):
        _a05_wing_stone(L, side, 34, Lu * 0.53, 'heart', (5, 5), 'pink', t)
        _a05_wing_stone(L, side, -45, Lu * 0.43, 'heart', (4, 4), 'blush', t)
    for y, d in ((1.19, 2.0), (-2.0, 1.5)):
        L.seat('bezel', d, 0, y, t * 0.7 + 0.43 * d + 0.05, 'white')
    L.apply(p, chain(lift(6), Wrap(p.Rtop - 0.35)))
    return p
