from designs import *
import math

# a01: ruffled peony refined: softer frilled edges (no faceted, blocky ruffles or star grooves),
# more petals per tier, three tiers stepping up to a blush 4 mm stone in six prongs, split shank.

SOFT_FRILL = dict(a=0.55, b=0.3, ruffle=0.07, ruffle_n=7)


@design('ruffled-peony', 'Ruffled Peony', 'ring',
        'Three tiers of soft frilled petals rising to a blush 4 mm stone in six prongs, on a split shank.')
def build_ruffled_peony(size=6.0):
    p = new_ring('ruffled-peony', size, 'split', gap_top=4.4)
    d = 4.0
    layers = [dict(n=7, L=5.2, W=3.8, tilt=9, cup=0.22, cross=0.28, shape=SOFT_FRILL, groove=False, t=1.0),
              dict(n=7, L=4.1, W=3.3, tilt=30, rot=360 / 14, z=0.75, r0=0.6, cup=0.25, cross=0.32, shape=SOFT_FRILL,
                   groove=False, t=1.0),
              dict(n=7, L=2.6, W=2.5, tilt=55, rot=0, z=1.45, r0=2.2, cup=0.2, cross=0.3, shape=SOFT_FRILL,
                   groove=False, t=1.0)]
    zc = 1.45 + 0.43 * d + 0.55
    m, seats = flower3d(layers, dict(d=d, kind='prong6', color='blush', z=zc))
    L = Layout().put(m, seats, rot=90 / 7)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
