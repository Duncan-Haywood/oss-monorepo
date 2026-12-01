"""a19 refine: mixed-cut-cocktail as a compact burst: octagon centre ringed by pear petals and round accents,
on a solid flower-shaped gallery (replaces the spoked layout). No-gem version uses smooth granulated cabochons."""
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
def _outline(sh, l_, w_, x=0.0, y=0.0, rot=0.0):
    if sh == 'round':
        return sg.Point(x, y).buffer(l_ / 2, 32)
    return sa.translate(sa.rotate(fancy_outline(sh, l_, w_), rot, origin=(0, 0)), x, y)


def burst(L, center, halo, plate_t=0.9, c_gap=1.0, n_gap=0.9, sink=0.4):
    """center = (shape, L, W, rot, color); halo = [(shape, L, W, angle_deg, color)].
    Each halo stone is pushed out along its angle until it clears the centre by c_gap (girdle to girdle)."""
    csh, cl, cw, crot, ccol = center
    cpoly = _outline(csh, cl, cw, rot=crot)
    seats = [dict(kind='prong', shape=csh, d=(cl, cw), pos=(0, 0, plate_t + fz(min(cl, cw)) - sink), rot=crot, color=ccol,
                  bead='dome_gran')]
    polys, discs = [], [cpoly.buffer(-0.6)]
    for sh, l_, w_, ang, col in halo:
        a = math.radians(ang)
        rot = ang + (180 if sh in ('pear', 'heart') else 0)  # pears/hearts point outward
        r = 1.0
        while _outline(sh, l_, w_, r * math.cos(a), r * math.sin(a), rot).distance(cpoly) < c_gap:
            r += 0.05
        x, y = r * math.cos(a), r * math.sin(a)
        poly = _outline(sh, l_, w_, x, y, rot)
        polys.append(poly)
        m = min(l_, w_)
        if sh == 'round':
            seats.append(dict(kind='prong4', d=l_, pos=(x, y, plate_t + fz(l_)), rot=ang + 45, color=col, bead='dome_gran'))
        else:
            seats.append(dict(kind='prong', shape=sh, d=(l_, w_), pos=(x, y, plate_t + fz(m)), rot=rot, color=col))
        discs.append(sa.scale(poly, 0.75, 0.75, origin=(x, y)))
    gaps = [polys[i].distance(polys[(i + 1) % len(polys)]) for i in range(len(polys))]
    base = so.unary_union(discs + [cpoly.buffer(0.3)]).buffer(1.0).buffer(-1.0)
    L.put(plate(base, plate_t + 0.1, z0=-0.1, refine=None), seats)
    return L, gaps


HALO = [('pear', 5, 3, 0, 'aqua'), ('round', 2.5, 2.5, 33, 'yellow'), ('marquise', 5, 2.5, 60, 'lavender'),
        ('round', 2.5, 2.5, 90, 'mint'), ('marquise', 5, 2.5, 120, 'lavender'), ('round', 2.5, 2.5, 147, 'yellow'),
        ('pear', 5, 3, 180, 'aqua'), ('round', 2.5, 2.5, 213, 'peach'), ('marquise', 5, 2.5, 240, 'lavender'),
        ('round', 2.5, 2.5, 270, 'mint'), ('marquise', 5, 2.5, 300, 'lavender'), ('round', 2.5, 2.5, 327, 'peach')]


def build_ring(L):
    burst(L, ('octagon', 7, 5, 90, 'pink'), HALO)
    return L


@design('mixed-cut-cocktail', 'Mixed-cut Cocktail', 'ring',
        'Pink octagon centre (7x5) in a tight burst of aqua pears, lavender marquises and pastel rounds '
        'on a flower-shaped gallery.')
def build_mixed_cut_cocktail(size=6.0):
    p = new_ring('mixed-cut-cocktail', size, 'taper', w_top=3.6, t_top=1.9)
    p.__class__ = SmoothBeadPiece
    L = Layout()
    build_ring(L)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p


if __name__ == '__main__':
    _, g = burst(Layout(), ('octagon', 7, 5, 90, 'pink'), HALO)
    print([round(x, 2) for x in g])
