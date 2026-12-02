from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _flower_hole(x, y, r_c=0.85, r_p=0.72, n=5, rot=0.0):
    parts = [sg.Point(x, y).buffer(r_c, 16)]
    for i in range(n):
        a = math.radians(rot + 360.0 * i / n)
        parts.append(sg.Point(x + r_c * math.cos(a), y + r_c * math.sin(a)).buffer(r_p, 16))
    return so.unary_union(parts)


@design('lace-butterfly-cuff', 'Lace Butterfly Cuff', 'bracelet',
        'Wide scalloped lace cuff pierced with little flowers, a jewelled pear-wing butterfly in the centre '
        'and a small blossom either side.')
def build_lace_butterfly_cuff(size=None):
    T = 1.15
    p = new_cuff('lace-butterfly-cuff', w=2.0, t=T)
    W = 14.5
    half = p.half
    xs = np.linspace(-half + 0.1, half - 0.1, 240)
    wid = W / 2 * (1 - 0.40 * (xs / half) ** 2) - 1.0
    body = sg.Polygon(list(zip(xs, wid)) + list(zip(xs[::-1], -wid[::-1]))).buffer(0)
    # scalloped lace edge: a row of circles along both long edges
    scal = []
    xx = -half + 2.4
    while xx <= half - 2.4:
        wcur = W / 2 * (1 - 0.40 * (xx / half) ** 2) - 1.0
        for s in (-1, 1):
            scal.append(sg.Point(xx, s * wcur).buffer(1.35, 20))
        xx += 2.6
    outline = so.unary_union([body] + scal).buffer(0.25).buffer(-0.25)
    # keep-solid zones: the butterfly and the two blossoms
    solid = so.unary_union([sa.scale(sg.Point(0, 0).buffer(1.0, 48), 10.2, 7.0),
                            sg.Point(-15.0, 0).buffer(3.3), sg.Point(15.0, 0).buffer(3.3)])
    holes = []
    region = outline.buffer(-1.0)
    pitch = 4.25
    row = 0
    y = -W / 2
    while y <= W / 2:
        x = -half + (pitch / 2 if row % 2 else 0.0)
        while x <= half:
            h = _flower_hole(x, y, rot=(row * 36) % 72)
            if region.contains(h) and h.distance(solid) > 0.85:
                holes.append(h)
            x += pitch
        y += pitch * 0.866
        row += 1
    # tiny round piercings in each scallop
    for c in scal:
        cx, cy = c.centroid.x, c.centroid.y
        h = sg.Point(cx, cy).buffer(0.45, 12)
        if outline.buffer(-0.9).contains(h) and all(h.distance(o) >= 0.9 for o in holes) and h.distance(solid) > 0.9:
            holes.append(h)
    lace = outline.difference(so.unary_union(holes)).buffer(0.05).buffer(-0.05)
    L = Layout().put(plate(lace, T, refine=None))
    # jewelled butterfly sitting on the solid centre
    sub = Layout()
    stone_butterfly(sub, upper=('pear', 8, 5), lower=('pear', 6, 4), colors=('pink', 'lavender'), body='marquise')
    L.put(union(sub.parts).translate([0, 0, T - 0.1]),
          [dict(s, pos=(s['pos'][0], s['pos'][1] - 0.4, s['pos'][2] + T - 0.1)) for s in sub.seats], y=0.0)
    # fix: translate metal by same y as seats
    L.parts[-1] = L.parts[-1].translate([0, -0.4, 0])
    for sgn in (-1, 1):
        b, bs = blossom(2.0, 'cup', 'blush', 5, 3.4, 3.0, ROUND, 12)
        L.put(b.translate([0, 0, T - 0.1]), [dict(s, pos=(s['pos'][0], s['pos'][1], s['pos'][2] + T - 0.1)) for s in bs],
              x=sgn * 15.0, rot=sgn * 18)
    L.apply(p, cuff_wrap(p, 0.35))
    return p
