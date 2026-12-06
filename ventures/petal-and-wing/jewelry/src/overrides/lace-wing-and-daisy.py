"""a08 refine: Lace Wing & Daisy -- a two-layer daisy with a 3.5 mm yellow centre, a scallop-edged
filigree (openwork) butterfly alighting on its petals, and a leaf, on the twisted vine shank."""
from designs import *
import math


def a08_lace_butterfly(span, style='round', hole_r=0.75, pitch=2.45, stone_d=1.8):
    b, bs, info = butterfly3d(span, style, 'solid', 1.0, 1, stone_d, stone_d, antennae=True)
    right, left, _ = butterfly_wings2d(span, style)
    cuts = []
    for w in (right, left):
        holes = hex_holes(w.buffer(-0.95), hole_r, pitch)
        holes = holes.difference(sg.box(-1.6, -50, 1.6, 50))
        geoms = getattr(holes, 'geoms', [holes])
        for h in geoms:
            if h.area > 0.6:
                cuts.append(plate(h, 3.0, -1.0, refine=None))
    if cuts:
        b = b - union(cuts)
    return b, bs


@design('lace-wing-and-daisy', 'Lace Wing & Daisy',
        blurb='Scallop-edged filigree butterfly alighting on a two-layer daisy with a yellow centre, on a twisted vine.')
def build_lace_wing_and_daisy(size=6.0):
    p = new_ring('lace-wing-and-daisy', size, 'vine')
    L = Layout()
    d = 3.5
    layers = [dict(n=12, L=4.5, W=1.5, t=0.95, tilt=10, cup=0.18, cross=0.22, shape=DAISY, groove=False),
              dict(n=12, L=3.4, W=1.35, t=0.95, tilt=26, cup=0.2, cross=0.25, shape=DAISY, groove=False,
                   rot=15, z=0.45)]
    f, fs = flower3d(layers, dict(d=d, kind='prong6', color='yellow', z=0.45 + 0.5 + 0.43 * d + 0.3))
    L.put(f, fs, x=-2.6, y=-0.5)
    b, bs, _ = butterfly3d(11.0, 'scalloped', 'filigree', 1.0, 1, 1.8, 1.8, antennae=True)
    for s in bs:
        s['color'] = 'blush'
    L.put(b, bs, x=4.9, y=1.5, z=0.3, rot=-28)
    L.put(leaf(3.6, 1.9), x=-7.4, y=-2.2, rot=205)
    L.apply(p, chain(lift(5), Wrap(p.Rtop - 0.35)))
    return p
