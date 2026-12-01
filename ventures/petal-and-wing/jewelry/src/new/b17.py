"""b17: stone-forward bracelets.

b17-petal-and-wing-cuff : tapered open cuff; along the top, stone-petal flowers (pear petals, round centre)
                          alternate with stone-wing butterflies (pear wings, marquise body), clearance-solved
                          so no prong sits on a neighbour; graduated white rounds trail down the sides.
b17-pastel-posy-bangle  : slim closed bangle (63.5 mm inside, slips over the hand) with ten little five-stone
                          round flowers in pastel colours, a leaf pair and a white bezel dot between each.

No-gems variant: prong heads keep their prongs and hold a low domed metal cabochon (same idea as the a20
NicePiece; copied here so this file stands alone).
"""
from designs import *
from jlib import _halves, _poly_pts, fancy_head, head_prong, bead_parts, bridge_components, seat_parts
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

GAP = 0.5


# ------------------------------------------------------------------ no-gems: domes held in the prong heads

def _b17_dome_fancy(name, L, W):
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


def _b17_dome_round(d):
    dome = M.sphere(d / 2 * 0.97, 40).scale([1, 1, 0.55])
    dome = dome ^ M.cube([d * 2, d * 2, d], True).translate([0, 0, d / 2 - 0.04 * d])
    post = M.cylinder(0.34 * d, 0.3 * d, 0.47 * d, 32).translate([0, 0, -0.34 * d])
    return union([dome, post])


def _b17_bead(s):
    if not s.kind.startswith('prong'):
        return bead_parts(s)
    if s.shape_name:
        head, dome = fancy_head(s.shape_name, *s.d), _b17_dome_fancy(s.shape_name, *s.d)
    else:
        head, dome = head_prong(s.d, 6 if s.kind == 'prong6' else 4), _b17_dome_round(s.d)
    return union([head, dome]).transform(s.frame)


class _B17Piece(Piece):
    def build(self, gems=True):
        stones = []
        if gems:
            adds, cuts = [], list(self.cutters)
            for s in self.seats:
                add, cut, stone = seat_parts(s)
                if add is not None:
                    adds.append(add)
                cuts.append(cut)
                stones.append((stone, s))
            metal = union(self.metal + adds)
        else:
            cuts = list(self.cutters)
            metal = union(self.metal + [_b17_bead(s) for s in self.seats])
        if cuts:
            metal = metal - union(cuts)
        if self.finger_cut is not None:
            metal = metal - self.finger_cut
        metal, self.bridges = bridge_components(metal)
        return metal, stones


def _b17(p):
    p.__class__ = _B17Piece
    return p


# ------------------------------------------------------------------ geometry helpers

def _outl(shape, l_, w_, x, y, rot):
    if shape == 'round':
        return sg.Point(x, y).buffer(l_ / 2, 48)
    return sa.translate(sa.rotate(fancy_outline(shape, l_, w_), rot, origin=(0, 0)), x, y)


def _milgrain(poly, z, r=0.4, pitch=1.05):
    out = []
    for g in (poly.geoms if hasattr(poly, 'geoms') else [poly]):
        ring = g.exterior
        n = max(8, int(ring.length / pitch))
        for i in range(n):
            q = ring.interpolate(i * ring.length / n)
            out.append(M.sphere(r, 10).translate([q.x, q.y, z]))
    return out


def _b17_flower(petal=('pear', 5, 3), n=5, colors=('pink',), center=(2.5, 'white'), plate_t=1.0, rot0=90.0):
    """ring of fancy-stone petals around a round centre; radius solved so girdles clear by GAP.
    returns (metal, seats, outline)."""
    sh, pl, pw = petal
    cd, cc = center
    c_out = sg.Point(0, 0).buffer(cd / 2, 48)
    r = 1.0
    while True:
        outs = []
        for i in range(n):
            a = rot0 + 360.0 * i / n
            rot = a + (180 if sh in ('pear', 'heart') else 0)
            outs.append(_outl(sh, pl, pw, r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), rot))
        ok = all(o.distance(c_out) >= GAP for o in outs) and outs[0].distance(outs[1]) >= GAP
        if ok:
            break
        r += 0.05
    seats = []
    for i in range(n):
        a = rot0 + 360.0 * i / n
        rot = a + (180 if sh in ('pear', 'heart') else 0)
        seats.append(dict(kind='prong', shape=sh, d=(pl, pw), pos=(r * math.cos(math.radians(a)), r * math.sin(math.radians(a)),
                                                                     plate_t + fz(min(pl, pw))), rot=rot, color=colors[i % len(colors)]))
    seats.append(dict(kind='prong4', d=cd, pos=(0, 0, plate_t + fz(cd) + 0.35), color=cc))
    shape = so.unary_union([o.buffer(0.55) for o in outs] + [c_out.buffer(0.6)]).buffer(0.5).buffer(-0.5)
    metal = [plate(shape, plate_t, refine=None)]
    metal += _milgrain(shape.buffer(-0.15), plate_t - 0.05)
    metal.append(M.cylinder(0.5, cd * 0.42 + 0.4, cd * 0.38, 32).translate([0, 0, plate_t - 0.1]))
    return union(metal), seats, shape


def _b17_butterfly(upper=('pear', 6, 4), lower=('pear', 5, 3), colors=('lavender', 'aqua'),
                   body=('marquise', 5, 2.5, 'white'), up_ang=32, lo_ang=-38, plate_t=1.0):
    """butterfly with fancy-stone wings, each slid out from the body until it clears its neighbours by GAP.
    milgrain-edged wing plate, bead head, curled antennae. body points along +y."""
    seats, outl = [], []
    _, bl, bw, bc = body
    outl.append(_outl('marquise', bl, bw, 0, -0.3, 90))
    seats.append(dict(kind='prong', shape='marquise', d=(bl, bw), pos=(0, -0.3, plate_t + fz(bw) - 0.2), rot=90, color=bc))
    body_top, body_bot = -0.3 + bl / 2, -0.3 - bl / 2
    for side in (1, -1):
        placed = []
        for (sh, l_, w_, ang, col) in ((upper[0], upper[1], upper[2], up_ang, colors[0]),
                                        (lower[0], lower[1], lower[2], lo_ang, colors[1])):
            ang_s = ang if side > 0 else 180 - ang
            rot = ang_s + (180 if sh in ('pear', 'heart') else 0)
            d = 0.5
            while True:
                x, y = d * math.cos(math.radians(ang_s)), d * math.sin(math.radians(ang_s))
                p = _outl(sh, l_, w_, x, y, rot)
                if all(p.distance(o) >= GAP for o in outl + placed):
                    break
                d += 0.05
            placed.append(p)
            seats.append(dict(kind='prong', shape=sh, d=(l_, w_), pos=(x, y, plate_t + fz(min(l_, w_))), rot=rot, color=col))
        outl += placed
    spine = sg.box(-1.1, body_bot - 0.5, 1.1, body_top + 1.2)
    shape = so.unary_union([o.buffer(0.8) for o in outl] + [spine]).buffer(0.6).buffer(-0.6)
    metal = [plate(shape, plate_t, refine=None)]
    metal += _milgrain(shape.buffer(-0.15), plate_t - 0.05)
    head_y = body_top + 1.2
    metal.append(M.sphere(1.0, 20).scale([1, 1, 0.85]).translate([0, head_y, plate_t + 0.35]))
    for sgn in (-1, 1):
        pts = [[sgn * (0.35 + 2.8 * u * math.cos(math.radians(72 - 34 * u))),
                head_y + 0.4 + 2.8 * u * math.sin(math.radians(72 - 34 * u)), plate_t + 0.45 + 0.4 * u]
               for u in np.linspace(0, 1, 12)]
        metal.append(capsule_chain(pts, 0.42, 10))
        metal.append(M.sphere(0.7, 14).translate(pts[-1]))
    return union(metal), seats, shape


# ------------------------------------------------------------------ 1. cuff

@design('b17-petal-and-wing-cuff', 'Petal and Wing Cuff', 'bracelet',
        'Tapered cuff topped with pear-petal stone flowers alternating with pear-wing stone butterflies, '
        'white stones trailing down the sides.')
def build_b17_petal_and_wing_cuff(size=None):
    p = _b17(new_cuff('b17-petal-and-wing-cuff', w=4.0, t=1.8, taper=0.3))
    L = Layout()
    # centre flower, butterflies either side, smaller flowers beyond
    m, s, _ = _b17_flower(('pear', 5, 3), 5, ('pink', 'blush', 'pink', 'blush', 'pink'), (3.0, 'white'))
    L.put(m, s, x=0)
    for sgn in (-1, 1):
        cols = ('lavender', 'aqua') if sgn < 0 else ('aqua', 'lavender')
        m, s, _ = _b17_butterfly(('pear', 6, 4), ('pear', 5, 3), cols, ('marquise', 5, 2.5, 'white'))
        L.put(m, s, x=sgn * 13.6, y=0.3, rot=-sgn * 12)
        m, s, _ = _b17_flower(('marquise', 4, 2), 6, ('peach', 'yellow') if sgn < 0 else ('mint', 'yellow'), (2.0, 'white'),
                              rot0=0)
        L.put(m, s, x=sgn * 26.0)
        for x_, d_ in ((32.6, 2.0), (35.8, 1.8), (38.6, 1.5)):
            L.put(M.cylinder(1.0, d_ / 2 + 0.55, d_ / 2 + 0.45, 24).translate([sgn * x_, 0, 0]))
            L.seat('bezel', d_, sgn * x_, 0, 1.0 + 0.43 * d_ + 0.15, 'white')
    L.apply(p, cuff_wrap(p))
    return p


# ------------------------------------------------------------------ 2. bangle

def _b17_posy(colors, center='white', d=2.0, dc=1.8, plate_t=0.9):
    """five round stones round a smaller white centre: a tiny gem flower. radius solved for GAP."""
    r = max((dc + d) / 2 + GAP, (d + GAP) / (2 * math.sin(math.pi / 5))) + 0.05
    seats, discs = [], [sg.Point(0, 0).buffer(dc / 2 + 0.6)]
    for i in range(5):
        a = math.radians(90 + 72 * i)
        x, y = r * math.cos(a), r * math.sin(a)
        seats.append(dict(kind='prong4', d=d, pos=(x, y, plate_t + fz(d) - 0.25), color=colors[i % len(colors)]))
        discs.append(sg.Point(x, y).buffer(d / 2 + 0.35))
    seats.append(dict(kind='bezel', d=dc, pos=(0, 0, plate_t + 0.43 * dc + 0.45), color=center))
    shape = so.unary_union(discs).buffer(0.45).buffer(-0.45)
    metal = [plate(shape, plate_t, refine=None),
             M.cylinder(0.6, dc / 2 + 0.55, dc / 2 + 0.5, 32).translate([0, 0, plate_t - 0.1])]
    return union(metal), seats


@design('b17-pastel-posy-bangle', 'Pastel Posy Bangle', 'bracelet',
        'Slim closed bangle ringed with ten five-stone flowers in pastel colours, leaf pairs and white dots between.')
def build_b17_pastel_posy_bangle(size=None):
    Ri = 31.75  # 63.5 mm inside
    p = _b17(Piece('b17-pastel-posy-bangle', 'bracelet', None))
    p.add(shank_tapered(Ri, 2.4, 2.4, 1.6, 1.6, n=720))
    p.finger_cut = M.cylinder(80, Ri, Ri, 256, center=True).rotate([90, 0, 0])
    R = Ri + 1.6 - 0.35
    circ = 2 * math.pi * R
    L = Layout()
    palette = [('pink', 'pink', 'pink', 'pink', 'pink'), ('lavender',) * 5, ('aqua',) * 5,
               ('peach',) * 5, ('mint',) * 5]
    n = 10
    unit = circ / n
    for i in range(n):
        x0 = (i * unit + circ / 2) % circ - circ / 2
        m, s = _b17_posy(palette[i % 5], 'yellow' if i % 2 else 'white', d=2.5, dc=2.0)
        L.put(m, s, x=x0, rot=i * 17)
        xm = x0 + unit / 2
        L.put(leaf(3.8, 2.0, tilt=2), x=xm - 1.6, y=0.0, rot=165)
        L.put(leaf(3.8, 2.0, tilt=2), x=xm + 1.6, y=0.0, rot=-15)
        L.put(M.cylinder(0.9, 1.3, 1.2, 24).translate([xm, 0, -0.1]))
        L.seat('bezel', 1.5, xm, 0, 0.8 + 0.43 * 1.5 + 0.2, 'white')
    L.apply(p, Wrap(R))
    return p
