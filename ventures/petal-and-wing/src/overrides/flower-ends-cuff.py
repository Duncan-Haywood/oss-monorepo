from designs import *
import math


@design('flower-ends-cuff', 'Flower Ends Cuff', 'bracelet',
        'Slim open cuff whose ends bloom into pastel pear-petal stone flowers, each trailed by leaves and a small '
        'jewelled bud.')
def build_flower_ends_cuff(size=None):
    p = new_cuff('flower-ends-cuff', w=3.4, t=1.8, gap=27, taper=0.15)
    L = Layout()
    for sgn in (-1, 1):
        cols = ['pink', 'lavender', 'blush', 'peach', 'pink'] if sgn > 0 else ['lavender', 'pink', 'aqua', 'blush', 'lavender']
        sub = Layout()
        stone_flower(sub, 'pear', 5, 6, 4, 3.75, cols, 3.0, 'white')
        xf = sgn * (p.half - 7.0)
        L.put(union(sub.parts), sub.seats, x=xf, rot=90 + sgn * 18)
        # leaves tucked under the flower, pointing back along the band
        L.put(leaf(5.0, 2.6), x=xf - sgn * 8.0, y=1.5, rot=(160 if sgn > 0 else 20))
        L.put(leaf(4.4, 2.3), x=xf - sgn * 9.5, y=-1.4, rot=(200 if sgn > 0 else -20))
        b, bs = blossom(2.0, 'cup', 'white', 5, 3.0, 2.6, ROUND, 12)
        L.put(b, bs, x=xf - sgn * 14.5, rot=sgn * 30)
        L.put(leaf(3.6, 1.9), x=xf - sgn * 18.0, y=0.9, rot=(165 if sgn > 0 else 15))
    L.apply(p, cuff_wrap(p))
    return p
