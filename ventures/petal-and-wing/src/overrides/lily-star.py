from designs import *
import math

# a02: lily as three sepals + three petals (two offset tiers of pointed, grooved, gently twisted
# petals), six stamens curling up round a 4 mm six-prong stone, granulation on the shoulders.


@design('lily-star', 'Lily Star', 'ring',
        'Six-pointed lily in two tiers with curling stamens round a 4 mm blush six-prong stone; granulated shoulders.')
def build_lily_star(size=6.0):
    p = new_ring('lily-star', size, 'taper', w_top=2.8)
    d = 4.0
    lil = dict(a=0.5, b=0.85)
    layers = [dict(n=3, L=5.8, W=3.8, tilt=12, cup=0.35, cross=0.55, shape=lil, twist=0.22),
              dict(n=3, L=5.0, W=3.4, tilt=26, rot=60, z=0.55, cup=0.35, cross=0.6, shape=lil, twist=-0.22)]
    zc = 0.55 + 0.43 * d + 0.45
    m, seats = flower3d(layers, dict(d=d, kind='prong6', color='blush', z=zc))
    # six stamens between the prongs, beads at the tips
    st = []
    for i in range(6):
        a = 2 * math.pi * i / 6
        r1, r2 = 1.0, d / 2 + 1.25
        st.append(capsule_chain([[r1 * math.cos(a), r1 * math.sin(a), 0.6],
                                 [0.75 * r2 * math.cos(a), 0.75 * r2 * math.sin(a), zc - 0.9],
                                 [r2 * math.cos(a), r2 * math.sin(a), zc - 0.35]], 0.36, 10))
        st.append(M.sphere(0.45, 14).scale([1.25, 1.25, 0.9]).translate([r2 * math.cos(a), r2 * math.sin(a), zc - 0.25]))
    m = union([m] + st)
    L = Layout().put(m, seats, rot=90)
    for sgn in (-1, 1):
        for i in range(4):
            L.put(M.sphere(0.6 - i * 0.05, 14), x=sgn * (5.6 + i * 1.2), z=0.15)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
