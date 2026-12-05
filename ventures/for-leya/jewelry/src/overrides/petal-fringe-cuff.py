from designs import *
import math, numpy as np


@design('petal-fringe-cuff', 'Heart Petal Fringe Cuff', 'bracelet',
        'Cuff edged both sides with a scalloped fringe of pierced heart petals, a line of pastel stones down the middle.')
def build_petal_fringe_cuff(size=None):
    p = new_cuff('petal-fringe-cuff', w=3.6, t=1.5)
    half = p.half - 2.0
    pitch = 4.3
    n = int(2 * half / pitch)
    xs = (np.arange(n + 1) - n / 2) * pitch
    shapes, holes = [], []
    for x in xs:
        u = abs(x) / half
        s = 5.4 * (1 - 0.28 * u ** 2)
        for sgn in (-1, 1):
            hrt = sa.rotate(heart(s), 0 if sgn > 0 else 180, origin=(0, 0))
            cy = sgn * (1.3 + 0.38 * s)
            shapes.append(sa.translate(hrt, x, cy))
            hole = sa.rotate(heart(s * 0.42), 0 if sgn > 0 else 180, origin=(0, 0))
            holes.append(sa.translate(hole, x, cy + sgn * 0.12 * s))
    spine = sg.box(xs[0], -1.9, xs[-1], 1.9)
    outline = so.unary_union(shapes + [spine]).buffer(0.2).buffer(-0.2)
    lace = outline.difference(so.unary_union(holes)).buffer(0.05).buffer(-0.05)
    L = Layout().put(plate(lace, 1.0, refine=None))
    cols = ['blush', 'lavender', 'pink', 'aqua', 'peach']
    k = 0
    for i, x in enumerate(xs):
        if i % 2 == 0:
            d = 2.0 if abs(x) < half * 0.6 else 1.5
            L.seat('cup', d, x, 0, 1.0 + 0.43 * d + 0.2, cols[k % len(cols)])
            k += 1
        else:
            L.put(M.sphere(0.75, 16).scale([1, 1, 0.75]).translate([x, 0, 1.0]))
    L.apply(p, cuff_wrap(p))
    return p
