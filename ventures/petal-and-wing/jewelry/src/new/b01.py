"""b01: pave-look butterfly rings.

Wing plates densely set with small flush (pave) rounds in a pastel colour gradient, raised grains
between the stones, a beaded rim round every wing. Stones 1.5 / 1.8 mm only.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _b01_lattice(field, d=1.5, gap=0.35, tries=8):
    """best-fit hexagonal pave lattice of d-mm stones inside `field` (stone centres >= d/2 inside).
    returns (stones [(x, y, d)], grains [(x, y)]) with grains at the lattice interstices."""
    inner = field.buffer(-d / 2)
    pitch = d + gap
    minx, miny, maxx, maxy = field.bounds
    cx, cy = (minx + maxx) / 2, (miny + maxy) / 2
    R = math.hypot(maxx - minx, maxy - miny)
    best = None
    for ang in np.linspace(0, 60, 7, endpoint=False):
        ca, sn = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        for ox in np.linspace(0, pitch, tries, endpoint=False):
            for oy in np.linspace(0, pitch * 0.866, tries, endpoint=False):
                pts = {}
                n = int(R / pitch) + 2
                for j in range(-n, n + 1):
                    for i in range(-n, n + 1):
                        u = (i + 0.5 * (j % 2)) * pitch + ox
                        v = j * pitch * 0.866 + oy
                        x, y = cx + ca * u - sn * v, cy + sn * u + ca * v
                        if inner.contains(sg.Point(x, y)):
                            pts[(i, j)] = (x, y)
                if best is None or len(pts) > len(best[0]):
                    best = (pts, ang, ox, oy)
    pts, ang, ox, oy = best
    stones = [(x, y, d) for (x, y) in pts.values()]
    # interstices: triangles of three lattice neighbours
    grains = []
    for (i, j), (x, y) in pts.items():
        sh = j % 2  # odd rows are shifted by half a pitch
        up = [(i - 1 + sh, j + 1), (i + sh, j + 1)]
        if all(k in pts for k in up):
            grains.append(((x + pts[up[0]][0] + pts[up[1]][0]) / 3, (y + pts[up[0]][1] + pts[up[1]][1]) / 3))
        right = (i + 1, j)
        if right in pts and up[1] in pts:
            grains.append(((x + pts[right][0] + pts[up[1]][0]) / 3, (y + pts[right][1] + pts[up[1]][1]) / 3))
    return stones, grains


def _b01_topup(field, stones, d=1.5, gap=0.35, step=0.1):
    """add stones of size d wherever the lattice left room (edges)."""
    inner = field.buffer(-d / 2)
    minx, miny, maxx, maxy = inner.bounds
    for y in np.arange(miny, maxy, step):
        for x in np.arange(minx, maxx, step):
            if inner.contains(sg.Point(x, y)) and all(
                    math.hypot(x - a, y - b) >= (d + e) / 2 + gap for a, b, e in stones):
                stones.append((x, y, d))
    return stones


def _b01_grains(stones, region, r=0.42):
    """raised grains in the interstices between neighbouring stones (pave beads)."""
    pts = []
    n = len(stones)
    for i in range(n):
        xi, yi, di = stones[i]
        for j in range(i + 1, n):
            xj, yj, dj = stones[j]
            dist = math.hypot(xi - xj, yi - yj)
            if dist > (di + dj) / 2 + 1.0:
                continue
            for k in range(j + 1, n):
                xk, yk, dk = stones[k]
                if math.hypot(xi - xk, yi - yk) > (di + dk) / 2 + 1.0 or math.hypot(xj - xk, yj - yk) > (dj + dk) / 2 + 1.0:
                    continue
                cx, cy = (xi + xj + xk) / 3, (yi + yj + yk) / 3
                pts.append((cx, cy))
    # also grains between pairs along the outer edge (towards the rim)
    out = []
    for (x, y) in pts:
        if not region.contains(sg.Point(x, y)):
            continue
        if all(math.hypot(x - a, y - b) > 0.95 for a, b in out):
            out.append((x, y))
    return out


def _b01_beaded_rim(shape, t, bead_r=0.42, pitch=0.9, inset=0.27):
    parts = []
    polys = list(shape.geoms) if hasattr(shape, 'geoms') else [shape]
    for g in polys:
        ring = g.buffer(-inset, join_style=1).exterior
        n = max(6, int(ring.length // pitch))
        for i in range(n):
            p = ring.interpolate(ring.length * i / n)
            parts.append(M.sphere(bead_r, 12).scale([1, 1, 0.85]).translate([p.x, p.y, t]))
    return parts


GRAD_PINK_LAV = ('pink', 'blush', 'lavender')


def b01_pave_butterfly(L, span=17.0, style="classic", aspect=1.0, t=1.25, 
                       colors=GRAD_PINK_LAV, body='cups', body_color='white', gap=0.42, divide=True,
                       x=0.0, y=0.0, rot=0.0):
    right, left, info = butterfly_wings2d(span, style, aspect)
    wing_plate, _, _ = butterfly3d(span, style, 'solid', t, 0, 1.8, 1.8, antennae=True, aspect=aspect)
    metal = [wing_plate]
    seats = []
    Rmax = max(math.hypot(px, py) for px, py in right.exterior.coords)
    for wing, side in ((right, 1), (left, -1)):
        # stone field: inside the beaded rim and clear of the body
        body_clear = sg.box(-30, -30, 1.0, 30) if side > 0 else sg.box(-1.0, -30, 30, 30)
        field = wing.difference(body_clear).buffer(-0.55, join_style=1)
        stones, grains = _b01_lattice(field, 1.5, gap)
        stones = _b01_topup(field, stones, 1.5, gap)
        rs = [math.hypot(sx, sy) for sx, sy, _ in stones]
        r0, r1 = min(rs), max(rs)
        for (sx, sy, d), rr in zip(stones, rs):
            u = (rr - r0) / max(1e-6, r1 - r0)  # 0 at the body -> 1 at the wing tip
            ci = min(len(colors) - 1, int(u * len(colors)))
            seats.append(dict(kind='flush', d=d, pos=(sx, sy, t - 0.12), color=colors[ci]))
        for (gx, gy) in grains:
            metal.append(M.sphere(0.37, 12).translate([gx, gy, t - 0.06]))
        metal += _b01_beaded_rim(wing.difference(body_clear.buffer(-0.4)), t)
    if body == 'cups':
        bl = span * 0.62
        for yy, d in ((bl * 0.12, 1.8), (-bl * 0.1, 1.8), (-bl * 0.3, 1.5)):
            seats.append(dict(kind='cup', d=d, pos=(0, yy, t * 0.7 + 0.75), color=body_color))
    elif body == 'marquise':
        # 5x2.5 marquise down the body; a solid spine under it carries the prong head
        bl = span * 0.62
        metal.append(plate(sg.box(-1.0, -bl * 0.42, 1.0, bl * 0.2).buffer(0.3), t))
        seats.append(dict(kind='prong', shape='marquise', d=(5, 2.5), pos=(0, -bl * 0.12, t + fz(2.5) - 0.3),
                          rot=90, color=body_color))
    L.put(union(metal), seats, x=x, y=y, rot=rot)
    return L, len([s for s in seats if s['kind'] == 'flush'])


@design('b01-pave-blush-butterfly', 'Pave Blush Butterfly', 'ring',
        'Butterfly with wings paved edge to edge in tiny rounds shading pink to blush to lavender, '
        'beaded rims, three white stones down the body, slim band.')
def build_b01_pave_blush_butterfly(size=6.0):
    p = new_ring('b01-pave-blush-butterfly', size, 'slim', w_top=2.6, t_top=1.7)
    L = Layout()
    b01_pave_butterfly(L, span=19.0, style="classic", aspect=1.15)
    L.apply(p, chain(lift(7), Wrap(p.Rtop - 0.35)))
    return p


@design('b01-pave-heart-wing-butterfly', 'Pave Heart-wing Butterfly', 'ring',
        'Heart-shaped wings paved in tiny rounds shading lavender at the body to pink at the tips, '
        'beaded rims, a white marquise body, split shank.')
def build_b01_pave_heart_wing_butterfly(size=6.0):
    p = new_ring('b01-pave-heart-wing-butterfly', size, 'split', gap_top=3.6)
    L = Layout()
    b01_pave_butterfly(L, span=19.0, style='heart', aspect=1.0, colors=('lavender', 'blush', 'pink'),
                       body='marquise', body_color='white')
    L.apply(p, chain(lift(8), Wrap(p.Rtop - 0.35)))
    return p
