"""a13 refine: lace-heart -> an eyelet-lace heart: picot bead edge, a border of pierced eyelets, an engraved
inner heart line and a raised blossom with a pink stone in the middle; tiny blossoms on the shoulders."""
from designs import *
import math
import numpy as np


def _along(line, step):
    n = max(3, int(round(line.length / step)))
    return [line.interpolate(i * line.length / n) for i in range(n)]


@design('lace-heart', 'Lace Heart',
        blurb='Eyelet-lace heart with a picot edge and a raised pink blossom at its centre, blossoms on the shoulders.')
def build_lace_heart(size=6.0):
    p = new_ring('lace-heart', size, 'split', gap_top=3.8, w=1.5, t_top=1.8)
    hs = 11.0
    h = heart(hs)
    b = h.bounds
    h = sa.translate(h, -(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2)
    t = 1.0
    # eyelet border: round holes on a line inset from the edge
    holes = [sg.Point(q.x, q.y).buffer(0.62, 18) for q in _along(h.buffer(-1.6, join_style=1).exterior, 2.05)]
    shp = h.difference(so.unary_union(holes))
    m = plate(shp, t, refine=None)
    # engraved inner heart line (shallow groove)
    inner = sa.scale(h, 0.6, 0.6, origin=(0, -0.3)).exterior
    gpts = np.array([[c[0], c[1], t + 0.05] for c in list(inner.coords)[::3]])
    m = m - capsule_chain(gpts, 0.22, 8, closed=True)
    # picot edge: beads along the outline
    picots = [M.sphere(0.5, 12).translate([q.x, q.y, 0.5]) for q in _along(h.exterior, 1.05)]
    m = union([m] + picots).refine_to_length(0.4)
    # gentle dome
    m = m.warp_batch(lambda P: np.stack([P[:, 0], P[:, 1],
                                         P[:, 2] + 0.7 * (1 - (P[:, 0] ** 2 + P[:, 1] ** 2) / 36).clip(0)], 1))
    L = Layout().put(m)
    fl, fs = blossom(2.5, 'prong4', 'pink', 5, 2.5, 2.4, ROUND, 14)
    L.put(fl, fs, x=0, y=0.2, z=t + 0.4, rot=18)
    for sgn in (-1, 1):
        bb, bs = blossom(1.5, 'cup', 'blush', 5, 2.0, 1.9, ROUND, 10)
        L.put(bb, bs, x=sgn * 7.0, y=-0.6, rot=30 * sgn)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
