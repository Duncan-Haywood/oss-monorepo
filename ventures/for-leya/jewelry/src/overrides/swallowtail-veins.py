"""a04 refine: swallowtail-veins -> open veined swallowtail (span 17) with fanned veins,
a domed bead finishing each tail, bezel-set body stones (2.5 mm lavender thorax, 2 + 1.5 mm aqua abdomen),
wings lifted on a slim band."""
from designs import *
import math
import numpy as np


@design('swallowtail-veins', 'Swallowtail', 'ring',
        'Open veined swallowtail, beaded tail tips and three bezel-set stones '
        '(lavender and aqua) down the body.')
def build_swallowtail_veins(size=6.0):
    p = new_ring('swallowtail-veins', size, 'slim', w_top=2.4)
    span, t = 17.0, 1.0
    L = Layout()
    right, left, info = butterfly_wings2d(span, 'swallowtail', 1.0)
    body, _, binfo = butterfly3d(span, 'swallowtail', 'solid', t, 0, antennae=True)
    cutw = plate(right.union(left).difference(sg.box(-1.05, -20, 1.05, 20)), t + 0.4, -0.2, refine=None)
    L.put(body - cutw)
    Lu = info['Lu']
    au, al = math.radians(info['up_angle']), math.radians(info['lo_angle'])
    for wing, side in ((right, 1), (left, -1)):
        def ray(a, r0, r1):
            return [(side * r0 * math.cos(a), r0 * math.sin(a)), (side * r1 * math.cos(a), r1 * math.sin(a))]
        veins = [ray(au + d, 0.5, Lu * 1.3) for d in (-0.32, 0.0, 0.32)] + \
                [ray(al + d, 0.5, Lu) for d in (-0.25, 0.25)]
        shp = openwork(wing, 0.9, veins, 0.85)
        # close any opening narrower than ~0.8 mm (vein roots crowd together near the body)
        holes = wing.difference(shp).buffer(-0.35, join_style=1).buffer(0.35, join_style=1)
        shp = wing.difference(holes)
        L.put(plate(shp, t, refine=None))
        # bead on the tail tip: the lowest point of the wing outline
        xs, ys = np.asarray(wing.exterior.coords).T
        i = int(np.argmin(ys))
        L.put(M.sphere(0.85, 18).scale([1, 1, 0.8]).translate([xs[i] * 0.97, ys[i] + 0.45, t * 0.6]))
    bl = binfo['body_len']
    for y, d, col in ((bl * 0.12, 2.5, 'lavender'), (-1.4, 2.0, 'aqua'), (-3.3, 1.5, 'aqua')):
        L.seat('bezel', d, 0, y, t * 0.7 + 0.85, col)
    L.apply(p, chain(lift(10), Wrap(p.Rtop - 0.35)))
    return p
