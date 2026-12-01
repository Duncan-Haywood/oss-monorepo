"""a19 refine: dewdrop-scatter-band as a low, wavy two-row scatter that stays on top of the band."""
from designs import *
import math
import numpy as np


def dewdrops(L):
    plate_t = 0.9
    # two offset rows, graduated from the centre: a zig-zag of dewdrops
    stones = [(0.0, 0.9, 2.5, 'blush'), (-4.2, 0.9, 2.0, 'white'), (4.2, 0.9, 2.0, 'white'),
              (-8.0, 0.9, 1.5, 'blush'), (8.0, 0.9, 1.5, 'blush'),
              (-2.1, -1.0, 1.8, 'white'), (2.1, -1.0, 1.8, 'white'), (-6.1, -1.0, 1.5, 'blush'), (6.1, -1.0, 1.5, 'blush')]
    discs = []
    for x, y, d, col in stones:
        # prongs turned 45 deg so they point along/across the band, away from the diagonal neighbours
        L.seats.append(dict(kind='prong4', d=d, pos=(x, y, plate_t + fz(d)), rot=45, color=col, bead='dome_gran'))
        discs.append(sg.Point(x, y).buffer(d / 2 + 0.15))
    wave = sg.LineString([(x, -0.05 + 0.95 * math.cos(x * math.pi / 2.05)) for x in np.linspace(-8.0, 8.0, 80)]).buffer(1.0)
    base = so.unary_union(discs + [wave]).buffer(0.5).buffer(-0.6)
    L.put(plate(base, plate_t + 0.4, z0=-0.4, refine=None))
    return L


mk_fancy('dewdrop-scatter-band', 'Dewdrop Scatter Band', 'slim', dewdrops, dict(w_top=2.4, t_top=1.6),
         'Zig-zag scatter of nine white and blush rounds (1.5-2.5 mm) in two offset rows, '
         'graduated from the centre on a low wavy gallery over a slim band.')

