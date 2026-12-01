from designs import *
import math

# a14: poppy as a clean cupped bowl - four broad pleated petals with softly crinkled rims,
# an upright crown of beaded stamens round a bezel-set red centre.
POP = dict(a=0.5, b=0.42, ruffle=0.07, ruffle_n=5)


@design('poppy', 'Poppy', 'ring', 'Cupped four-petal poppy with pleated petals, a crown of stamens and a deep red bezel stone, beaded band.')
def build_poppy(size=6.0):
    p = new_ring('poppy', size, 'beaded')
    d = 3.5
    layers = [dict(n=4, L=4.8, W=4.3, tilt=9, cup=0.25, cross=0.28, shape=POP)]
    zc = 0.43 * d + 0.9
    m, seats = flower3d(layers, dict(d=d, kind='bezel', color='ruby', z=zc))
    m = union([m, stamens(10, d / 2 + 1.0, zc - 0.05, 0.45).translate([0, 0, 0.3])])
    L = Layout().put(m, seats, rot=45)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
