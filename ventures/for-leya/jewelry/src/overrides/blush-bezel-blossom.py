"""a13 refine: blush-bezel-blossom -> two tiers of cupped petals (six + six offset), a 4 mm blush stone in a
bezel ringed with a bead (milgrain) collar, granulated beads trailing down a rope shank."""
from designs import *
import math
import numpy as np


@design('blush-bezel-blossom', 'Blush Bezel Blossom',
        blurb='Two tiers of cupped petals around a bezel-set 4 mm blush stone with a beaded collar, rope shank.')
def build_blush_bezel_blossom(size=6.0):
    p = new_ring('blush-bezel-blossom', size, 'rope')
    d = 4.0
    layers = [dict(n=6, L=4.6, W=3.5, tilt=10, cup=0.22, cross=0.32, shape=ROUND),
              dict(n=6, L=3.5, W=2.7, tilt=30, rot=30, z=0.55, cup=0.25, cross=0.4, shape=ROUND, groove=False)]
    zc = 0.55 + 0.43 * d + 0.35
    m, seats = flower3d(layers, dict(d=d, kind='bezel', color='blush', z=zc))
    # beaded collar just under the bezel lip
    r_col = d / 2 + 0.03 + 0.6 + 0.2
    n = int(2 * math.pi * r_col / 0.82)
    beads = [M.sphere(0.42, 12).translate([r_col * math.cos(2 * math.pi * i / n), r_col * math.sin(2 * math.pi * i / n),
                                           zc - 0.15]) for i in range(n)]
    # straight-walled bezel collar (library bezel tapers to ~0.45 mm at the girdle)
    top = zc + 0.1 * d + 0.35
    collar = M.cylinder(top - (zc - 1.3), d / 2 + 0.03 + 0.62, d / 2 + 0.03 + 0.62, 48).translate([0, 0, zc - 1.3])
    L = Layout().put(union([m, collar] + beads), seats)
    for sgn in (-1, 1):
        for i in range(4):
            L.put(M.sphere(0.62 - i * 0.05, 14), x=sgn * (d / 2 + 3.2 + i * 1.2), z=0.25)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
