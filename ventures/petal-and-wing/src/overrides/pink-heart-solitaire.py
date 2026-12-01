"""a19 refine: pink-heart-solitaire with a lower-set 6 mm heart and a tapering shoulder rib of graduated blush
prong-set rounds (the old version had hollow-looking cups standing proud of the band). Smooth no-gem cabochons."""
from designs import *
import math
import numpy as np
from jlib import _halves, _poly_pts


# ---------------------------------------------------------------- smooth no-gem cabochons (local to this file)
def _smooth_fancy_bead(seat):
    name = seat.shape_name
    Ls, Ws = seat.d
    poly = fancy_outline(name, Ls, Ws, 64)
    m = min(Ls, Ws)
    parts = []
    for pc in _halves(name, poly):
        layers = [_poly_pts(sa.scale(pc, 0.5, 0.5, origin=(0, 0)), -(0.43 * m + 1.6)), _poly_pts(pc, -0.05 * m)]
        for th in np.linspace(0.15, 1.45, 8):
            s = math.cos(th)
            layers.append(_poly_pts(sa.scale(pc, s, s, origin=(0, 0)), 0.3 * m * math.sin(th)))
        parts.append(M.hull_points(np.concatenate(layers)))
    ring = poly.buffer(0.2).exterior
    n = max(8, int(ring.length / 0.8))
    for i in range(n):
        q = ring.interpolate(i / n, normalized=True)
        parts.append(M.sphere(0.38, 10).translate([q.x, q.y, 0.0]))
    return union(parts).transform(seat.frame)


class SmoothBeadPiece(Piece):
    def build(self, gems=True):
        if gems:
            return Piece.build(self, gems)
        metal = union(self.metal + [(_smooth_fancy_bead(s) if s.shape_name else bead_parts(s)) for s in self.seats])
        if self.cutters:
            metal = metal - union(self.cutters)
        if self.finger_cut is not None:
            metal = metal - self.finger_cut
        metal, self.bridges = bridge_components(metal)
        return metal, []


# ---------------------------------------------------------------- layout
def heart_sol(L, size=6.0, plate_t=0.9):
    # pedestal under the heart, then a rib along each shoulder that thins toward the back of the ring
    L.put(M.cylinder(plate_t + 0.2, 2.5, 2.3, 40).translate([0, 0, -0.2]))
    L.seats.append(dict(kind='prong', shape='heart', d=(size, size), pos=(0, 0, plate_t + fz(size) - 0.5), rot=-90,
                        color='pink'))
    for sgn in (-1, 1):
        rib = sg.Polygon([(sgn * 1.5, -1.45), (sgn * 11.0, -0.8), (sgn * 11.6, 0.0), (sgn * 11.0, 0.8), (sgn * 1.5, 1.45)]).buffer(0)
        L.put(plate(rib.buffer(0.3).buffer(-0.3), 0.95, z0=0.0, refine=None))
        for x, d, col in ((5.0, 2.0, 'blush'), (7.8, 1.8, 'pink'), (10.4, 1.5, 'blush')):
            L.seat('prong4', d, sgn * x, 0, 0.95 + fz(d) - 0.25, col, bead='dome_gran')
    return L


@design('pink-heart-solitaire', 'Pink Heart Solitaire', 'ring',
        '6 mm pink heart in three prongs, set low, with graduated blush and pink rounds (2-1.5 mm) in four-prong heads '
        'on a tapering rib down each shoulder.')
def build_pink_heart_solitaire(size=6.0):
    p = new_ring('pink-heart-solitaire', size, 'taper', w_top=3.0, t_top=1.8)
    p.__class__ = SmoothBeadPiece
    L = Layout()
    heart_sol(L)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
