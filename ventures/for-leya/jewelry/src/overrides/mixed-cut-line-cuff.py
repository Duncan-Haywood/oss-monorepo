"""a20: Mixed-cut Line Cuff, refined. Same symmetric line of pastel pear, oval, octagon and round stones, now on
a gallery that follows each stone's outline (scalloped, not a flat bar) with a milgrain bead between stones,
and a no-gems variant of domed metal stones in their prongs instead of deep blocks."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _a20_lib import *

PT = 0.9


@design('mixed-cut-line-cuff', 'Mixed-cut Line Cuff', 'bracelet',
        'A line of pear, oval, octagon and round stones in pastels across the top, on a scalloped gallery.')
def build_mixed_cut_line_cuff(size=None):
    p = nice(new_cuff('mixed-cut-line-cuff', w=3.6, t=1.8))
    L = Layout()
    seq = [('round', 3, 3), ('pear', 6, 4), ('oval', 6, 4), ('octagon', 6, 4), ('round', 4, 4), ('octagon', 8, 6),
           ('round', 4, 4), ('octagon', 6, 4), ('oval', 6, 4), ('pear', 6, 4), ('round', 3, 3)]
    gap = 1.3
    total = sum(s[1] for s in seq) + gap * (len(seq) - 1)
    x = -total / 2
    discs = []
    for i, (s, l_, w_) in enumerate(seq):
        cx = x + l_ / 2
        col = PASTELS[i % len(PASTELS)]
        if s == 'round':
            L.seat('prong4', l_, cx, 0, PT + fz(l_) - 0.2, col)
            discs.append(sg.Point(cx, 0).buffer(l_ * 0.42))
        else:
            # jlib pear point is at +X: point the pears outward, away from the centre stone
            rot = 0 if s != 'pear' else (180 if cx < 0 else 0)
            L.seats.append(dict(kind='prong', shape=s, d=(l_, w_), pos=(cx, 0, PT + fz(w_) - 0.2), rot=rot, color=col))
            discs.append(sa.translate(sa.rotate(sa.scale(fancy_outline(s, l_, w_), 0.82, 0.82, origin=(0, 0)), rot,
                                                origin=(0, 0)), cx, 0))
        if i < len(seq) - 1:  # a bead in each gap
            bx = x + l_ + gap / 2
            L.put(M.sphere(0.6, 16).translate([bx, 0, PT + 0.25]))
        x += l_ + gap
    base = so.unary_union(discs + [sg.box(-total / 2 + 1, -1.2, total / 2 - 1, 1.2)])
    L.put(plate(base.buffer(0.3).buffer(-0.3), PT, refine=None))
    L.apply(p, cuff_wrap(p))
    return p
