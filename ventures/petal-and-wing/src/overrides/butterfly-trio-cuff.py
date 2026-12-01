from designs import *
import math

# a14: three jewelled butterflies (stained-glass wings with a stone in each upper wing,
# stones down the body), the middle one larger, outer ones fluttering outward; slimmer band.


@design('butterfly-trio-cuff', 'Butterfly Trio Cuff', 'bracelet',
        'Slim tapered cuff with three stained-glass butterflies, stones in the wings and down the bodies.')
def build_butterfly_trio_cuff(size=None):
    p = new_cuff('butterfly-trio-cuff', w=5.0, t=1.8, taper=0.4)
    L = Layout()
    for x, sp, r, wing_col, body_n, sd in [(-16.5, 14, 22, 'lavender', 2, 2.0), (0, 18, 0, 'pink', 3, 2.5),
                                            (16.5, 14, -22, 'aqua', 2, 2.0)]:
        b, bs, _ = butterfly3d(sp, 'scalloped', 'stained', 0.95, body_n, 1.8, sd)
        for s in bs:
            s['color'] = wing_col if s['d'] == sd and abs(s['pos'][0]) > 0.5 else 'white'
        L.put(b, bs, x=x, rot=r)
    L.apply(p, chain(lift(6), cuff_wrap(p)))
    return p
