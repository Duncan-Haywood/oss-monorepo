from designs import *
import math

# a14 rethink: a tapered solid cuff whose top carries a dense, overlapping garland of graduated
# blossoms (largest in the middle) with leaf pairs tucked between - no floating parts, no wire rails.


@design('blossom-garland-cuff', 'Blossom Garland Cuff', 'bracelet',
        'Tapered cuff crowned by a dense garland of graduated blossoms and leaves, pastel stone centres.')
def build_blossom_garland_cuff(size=None):
    p = new_cuff('blossom-garland-cuff', w=5.0, t=1.7, taper=0.35)
    L = Layout()
    # (x, petal length, petal width, stone d, kind, colour, two layers)
    spec = [(0.0, 5.0, 4.4, 4.0, 'prong6', 'pink', True)]
    cols = ['blush', 'lavender', 'peach', 'pink', 'aqua']
    x = 0.0
    for k, (pl, st) in enumerate([(4.2, 2.5), (3.7, 2.0), (3.3, 1.8), (2.9, 1.5), (2.6, 1.5)]):
        x += 2 * pl * 0.92 + (1.4 if k == 0 else 0.9)
        for sgn in (-1, 1):
            spec.append((sgn * x, pl, pl * 0.9, st, 'cup', cols[k], k < 2))
    for i, (xc, pl, pw, st, kind, col, two) in enumerate(spec):
        b, bs = blossom(st, kind, col, 5, pl, pw, ROUND if i % 2 else HEART, 10, layers2=two)
        L.put(b, bs, x=xc, rot=i * 23)
    # leaf pairs in the gaps, alternating sides, pointing outward from the garland
    xs = sorted(s[0] for s in spec)
    for a, b_ in zip(xs[:-1], xs[1:]):
        mid = (a + b_) / 2
        gap = abs(b_ - a)
        ll = min(4.6, 0.75 * gap + 1.0)
        L.put(leaf(ll, ll * 0.5), x=mid, y=1.2, rot=65 if mid > 0 else 115, z=-0.1)
        L.put(leaf(ll, ll * 0.5), x=mid, y=-1.2, rot=-65 if mid > 0 else -115, z=-0.1)
    L.apply(p, cuff_wrap(p))
    return p
