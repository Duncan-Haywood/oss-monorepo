"""a08 refine: Butterfly Eternity -- seven openwork-veined butterflies wing-tip to wing-tip with lifted wings,
heads alternating, 1.5 mm pink / lavender body stones."""
from designs import *
import math


@design('butterfly-eternity', 'Butterfly Eternity',
        blurb='Seven openwork butterflies with lifted wings all round the band, pink and lavender body stones.')
def build_butterfly_eternity(size=6.0):
    p = new_ring('butterfly-eternity', size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)
    R = p.Rtop - 0.35
    circ = 2 * math.pi * R
    L = Layout()
    n = 7
    for i in range(n):
        b, s, _ = butterfly3d(8.2, 'classic', 'veins', 0.95, 1, 1.5, 1.5, antennae=False)
        b = b.refine_to_length(0.5).warp_batch(lift(12))
        for q in s:
            q['color'] = 'pink' if i % 2 == 0 else 'lavender'
            q['kind'] = 'bezel'
        x = i * circ / n
        x = x - circ if x > circ / 2 else x
        L.put(b, s, x=x, rot=0 if i % 2 == 0 else 180)
    L.apply(p, Wrap(R))
    return p
