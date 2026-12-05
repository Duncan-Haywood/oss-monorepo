"""a09 refine: softer notched sakura petals (the deep notch read as spiky holly), a tiny blush/pink
stone in every blossom centre (domed beads in the no-gems variant), sizes alternating big/small."""
from designs import *

SAKURA = dict(a=0.55, b=0.3, notch=0.5)


@design('sakura-half-band', 'Sakura Half Band',
        blurb='Seven cherry blossoms with soft notched petals across the top, a tiny pink stone in each.')
def build_sakura_half_band(size=6.0):
    def sak(i):
        big = i % 2 == 1 or i == 3
        m, s = blossom(1.8 if i == 3 else 1.5, 'cup', 'pink' if i % 2 else 'blush', 5,
                       3.1 if i == 3 else (2.8 if big else 2.5), 2.7 if i == 3 else (2.5 if big else 2.2),
                       SAKURA, 12)
        return m.rotate([0, 0, i * 23]), [dict(q, pos=(q['pos'][0], q['pos'][1], q['pos'][2])) for q in s]
    return flower_band('sakura-half-band', size, 7, sak, arc_deg=150, sk=dict(w_bot=1.8, w_top=2.4))
