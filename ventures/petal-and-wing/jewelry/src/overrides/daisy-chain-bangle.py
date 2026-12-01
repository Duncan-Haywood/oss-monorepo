from designs import *
import math
import numpy as np


@design('daisy-chain-bangle', 'Daisy Chain Bangle', 'bracelet',
        'Closed round bangle (64 mm inside) covered all round in daisies with yellow stone centres.')
def build_daisy_chain_bangle(size=None):
    Ri = 32.0
    p = Piece('daisy-chain-bangle', 'bracelet', None)
    p.add(shank_tapered(Ri, 3.0, 3.0, 1.6, 1.6, n=720))
    R = Ri + 1.6 - 0.35
    L = Layout()
    n = 30
    circ = 2 * math.pi * R
    for i in range(n):
        x = i * circ / n
        x = (x + circ / 2) % circ - circ / 2
        # rounder, broader petals than the original (narrow pointed petals cast thin at the tips)
        b, bs = blossom(1.8, 'cup', 'yellow', 8, 3.5, 1.75, ROUND, 6)
        bs = [dict(s_, pos=(s_['pos'][0], s_['pos'][1], s_['pos'][2] + 0.35)) for s_ in bs]
        b = union([b, M.cylinder(0.9, 1.25, 1.15, 32).translate([0, 0, 0.3])])  # collar under the raised cup
        L.put(b, bs, x=x, rot=i * 11)
    L.apply(p, Wrap(R))
    return p
