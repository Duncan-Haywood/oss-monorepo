"""a19 refine: blush-oval-cocktail as a halo-and-petal cocktail: blush oval centre in a halo of white rounds,
four pink pear petals fanned out at the sides like wings. No-gem version uses smooth granulated cabochons."""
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


def halo_petals(L, plate_t=0.9, report=False):
    cl, cw = 8, 6
    cpoly = _outline('oval', cl, cw, rot=90)
    seats = [dict(kind='prong', shape='oval', d=(cl, cw), pos=(0, 0, plate_t + fz(cw) - 0.2), rot=90, color='blush')]
    polys, discs = [], [cpoly.buffer(-0.4)]
    # halo: 1.8 mm white rounds on a curve 1.0 mm outside the oval girdle
    hd, hg = 1.8, 1.0
    path = cpoly.buffer(hg + hd / 2, 64).exterior
    n = int(path.length // (hd + 0.85))
    for i in range(n):
        q = path.interpolate((i + 0.5) / n, normalized=True)
        ang = math.degrees(math.atan2(q.y, q.x))
        seats.append(dict(kind='prong4', d=hd, pos=(q.x, q.y, plate_t + fz(hd)), rot=ang + 45, color='white', bead='dome_gran'))
        polys.append(sg.Point(q.x, q.y).buffer(hd / 2))
        discs.append(sg.Point(q.x, q.y).buffer(hd / 2 + 0.3))
    halo_poly = so.unary_union(polys + [cpoly])
    outer = [('pear', 5, 3, 28, 'pink'), ('pear', 5, 3, 152, 'pink'), ('pear', 5, 3, 208, 'pink'), ('pear', 5, 3, 332, 'pink')]
    outs = []
    for sh, l_, w_, ang, col in outer:
        a = math.radians(ang)
        rot = ang + (180 if sh == 'pear' else 0)
        r = 2.0
        while _outline(sh, l_, w_, r * math.cos(a), r * math.sin(a), rot).distance(halo_poly) < 0.8:
            r += 0.05
        x, y = r * math.cos(a), r * math.sin(a)
        poly = _outline(sh, l_, w_, x, y, rot)
        outs.append(poly)
        seats.append(dict(kind='prong', shape=sh, d=(l_, w_), pos=(x, y, plate_t + fz(min(l_, w_)) - 0.3), rot=rot, color=col))
        discs.append(sa.scale(poly, 0.75, 0.75, origin=(x, y)))
        discs.append(sg.LineString([(0, 0), (x, y)]).buffer(1.0))
    if report:
        print('halo n', n, 'outer-outer', [round(outs[i].distance(outs[j]), 2) for i in range(len(outs)) for j in range(i + 1, len(outs))
                                          if outs[i].distance(outs[j]) < 2])
        hp = polys
        print('halo min gap', round(min(hp[i].distance(hp[(i + 1) % n]) for i in range(n)), 2))
    base = so.unary_union(discs + [cpoly.buffer(0.3)]).buffer(0.8).buffer(-0.8)
    L.put(plate(base, plate_t + 0.1, z0=-0.1, refine=None), seats)
    return L


@design('blush-oval-cocktail', 'Blush Oval Cocktail', 'ring',
        'Blush oval centre (8x6) in a halo of white rounds, with two pairs of pink pear petals (5x3) fanned out '
        'to the sides like a bow, on a split shank.')
def build_blush_oval_cocktail(size=6.0):
    p = new_ring('blush-oval-cocktail', size, 'split', gap_top=5.0)
    p.__class__ = SmoothBeadPiece
    L = Layout()
    halo_petals(L)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p


if __name__ == '__main__':
    halo_petals(Layout(), report=True)
