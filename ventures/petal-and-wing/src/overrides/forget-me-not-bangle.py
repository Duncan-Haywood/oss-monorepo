from designs import *
import math


@design('forget-me-not-bangle', 'Forget-me-not Bangle', 'bracelet',
        'Closed bangle wreathed all round in forget-me-nots of two sizes with leaf sprigs, aqua and lavender stones.')
def build_forget_me_not_bangle(size=None):
    Ri = 32.0
    p = Piece('forget-me-not-bangle', 'bracelet', None)
    p.add(shank_tapered(Ri, 3.0, 3.0, 1.6, 1.6, n=720))
    R = Ri + 1.6 - 0.35
    circ = 2 * math.pi * R
    L = Layout()
    n = 15
    unit = circ / n
    for i in range(n):
        x0 = (i * unit + circ / 2) % circ - circ / 2
        b, bs = blossom(2.0, 'cup', 'aqua', 5, 3.4, 3.2, ROUND, 10, layers2=False)
        L.put(b, bs, x=x0, rot=i * 13)
        ys = 0.9 if i % 2 else -0.9
        s, ss = blossom(1.5, 'cup', 'lavender', 5, 2.6, 2.5, ROUND, 12)
        L.put(s, ss, x=x0 + unit * 0.52, y=ys, rot=i * 29)
        # leaf sprig between, leaves pointing along the band and out to the side
        L.put(leaf(3.6, 1.9, tilt=3), x=x0 + unit * 0.27, y=-ys * 0.6, rot=(-35 if ys > 0 else 35))
        L.put(leaf(3.4, 1.8, tilt=3), x=x0 + unit * 0.77, y=ys * 0.6, rot=(180 + 35 if ys > 0 else 180 - 35))
    L.apply(p, Wrap(R))
    return p
