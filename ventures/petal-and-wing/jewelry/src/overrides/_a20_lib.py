"""a20 helpers (no designs registered here).
NicePiece: hearts get a corrected 3-prong head (see _heart_head); the no-gems variant keeps the prong heads and seats a low domed metal cabochon in them
(jlib's fancy_bead hulls the outline down to a deep post, which reads as a big metal block on 6-8 mm cuts).
Used by overrides/{three-hearts,octagon-garden,jewel-wing-butterfly-cuff,mixed-cut-line-cuff}.py."""
from designs import *
from jlib import _halves, _poly_pts, fancy_head, head_prong, bead_parts, bridge_components, Piece, seat_parts, fancy_cutter, fancy_stone
import math
import numpy as np


def _dome_fancy(name, L, W):
    poly = fancy_outline(name, L, W, 64)
    m = min(L, W)
    parts = []
    for pc in _halves(name, poly):
        layers = [_poly_pts(sa.scale(pc, 0.6, 0.6, origin=(0, 0)), -0.32 * m),
                  _poly_pts(sa.scale(pc, 0.97, 0.97, origin=(0, 0)), -0.04 * m)]
        for s, z in [(0.9, 0.12), (0.74, 0.21), (0.5, 0.27)]:
            layers.append(_poly_pts(sa.scale(pc, s, s, origin=(0, 0)), z * m))
        parts.append(M.hull_points(np.concatenate(layers)))
    return union(parts)


def _dome_round(d):
    dome = M.sphere(d / 2 * 0.97, 40).scale([1, 1, 0.55])
    dome = dome ^ M.cube([d * 2, d * 2, d], True).translate([0, 0, d / 2 - 0.04 * d])
    post = M.cylinder(0.3 * d + 0.04 * d, 0.3 * d, 0.47 * d, 32).translate([0, 0, -0.34 * d])
    return union([dome, post])


def _heart_head(L, W, pr=None):
    """jlib bug workaround: fancy_outline('heart') had its POINT at -X (now fixed: +X); this head puts the
    V-prong in the cleft and leaves the point bare. Here: V-prong on the point, one prong on each lobe."""
    poly = fancy_outline('heart', L, W, 64)
    m = min(L, W)
    pr = max(0.5, 0.085 * m) if pr is None else pr
    base_z = -(0.43 * m + 0.6)
    top_z = 0.12 * m + 0.3
    parts = []
    for a in (0.0, math.pi - 0.8, -(math.pi - 0.8)):  # jlib heart point is at +X now (fixed)
        ray = sg.LineString([(0, 0), (3 * L * math.cos(a), 3 * L * math.sin(a))])
        q = ray.intersection(poly.exterior)
        if q.geom_type == 'MultiPoint':
            q = max(q.geoms, key=lambda g: g.distance(sg.Point(0, 0)))
        q = np.array([q.x, q.y])
        nrm = q / (np.linalg.norm(q) + 1e-9)
        top = q + nrm * (pr - 0.22)
        bot = q * 0.45
        knee = M.sphere(pr, 14).translate([top[0], top[1], -0.25 * m])
        parts.append(M.batch_hull([M.sphere(pr, 14).translate([bot[0], bot[1], base_z]), knee]))
        parts.append(M.batch_hull([knee, M.sphere(pr, 14).translate([top[0], top[1], top_z])]))
    gal = sa.scale(poly, 0.72, 0.72, origin=(0, 0))
    parts.append(plate(gal.difference(gal.buffer(-0.75)), 0.7, -0.3 * m - 0.35, refine=None))
    parts.append(plate(sa.scale(poly, 0.45, 0.45, origin=(0, 0)).buffer(pr), 2.4, base_z - 1.8, refine=None))
    return union(parts)


def _head(s):
    if s.shape_name == 'heart' and s.kind.startswith('prong'):
        return _heart_head(*s.d)
    if s.shape_name:
        return fancy_head(s.shape_name, *s.d)
    return head_prong(s.d, 6 if s.kind == 'prong6' else 4)


def nice_parts(s):
    if s.shape_name == 'heart' and s.kind.startswith('prong'):
        L, W = s.d
        return (_heart_head(L, W).transform(s.frame), fancy_cutter('heart', L, W).transform(s.frame),
                fancy_stone('heart', L, W).transform(s.frame))
    return seat_parts(s)


def nice_bead(s):
    """prong seats: keep the head, add a domed cabochon in it. others: library bead."""
    if not s.kind.startswith('prong'):
        return bead_parts(s)
    head = _head(s)
    dome = _dome_fancy(s.shape_name, *s.d) if s.shape_name else _dome_round(s.d)
    return union([head, dome]).transform(s.frame)


class NicePiece(Piece):
    def build(self, gems=True):
        stones = []
        if gems:
            adds, cuts = [], list(self.cutters)
            for s in self.seats:
                add, cut, stone = nice_parts(s)
                if add is not None:
                    adds.append(add)
                cuts.append(cut)
                stones.append((stone, s))
            metal = union(self.metal + adds)
        else:
            cuts = list(self.cutters)
            metal = union(self.metal + [nice_bead(s) for s in self.seats])
        if cuts:
            metal = metal - union(cuts)
        if self.finger_cut is not None:
            metal = metal - self.finger_cut
        metal, self.bridges = bridge_components(metal)
        return metal, stones


def nice(p):
    p.__class__ = NicePiece
    return p
