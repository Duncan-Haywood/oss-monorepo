from designs import *
import math

# a14: open saucer magnolia - six pointed-oval outer petals, three cupped inner petals,
# stone raised clear of the petals, a leaf pair on each shoulder.
MAG = dict(a=0.75, b=0.5)


@design('magnolia', 'Magnolia', 'ring', 'Cupped magnolia: six rounded petals, three cupped inner petals, 4 mm white stone, leaves.')
def build_magnolia(size=6.0):
    p = new_ring('magnolia', size, 'taper', w_top=3.2)
    layers = [dict(n=6, L=5.4, W=3.5, tilt=24, cup=0.35, cross=0.55, shape=MAG),
              dict(n=3, L=4.4, W=3.8, tilt=46, rot=30, z=0.5, cup=0.3, cross=0.6, shape=MAG, groove=False)]
    zc = 0.5 + 0.43 * 4.0 + 1.1
    m, seats = flower3d(layers, dict(d=4.0, kind='prong6', color='white', z=zc))
    L = Layout().put(m, seats, rot=90)
    for sgn in (-1, 1):
        L.put(leaf(4.4, 2.3), x=sgn * 5.6, y=-0.9 * sgn, rot=(-20 if sgn > 0 else 160), z=-0.1)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
