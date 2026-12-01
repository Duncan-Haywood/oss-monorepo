from designs import *
import math

# a02: fuller daisy - two offset rows of slim grooved petals, raised yellow bezel centre with a
# granulated collar, and a slim leaf on each shoulder.


@design('daisy-solitaire', 'Daisy Solitaire', 'ring',
        'Double-row daisy of slim petals around a yellow bezel centre, a slim leaf on each shoulder.')
def build_daisy_solitaire(size=6.0):
    p = new_ring('daisy-solitaire', size, 'slim', w_top=2.4)
    d = 3.5
    pet = dict(a=0.4, b=0.2)
    layers = [dict(n=14, L=5.4, W=1.9, tilt=8, cup=0.18, cross=0.18, shape=pet, groove=False),
              dict(n=14, L=4.2, W=1.65, tilt=22, rot=360 / 28, z=0.55, cup=0.2, cross=0.2, shape=pet, groove=False)]
    zc = 0.55 + 0.43 * d + 0.35
    m, seats = flower3d(layers, dict(d=d, kind='bezel', color='yellow', z=zc))
    # beaded collar round the bezel
    n = 14
    rr = d / 2 + 0.95
    beads = [M.sphere(0.42, 12).translate([rr * math.cos(2 * math.pi * i / n), rr * math.sin(2 * math.pi * i / n), zc - 0.3])
             for i in range(n)]
    m = union([m] + beads)
    L = Layout().put(m, seats)
    for sgn in (-1, 1):
        L.put(leaf(4.0, 2.0), x=sgn * 4.9, y=0.5 * sgn, z=-0.1, rot=(-8 if sgn > 0 else 172))
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
