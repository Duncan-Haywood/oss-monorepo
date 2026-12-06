"""b04: princess tiara / crown rings in fancy-cut stones.

b04-pear-crown-tiara : a flat tiara whose crown points ARE the stones: a 6x4 pear rising in the centre,
                       5x2.5 marquises and 5x3 pears fanning out, little rounds in the valleys,
                       C-scroll filigree and a beaded rail below.
b04-heart-coronet    : 5 mm heart centre in a halo of 1.5 mm rounds wearing a small coronet of three
                       pears and two marquises, with open scroll wires as the frame.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _b04_outline(shape, l, w, x, y, rot):
    if shape == 'round':
        return sg.Point(x, y).buffer(l / 2, 48)
    return sa.translate(sa.rotate(fancy_outline(shape, l, w), rot, origin=(0, 0)), x, y)


def _b04_seat(shape, l, w, x, y, rot, color, plate_t, kind='bezel'):
    """bezels sit with their floor 0.35 mm sunk into the plate; prong heads sit 0.3 mm lower than fz()."""
    m = min(l, w)
    z = plate_t + 0.43 * m + (0.0 if kind == 'bezel' else 0.45)
    if shape == 'round':
        return dict(kind='bezel' if kind == 'bezel' else 'prong4', d=l, pos=(x, y, z), color=color)
    return dict(kind=kind, shape=shape, d=(l, w), pos=(x, y, z), rot=rot, color=color)


def _b04_scroll(cx, cy, r0, r1, a0, a1, sgn=1, n=50):
    """flat spiral arc (C-scroll) from radius r0 at angle a0 to r1 at a1 (degrees)."""
    t = np.linspace(0, 1, n)
    a = np.radians(a0 + (a1 - a0) * t)
    r = r0 + (r1 - r0) * t
    return sg.LineString(list(zip(cx + sgn * r * np.cos(a), cy + r * np.sin(a))))


def _b04_clearance(stones):
    outs = [_b04_outline(*s[:6]) for s in stones]
    worst = 99
    for i in range(len(outs)):
        for j in range(i + 1, len(outs)):
            worst = min(worst, outs[i].distance(outs[j]))
    return worst


def _b04_mirror(stones):
    """stones given for x >= 0; mirror those with x > 0 to the left."""
    out = []
    for s in stones:
        out.append(s)
        if s[3] > 1e-6:
            out.append(s[:3] + (-s[3], s[4], 180 - s[5]) + s[6:])
    return out


def _b04_build(stones, wires, backdrop=None, plate_t=1.0, rim=0.85):
    """crown plate: `backdrop` silhouette pierced into windows (rim >= 0.85 mm), a solid pad under every stone,
    filigree wires (shapely lines, 0.92 mm wide) running through the windows. returns metal, seats, 2d."""
    outs = so.unary_union([_b04_outline(*s[:6]) for s in stones])
    pad_u = so.unary_union([sa.scale(_b04_outline(*s[:6]), 0.55, 0.55, origin=(s[3], s[4])).buffer(0.55, 24)
                            for s in stones])
    lines = so.unary_union([ln.buffer(0.46, 12) for ln in wires]) if wires else sg.Polygon()
    if backdrop is not None:
        win = backdrop.buffer(-rim).difference(outs.buffer(0.3, 32))
        geom = backdrop.difference(win).union(lines.intersection(backdrop.buffer(0.2)))
    else:
        geom = pad_u.union(lines)
    geom = so.unary_union([geom, pad_u])
    # close sub-0.8 mm slots, then open away sub-0.8 mm slivers
    geom = geom.buffer(0.4).buffer(-0.4).buffer(-0.4).buffer(0.4)
    metal = plate(geom, plate_t, refine=None)
    # straight bezel collars (0.65 mm walls from the plate up to the lip): the library fancy bezel tapers
    # and leaves ~0.4 mm at the girdle on the long ends of pears and marquises
    collars = []
    for s in stones:
        if (s[7] if len(s) > 7 else 'bezel') != 'bezel':
            continue
        m = min(s[1], s[2])
        top = plate_t + 0.43 * m + 0.1 * m + 0.35
        collars.append(plate(_b04_outline(*s[:6]).buffer(0.65, 32), top - plate_t + 0.3, plate_t - 0.3, refine=None))
    metal = union([metal] + collars)
    seats = [_b04_seat(*s[:7], plate_t, *(s[7:8])) for s in stones]
    return metal, seats, geom


# ------------------------------------------------------------------ 1. pear crown tiara

def _b04_tiara_stones():
    half = [
        ('pear', 6, 4, 0.0, 5.3, 90, 'pink', 'prong'),  # centre crown point
        ('marquise', 5, 2.5, 4.3, 5.0, 70, 'lavender'),
        ('pear', 5, 3, 7.2, 3.3, 65, 'blush'),
        ('round', 1.5, 1.5, 2.35, 1.7, 0, 'lavender'),  # valley round
    ]
    return _b04_mirror(half)


@design('b04-pear-crown-tiara', 'Pear Crown Tiara', 'ring',
        'Princess tiara whose crown points are stones: a pink pear rising in the centre, lavender marquises and '
        'blush pears fanning out, lavender rounds in the valleys, a polished bead finial on every point, beaded rail.')
def build_b04_pear_crown_tiara(size=6.0):
    p = new_ring('b04-pear-crown-tiara', size, 'slim', w_top=2.6, t_top=1.7)
    stones, wires, backdrop, W = _b04_tiara_parts()
    metal, seats, geom = _b04_build(stones, wires, backdrop)
    # polished finial beads just beyond every crown point
    fin = []
    for st in stones:
        if st[0] in ('pear', 'marquise'):
            a = math.radians(st[5])
            r = st[1] / 2 + (1.05 if len(st) < 8 else 0.8)
            fin.append(M.sphere(0.65, 18).translate([st[3] + r * math.cos(a), st[4] + r * math.sin(a),
                                                     1.0 + 0.43 * min(st[1], st[2]) - 0.1]))
    metal = union([metal] + fin)
    beads = [M.sphere(0.5, 14).translate([x, 0.55, 1.0]) for x in np.arange(-W / 2 + 0.8, W / 2 - 0.5, 1.15)]
    metal = union([metal] + beads)
    dy = -1.6
    L = Layout().put(metal.translate([0, dy, 0]),
                     [dict(s, pos=(s['pos'][0], s['pos'][1] + dy, s['pos'][2])) for s in seats])
    L.apply(p, chain(lift(y_tilt=0.26), Wrap(p.Rtop - 0.3)))
    return p


def _b04_tiara_parts():
    stones = _b04_tiara_stones()
    W = 16.6
    rail = sg.box(-W / 2 + 0.4, 0.0, W / 2 - 0.4, 1.3).buffer(0.3)
    backdrop = None
    wires = [rail.exterior]
    for sgn in (-1, 1):
        # C-scroll filigree in the window between the marquise foot, the outer pear and the rail
        wires.append(_b04_scroll(sgn * 4.6, 1.9, 0.95, 0.45, 180, -40, sgn))
    return stones, wires, backdrop, W


def _b04_debug2d(which):
    if which == 'tiara':
        stones, wires, backdrop, W = _b04_tiara_parts()
    else:
        stones, wires, backdrop = _b04_coronet_parts()
    return _b04_build(stones, wires, backdrop)[2], stones


# ------------------------------------------------------------------ 2. heart coronet

def _b04_coronet_parts():
    def P(r, a):
        return r * math.cos(math.radians(a)), r * math.sin(math.radians(a))
    half = [('heart', 5, 5, 0.0, 0.0, -90, 'pink', 'prong')]          # point toward the hand
    x, y = P(6.2, 90)
    half.append(('pear', 5, 3, 0.0, y, 90, 'lavender', 'prong'))
    x, y = P(6.2, 48)
    half.append(('pear', 5, 3, x, y, 48, 'blush', 'prong'))
    x, y = P(4.4, -18)
    half.append(('marquise', 4, 2, x, y, -18, 'mint', 'bezel'))
    stones = _b04_mirror(half)
    wires = []
    # coronet band: an arc through the pear feet, carried on to curl under the marquises
    for sgn in (-1, 1):
        wires.append(_b04_scroll(0, 0, 3.95, 3.95, 90, 30, sgn))
        wires.append(_b04_scroll(0, 0, 3.95, 3.2, 30, -60, sgn))
        # C-scroll curls in the open spaces between the pears and the marquises
        wires.append(_b04_scroll(sgn * 4.65, 2.55, 0.95, 0.45, 210, -40, sgn))
        # spokes from the heart to each stone
        wires.append(sg.LineString([(0, 0), (sgn * 3.4, 3.1)]))
        wires.append(sg.LineString([(0, 0), (sgn * 3.6, -0.9)]))
    wires.append(sg.LineString([(0, 0), (0, 4.6)]))
    return stones, wires, None


@design('b04-heart-coronet', 'Heart Coronet', 'ring',
        'A pink heart wearing a little coronet: three pears fanned above it like crown points, mint marquise '
        'leaves in bezels at its sides, heart and pears in prongs on an open scroll frame.')
def build_b04_heart_coronet(size=6.0):
    p = new_ring('b04-heart-coronet', size, 'split', gap_top=4.6)
    stones, wires, _ = _b04_coronet_parts()
    metal, seats, geom = _b04_build(stones, wires, None, plate_t=0.95)
    dy = -3.0
    L = Layout().put(metal.translate([0, dy, 0]),
                     [dict(s, pos=(s['pos'][0], s['pos'][1] + dy, s['pos'][2])) for s in seats])
    L.apply(p, chain(lift(dihedral=6), Wrap(p.Rtop - 0.35)))
    return p


if __name__ == '__main__':
    print('tiara clearance', _b04_clearance(_b04_tiara_stones()))
