from designs import *
import math, numpy as np


def _a16_bfly(L, colors, x, rot, plate_t=0.9):
    """stone-wing butterfly (calibrated pears 7x5 / 5x3), round-stone body; copy of stone_butterfly with fixed sizes."""
    seats, discs, metal = [], [], []
    for side in (1, -1):
        for (sh, l_, w_, ang, dist, col) in (('pear', 7, 5, 30, 7 * 0.55 + 1.0, colors[0]),
                                            ('pear', 5, 3, -40, 5 * 0.55 + 0.8, colors[1])):
            a = math.radians(ang)
            px, py = side * dist * math.cos(a), dist * math.sin(a)
            rs = math.degrees(math.atan2(py, px)) + 180
            seats.append(dict(kind='prong', shape=sh, d=(l_, w_), pos=(px, py, plate_t + fz(w_)), rot=rs, color=col))
            discs.append(sa.translate(sa.rotate(sa.scale(fancy_outline(sh, l_, w_), 0.5, 0.5, origin=(0, 0)), rs,
                                                origin=(0, 0)), px, py).buffer(0.6))
    discs.append(sg.box(-1.1, -4.2, 1.1, 3.0))
    metal.append(plate(so.unary_union(discs).buffer(0.4).buffer(-0.4), plate_t, refine=None))
    for i, (yy, d) in enumerate(((1.7, 2.0), (-0.6, 1.8), (-2.7, 1.5))):
        seats.append(dict(kind='prong4', d=d, pos=(0, yy, plate_t + fz(2.0) - 0.2), color='white'))
    head_y = 3.4
    metal.append(M.sphere(0.95, 18).translate([0, head_y, plate_t + 0.3]))
    for sgn in (-1, 1):
        pts = [[sgn * (0.3 + 3.0 * u * math.cos(math.radians(70 - 30 * u))),
                head_y + 3.0 * u * math.sin(math.radians(70 - 30 * u)), plate_t + 0.4] for u in np.linspace(0, 1, 10)]
        metal.append(capsule_chain(pts, 0.45, 10))
        metal.append(M.sphere(0.7, 14).translate(pts[-1]))
    L.put(union(metal), seats, x=x, rot=rot)


@design('butterfly-ends-cuff', 'Butterfly Ends Cuff', 'bracelet',
        'Open cuff whose two ends are jewel-wing butterflies (pear-cut wings), each trailing a line of tiny stones.')
def build_butterfly_ends_cuff(size=None):
    p = new_cuff('butterfly-ends-cuff', w=3.4, t=1.8, gap=28, taper=-0.45)
    L = Layout()
    for sgn, cols, trail in ((-1, ('pink', 'lavender'), ('pink', 'lavender')), (1, ('aqua', 'mint'), ('aqua', 'mint'))):
        xc = sgn * (p.half - 7.2)
        _a16_bfly(L, cols, xc, sgn * 90)
        # trail of graduated stones heading toward the middle
        xx = abs(xc) - 9.6
        for j, d in enumerate((2.5, 2.0, 1.8, 1.5, 1.5)):
            xx -= d / 2
            L.seat('cup', d, sgn * xx, 0, 0.43 * d + 0.55, trail[j % 2])
            xx -= d / 2 + 1.1
    L.apply(p, cuff_wrap(p))
    return p
