from designs import *
import math

# a14: softer two-tier starburst (long and short points alternating) with a visible inner bloom.
STAR = dict(a=0.6, b=0.8)


@design('snowdrop-star', 'Starburst Bloom', 'ring', 'Two-tier starburst of long and short petals, inner bloom, 4.5 mm white stone, split shank.')
def build_snowdrop_star(size=6.0):
    p = new_ring('snowdrop-star', size, 'split')
    d = 4.5
    layers = [dict(n=6, L=5.4, W=2.3, tilt=10, cup=0.2, cross=0.35, shape=STAR, groove=False),
              dict(n=6, L=4.0, W=2.2, tilt=18, rot=30, z=0.35, cup=0.2, cross=0.35, shape=STAR, groove=False),
              dict(n=6, L=2.9, W=2.4, tilt=34, rot=0, z=0.75, cup=0.25, cross=0.45, shape=ROUND, groove=False)]
    zc = 0.75 + 0.43 * d - 0.05
    m, seats = flower3d(layers, dict(d=d, kind='prong6', color='white', z=zc))
    L = Layout().put(m, seats, rot=90)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
