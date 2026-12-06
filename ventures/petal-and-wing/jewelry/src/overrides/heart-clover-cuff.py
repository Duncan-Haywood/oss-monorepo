from designs import *
import math


@design('heart-clover-cuff', 'Heart Clover Cuff', 'bracelet',
        'Slim cuff with five lucky clovers: a centre clover of four pink heart stones, four heart-petal metal clovers.')
def build_heart_clover_cuff(size=None):
    p = new_cuff('heart-clover-cuff', w=3.6, t=1.8, taper=0.3)
    L = Layout()
    sub = Layout()
    stone_flower(sub, 'heart', 4, 5, 5, 3.3, ['pink', 'blush'], 0)
    L.put(union(sub.parts), sub.seats, x=0, rot=45)
    for i, x in enumerate([-23, -12.5, 12.5, 23]):
        inner = abs(x) < 15
        b, bs = blossom(2.0 if inner else 1.8, 'cup', 'mint', 4, 4.2 if inner else 3.8, 3.8 if inner else 3.4,
                        HEART, 10)
        L.put(b, bs, x=x, rot=45)
    for x, r in [(-17.8, 90), (-6.8, -90), (6.8, 90), (17.8, -90)]:
        L.put(leaf(3.6, 1.9), x=x, y=0.0, rot=r)
    L.apply(p, cuff_wrap(p))
    return p
