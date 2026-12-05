"""a04 refine: lace-butterfly -> wings pierced with a real honeycomb lace (1.07 mm hexagonal cells on a 1.9 mm grid, 0.83 mm bars), mirrored, a
picot edge of little beads all round like crochet lace, three bezel-set stones down the body (pink 2.5, blush
2.0, pink 1.5), lifted wings on a tapered band."""
from designs import *
import math
import numpy as np


def _a04_lace_wing(wing, rim=0.85, r=0.55, pitch=1.78):
    """honeycomb lace; tries grid offsets and keeps the one that opens the most wing."""
    best = None
    for ox in np.linspace(0, pitch, 7, endpoint=False):
        for oy in np.linspace(0, pitch * 0.866 * 2, 7, endpoint=False):
            k = _a04_lace_try(wing, rim, r, pitch, ox, oy)
            if best is None or k.area < best.area:
                best = k
    return best


def _a04_lace_try(wing, rim, r, pitch, ox, oy):
    inner = wing.buffer(-rim, join_style=1)
    minx, miny, maxx, maxy = inner.bounds
    minx, miny = minx - ox, miny - oy
    cs, row, y = [], 0, miny - pitch
    while y <= maxy + pitch:
        x = minx - pitch + (pitch / 2 if row % 2 else 0)
        while x <= maxx + pitch:
            # hexagon cell (flat sides toward neighbours): bar width = pitch - sqrt(3) * r = 0.83 mm
            cs.append(sg.Polygon([(x + r * math.cos(math.radians(30 + 60 * k)), y + r * math.sin(math.radians(30 + 60 * k)))
                                  for k in range(6)]))
            x += pitch
        y += pitch * 0.866
        row += 1
    # whole cells only, fully inside the rim (identical hexagons, every bar >= 0.83 mm)
    keep_cells = [c for c in cs if inner.contains(c)]
    return wing.difference(so.unary_union(keep_cells)) if keep_cells else wing


def _a04_picot(wing, step=1.15, r=0.45, out=0.2):
    ring = wing.buffer(out - r * 0.2).exterior
    n = max(6, int(ring.length / step))
    return [ring.interpolate(i * ring.length / n) for i in range(n)]


@design('lace-butterfly', 'Lace Butterfly', 'ring',
        'Butterfly with honeycomb-pierced lace wings and a beaded picot edge, three pink-to-blush stones down '
        'the body, tapered band.')
def build_lace_butterfly(size=6.0):
    p = new_ring('lace-butterfly', size, 'taper', w_top=2.8)
    span, t = 16.5, 1.0
    L = Layout()
    body, _, binfo = butterfly3d(span, 'classic', 'solid', t, 0, antennae=True)
    right, left, info = butterfly_wings2d(span, 'classic', 1.0)
    cutw = plate(right.union(left).difference(sg.box(-1.05, -20, 1.05, 20)), t + 0.4, -0.2, refine=None)
    L.put(body - cutw)
    lace_r = _a04_lace_wing(right)
    for wing, lace in ((right, lace_r), (left, sa.scale(lace_r, -1, 1, origin=(0, 0)))):
        L.put(plate(lace, t, refine=None))
        for q in _a04_picot(wing):
            if abs(q.x) < 1.6:        # leave the body notch clean
                continue
            L.put(M.sphere(0.45, 12).translate([q.x, q.y, t * 0.55]))
    bl = binfo['body_len']
    for y, d, col in ((bl * 0.12, 2.5, 'pink'), (-1.3, 2.0, 'blush'), (-3.2, 1.5, 'pink')):
        L.seat('bezel', d, 0, y, t * 0.7 + 0.85, col)
    L.apply(p, chain(lift(10), Wrap(p.Rtop - 0.35)))
    return p
