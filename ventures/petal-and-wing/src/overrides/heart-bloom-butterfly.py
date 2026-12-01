from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

# ---- a07 helpers: stone-winged butterflies with a millgrain metal wing frame ----


def _a07_outline(shape, d, x, y, rot):
    if shape == 'round':
        return sg.Point(x, y).buffer(d / 2, 48)
    return sa.translate(sa.rotate(fancy_outline(shape, d[0], d[1]), rot, origin=(0, 0)), x, y)


def _a07_seat(shape, d, x, y, rot, color, t):
    if shape == 'round':
        kind = 'prong4' if d >= 2.5 else 'cup'
        return dict(kind=kind, d=d, pos=(x, y, t + fz(d) - (0.15 if kind == 'cup' else 0.0)), color=color)
    return dict(kind='prong', shape=shape, d=tuple(d), pos=(x, y, t + fz(min(d))), rot=rot, color=color)


def _a07_xf(px, py, x, y, rot):
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    return x + c * px - s * py, y + s * px + c * py


def a07_millgrain(poly, z, r=0.4, pitch=1.0, inset=0.3):
    ring = poly.buffer(-inset)
    if ring.is_empty:
        return None
    geoms = ring.geoms if ring.geom_type == 'MultiPolygon' else [ring]
    out = []
    for g in geoms:
        ext = g.exterior
        n = max(6, int(ext.length / pitch))
        for i in range(n):
            q = ext.interpolate(i / n, normalized=True)
            out.append(M.sphere(r, 12).translate([q.x, q.y, z]))
    return union(out) if out else None


def a07_butterfly(wing, body, x=0.0, y=0.0, rot=0.0, t=0.95, rim=0.95, head=0.85, ant=3.2, grain=True,
                  body_len=None, tails=()):
    """wing: list of (shape, d, (px, py), stone_rot, color) for the RIGHT wing (x>0), mirrored to the left.
    body: list of (shape, d, by, color) placed along the body axis (x=0), head toward +y.
    Returns (metal, seats, outlines) with everything already moved to (x, y, rot)."""
    seats_local, outl = [], []
    for (sh, d, (px, py), r, col) in wing:
        for side in (1, -1):
            xx = side * px
            rr = r if side > 0 else 180.0 - r
            seats_local.append(_a07_seat(sh, d, xx, py, rr, col, t))
            outl.append(_a07_outline(sh, d, xx, py, rr))
    ys = []
    for (sh, d, by, col) in body:
        rr = 90.0
        seats_local.append(_a07_seat(sh, d, 0.0, by, rr, col, t))
        outl.append(_a07_outline(sh, d, 0.0, by, rr))
        ys.append(by)
    wings = so.unary_union([o.buffer(rim) for o in outl]).buffer(0.7).buffer(-0.7)
    for tl in tails:
        for side in (1, -1):
            wings = wings.union(sg.LineString([(side * a, b) for a, b in tl]).buffer(0.55, 12))
    top = max(ys) if ys else 1.0
    bot = min(ys) if ys else -2.0
    bl = body_len or (top - bot + 2.5)
    wings = wings.union(sg.box(-0.9, bot - 1.3, 0.9, top + 0.6)).buffer(0.3).buffer(-0.3)
    parts = [plate(wings, t, refine=None)]
    if grain:
        g = a07_millgrain(wings, t, 0.4, 0.95, 0.42)
        if g is not None:
            parts.append(g)
    # tail tip bead + head + curled antennae
    parts.append(M.sphere(0.75, 16).scale([1, 1.25, 0.9]).translate([0, bot - 1.2, t * 0.75]))
    head_y = top + 1.0 + head * 0.5
    parts.append(M.sphere(head, 18).translate([0, head_y, t + 0.15]))
    for sgn in (-1, 1):
        pts = []
        for u in np.linspace(0, 1, 12):
            a = math.radians(72 - 34 * u)
            rr = 0.4 + ant * u
            pts.append([sgn * rr * math.cos(a), head_y + rr * math.sin(a), t + 0.25])
        last = np.array(pts[-1])
        for u in np.linspace(0.25, 1.0, 4):
            a = math.pi * 0.85 * u
            pts.append([last[0] + sgn * 0.6 * (1 - math.cos(a)), last[1] - 0.6 * math.sin(a) + 0.25, last[2]])
        parts.append(capsule_chain(pts, 0.42, 10))
        parts.append(M.sphere(0.58, 14).translate(pts[-1]))
    for tl in tails:
        for side in (1, -1):
            parts.append(M.sphere(0.75, 16).translate([side * tl[-1][0], tl[-1][1], t * 0.8]))
    metal = union(parts)
    metal = metal.rotate([0, 0, rot]).translate([x, y, 0])
    seats = []
    for s in seats_local:
        q = dict(s)
        px, py, pz = s['pos']
        X, Y = _a07_xf(px, py, x, y, rot)
        q['pos'] = (X, Y, pz)
        if 'rot' in s:
            q['rot'] = s['rot'] + rot
        seats.append(q)
    outs = [sa.translate(sa.rotate(o, rot, origin=(0, 0)), x, y) for o in outl]
    return metal, seats, outs


def a07_gaps(outlines):
    """smallest girdle-to-girdle gap (mm) between any two stones."""
    best = 99.0
    for i in range(len(outlines)):
        for j in range(i + 1, len(outlines)):
            best = min(best, outlines[i].distance(outlines[j]))
    return best


def a07_seat_outlines(seats):
    out = []
    for s in seats:
        x, y, _ = s['pos']
        if s.get('shape'):
            out.append(_a07_outline(s['shape'], s['d'], x, y, s.get('rot', 0.0)))
        else:
            out.append(sg.Point(x, y).buffer(s['d'] / 2, 48))
    return out

# ============================ per-design code (a07) ============================


def _pt(px, py):  # rotation pointing a pear/heart tip from (px, py) toward the body (origin)
    return math.degrees(math.atan2(-py, -px))


def _big_bfly(c_up='pink', c_lo='lavender', c_body='white'):
    # upper wing pear 6x4 tip-in, lower wing pear 5x3 tip-in, three graduated rounds down the body
    wing = [('pear', (6, 4), (4.0, 2.8), _pt(4.0, 2.8), c_up),
            ('pear', (5, 3), (3.4, -2.65), _pt(3.4, -2.65), c_lo)]
    body = [('round', 2.0, 1.2, c_body), ('round', 1.8, -0.9, c_body), ('round', 1.5, -2.8, c_body)]
    return wing, body


def _small_bfly(c_up='aqua', c_lo='mint', c_body='white'):
    wing = [('pear', (5, 3), (3.5, 2.45), _pt(3.5, 2.45), c_up),
            ('marquise', (4, 2), (2.8, -2.35), _pt(2.8, -2.35), c_lo)]
    body = [('round', 1.8, 0.9, c_body), ('round', 1.5, -1.2, c_body)]
    return wing, body


@design('heart-bloom-butterfly', 'Heart Bloom & Butterfly', 'ring',
        'Heart-petal flower around a 5 mm heart stone, beside a butterfly whose wings are heart stones.')
def build_heart_bloom_butterfly(size=6.0):
    # note: jlib's fancy heart outline points its tip toward -X (docstring says +X), hence the +180s
    p = new_ring('heart-bloom-butterfly', size, 'slim', w_top=2.8)
    L = Layout()
    f, _ = flower3d([dict(n=5, L=4.4, W=4.0, tilt=10, cup=0.2, cross=0.3, shape=HEART, rot=90)], None)
    L.put(f, [dict(kind='prong', shape='heart', d=(5, 5), pos=(0, 0, fz(5)), rot=90, color='ruby')],
          x=-3.7, y=-0.5)
    w = [('heart', (5, 5), (3.52, 2.47), _pt(3.52, 2.47), 'pink'),
         ('heart', (4, 4), (3.95, -3.31), _pt(3.95, -3.31), 'blush')]
    b = [('round', 1.8, 0.8, 'ruby'), ('round', 1.5, -1.2, 'pink')]
    m, s, _ = a07_butterfly(w, b, 5.3, 0.6, 12, ant=2.2, rim=0.8)
    L.put(m, s)
    L.put(leaf(3.6, 1.9), x=-7.6, y=-2.6, rot=205)
    L.apply(p, chain(lift(2), Wrap(p.Rtop - 0.35)))
    return p
