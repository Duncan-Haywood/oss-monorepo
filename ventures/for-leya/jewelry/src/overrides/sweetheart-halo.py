"""a13 refine: sweetheart-halo -> a 6 mm pink heart in three prongs, a halo of 1.5 mm white rounds in cups
following the heart outline, a small blossom on each shoulder of a split shank."""
from designs import *
import math
import numpy as np


def _points_along(line, step):
    n = max(3, int(round(line.length / step)))
    return [line.interpolate(i * line.length / n) for i in range(n)], line.length / n


@design('sweetheart-halo', 'Sweetheart Halo',
        blurb='6 mm pink heart in three prongs inside a halo of 1.8 mm white stones, a blossom on each shoulder of a tapered band.')
def build_sweetheart_halo(size=6.0):
    p = new_ring('sweetheart-halo', size, 'taper', w_top=3.4, t_top=1.8)
    L = Layout()
    hs = 6.0
    ht = fancy_outline('heart', hs, hs)
    ht = sa.rotate(ht, -90, origin=(0, 0))      # point toward -y
    pt = 0.9
    # halo centre line: heart girdle outline pushed out
    halo_line = ht.buffer(1.7, join_style=1).exterior
    pts, step = _points_along(halo_line, 2.5)
    zc_h = pt + 0.43 * 1.8 + 0.4
    discs = [ht.buffer(0.3)]
    for q in pts:
        L.seat('bezel', 1.8, q.x, q.y, zc_h, 'white')
        discs.append(sg.Point(q.x, q.y).buffer(1.1))
        # straight-walled collar (library bezel tapers to ~0.45 mm at the girdle)
        L.put(M.cylinder(0.9 + 0.1 * 1.8 + 0.35, 0.93 + 0.6, 0.93 + 0.6, 32), x=q.x, y=q.y, z=zc_h - 0.9)
    base = so.unary_union(discs).buffer(0.25).buffer(-0.25)
    # gentle pierced window in the plate under the heart (lighter, lets light into the stone)
    base = base.difference(sa.scale(ht, 0.35, 0.35, origin=(0, 0)))
    L.put(plate(base, pt, refine=None))
    # raised collar so the heart head stands on metal
    L.put(plate(sa.scale(ht, 0.62, 0.62, origin=(0, 0)).difference(sa.scale(ht, 0.3, 0.3, origin=(0, 0))), 0.9,
                pt - 0.1, refine=None))
    L.seats.append(dict(kind='prong', shape='heart', d=(hs, hs), pos=(0, 0, pt + 2.5), rot=-90, color='pink'))
    # shoulder blossoms + tiny leaves
    for sgn in (-1, 1):
        b, bs = blossom(1.8, 'cup', 'blush', 5, 2.3, 2.1, HEART, 10)
        L.put(b, bs, x=sgn * 7.6, y=0.0, rot=18 * sgn)
        L.put(leaf(2.6, 1.4), x=sgn * 9.2, y=0.2, rot=0 if sgn > 0 else 180)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
