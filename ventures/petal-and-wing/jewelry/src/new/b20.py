"""b20: open flower rings (US 6 bypass bands, not adjustable).

b20-petal-and-bud-bypass       : open bypass wire; one end a five-pear stone flower (pink/blush) with a white centre,
                                 the other a furled metal rosebud in a small spray of leaves with a dewdrop stone.
b20-flower-meets-butterfly     : open bypass wire; a ruffled double-layer metal blossom with a pink centre at one
                                 end, a stone-wing butterfly (lavender pears, aqua marquises) flying in to meet it.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so
import importlib.util as _iu, os as _os

_s = _iu.spec_from_file_location("_b20_a10lib", _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))),
                                                              "overrides", "_a10_lib.py"))
_A = _iu.module_from_spec(_s); _s.loader.exec_module(_A)


def _b20_sub(build):
    """run a Layout builder at the origin, return (metal, seats) to place elsewhere."""
    L2 = Layout()
    build(L2)
    return union(L2.parts), L2.seats


def _b20_rosebud(s=1.0):
    """closed metal rosebud: a calyx of five cupped petals hugging a furled bud."""
    m, _ = flower3d([dict(n=5, L=2.7 * s, W=2.7 * s, t=0.95, tilt=30, cup=0.32, cross=0.6, shape=ROUND, groove=False),
                     dict(n=4, L=2.2 * s, W=2.4 * s, t=0.95, tilt=62, rot=36, z=0.55, cup=0.3, cross=0.7, shape=ROUND,
                          groove=False)])
    bud = M.sphere(1.15 * s, 24).scale([1, 1, 1.2]).translate([0, 0, 1.75 * s])
    pts = [[1.0 * s * (1 - 0.65 * u) * math.cos(5.5 * u), 1.0 * s * (1 - 0.65 * u) * math.sin(5.5 * u),
            1.75 * s + 1.0 * s * (0.3 + 0.7 * u)] for u in np.linspace(0, 1, 30)]
    bud = bud - capsule_chain(pts, 0.17, 8)
    return union([m, bud])


@design('b20-petal-and-bud-bypass', 'Petal & Bud Bypass', 'ring',
        'Open bypass band: one end blooms into a flower of five pink and blush pear stones around a granulated silver centre, '
        'the other ends in a furled silver rosebud nestled in a little spray of leaves with a dewdrop stone.')
def build_b20_petal_and_bud_bypass(size=6.0):
    p, R, ends = _A.bypass_wire('b20-petal-and-bud-bypass', size, wire_r=0.85, overlap_deg=30, y_sep=4.8)
    L = Layout()
    (xa, ya), (xb, yb) = ends
    # stone flower end, pulled in toward the top of the finger
    mf, sf = _b20_sub(lambda l2: stone_flower(l2, 'pear', 5, 5, 3, 3.3, ('pink', 'blush'), center_d=0))
    # silver pollen centre: a raised dome ringed with granules, covering the pear tips' prongs
    zc = 0.9 + fz(3) + 0.25
    cen = [M.cylinder(zc - 0.3, 1.1, 1.0, 32).translate([0, 0, 0.6]),
           M.sphere(1.05, 24).scale([1, 1, 0.75]).translate([0, 0, zc + 0.15])]
    for i in range(10):
        a = 2 * math.pi * i / 10
        cen.append(M.sphere(0.4, 12).translate([1.35 * math.cos(a), 1.35 * math.sin(a), zc - 0.05]))
    mf = union([mf] + cen)
    L.put(mf, sf, x=-3.4, y=ya + 0.5, rot=18)
    # rosebud end: bud capping the wire end, leaf spray fanning along the finger
    bx, by = 3.7, yb - 0.1
    # two leaves in a V under the bud plus a third trailing round the finger
    for rot, ln, wd in ((-38, 4.8, 2.5), (-142, 4.4, 2.4), (12, 4.0, 2.2)):
        c_, s_ = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        L.put(leaf(ln, wd, 0.0, 6), x=bx + 0.6 * c_, y=by + 0.6 * s_, rot=rot)
    L.put(_b20_rosebud(1.3), x=bx, y=by)
    # dewdrop nestled in the fork of the V
    dx, dy = bx, by - 3.0
    L.put(sg_disc := plate(sg.Point(0, 0).buffer(1.15), 1.0, refine=None), x=dx, y=dy, z=-0.05)
    L.put(capsule_chain([[dx, by - 1.0, 0.5], [dx, dy, 0.5]], 0.45, 10))
    L.seat('bezel', 1.5, dx, dy, 0.95 + 0.43 * 1.5 + 0.35, 'mint')
    L.apply(p, Wrap(R))
    return p


@design('b20-flower-meets-butterfly', 'Flower Meets Butterfly', 'ring',
        'Open bypass band where a ruffled double silver blossom with a pink heart-of-the-flower stone meets a '
        'butterfly with lavender and aqua pear-stone wings, flying in from the other end.')
def build_b20_flower_meets_butterfly(size=6.0):
    p, R, ends = _A.bypass_wire('b20-flower-meets-butterfly', size, wire_r=0.85, overlap_deg=28, y_sep=5.4)
    L = Layout()
    (xa, ya), (xb, yb) = ends
    # big ruffled double blossom with a ring of stamen beads round its pink stone
    mf, sf = blossom(3.5, 'prong4', 'pink', 5, 4.4, 3.9, RUFFLE, 10, layers2=True)
    mf = union([mf] + [M.sphere(0.42, 12).translate([2.75 * math.cos(a_), 2.75 * math.sin(a_), 1.55])
                       for a_ in np.linspace(0, 2 * math.pi, 10, endpoint=False) + math.pi / 10])
    fx, fy = -3.9, ya + 0.6
    L.put(leaf(4.6, 2.4, 0.0, 6), x=fx - 2.4, y=fy - 2.4, rot=-135)
    L.put(mf, sf, x=fx, y=fy, rot=10)
    mb, sb = _A.mini_stone_butterfly(upper=('pear', 6, 4), lower=('pear', 5, 3), colors=('lavender', 'aqua'),
                                     body=(), gap=1.15)
    # butterfly alighting next to the flower, head turned toward it
    L.put(mb, sb, x=3.7, y=yb - 1.0, rot=12)
    L.apply(p, Wrap(R))
    return p
