"""b02: halo flower rings.

A centre oval / round in a raised prong head, a collar of small rounds in merged bezel cups (the halo),
and stone petals (pears / marquises) around the halo so the whole reads as a flower.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


def _b02_ray_hit(poly, a):
    """furthest point where a ray from the origin at angle a (rad) crosses poly's outline."""
    R = 60.0
    ray = sg.LineString([(0, 0), (R * math.cos(a), R * math.sin(a))])
    q = ray.intersection(poly.exterior)
    if q.geom_type != 'Point':
        q = max(q.geoms, key=lambda g: g.distance(sg.Point(0, 0)))
    return q.x, q.y


def _b02_halo_points(outline, offset, d, gap):
    """evenly spaced stone centres along outline offset outward by `offset`, pitch >= d + gap."""
    path = outline.buffer(offset, join_style=1, resolution=48).exterior
    n = int(path.length // (d + gap))
    pts = []
    for i in range(n):
        p = path.interpolate(path.length * i / n)
        pts.append((p.x, p.y))
    return pts


def _b02_path_points(poly, n, phase=0.0):
    """n points evenly spaced by arc length on poly's outline; returns (x, y, outward angle deg).
    phase (0..1 of one pitch) shifts the start; the start sits on the +y axis for symmetry."""
    ring = poly.exterior
    # start at the topmost crossing of the +y axis
    s0 = ring.project(sg.Point(*_b02_ray_hit(poly, math.pi / 2)))
    out = []
    for i in range(n):
        s = (s0 + ring.length * (i + phase) / n) % ring.length
        p = ring.interpolate(s)
        q1 = ring.interpolate((s + 0.3) % ring.length)
        q0 = ring.interpolate((s - 0.3) % ring.length)
        tx, ty = q1.x - q0.x, q1.y - q0.y
        nx, ny = ty, -tx  # outward for a CCW ring
        if nx * p.x + ny * p.y < 0:
            nx, ny = -nx, -ny
        out.append((p.x, p.y, math.degrees(math.atan2(ny, nx))))
    return out


def halo_flower(L, center, halo_d, petals, accents=None, plate_t=1.0, halo_color='white',
                halo_gap=0.85, halo_pitch_gap=0.6, petal_gap=0.85, collar=0.3, center_lift=0.0, phase=0.0):
    """center=(shape, l, w, color, rot) ('round' uses l as d).
    petals = (shape, l, w, [colors], n): n stone petals spaced evenly round the halo, tips toward the centre.
    accents = (d, [colors], extra): one small round in each gap between petals, `extra` mm beyond the petal centres."""
    csh, cl, cw, ccol, crot = center
    if csh == 'round':
        outline = sg.Point(0, 0).buffer(cl / 2, 64)
    else:
        outline = sa.rotate(fancy_outline(csh, cl, cw), crot, origin=(0, 0))
    cm = min(cl, cw)
    seats = []
    discs = []
    # --- halo: merged bezels on a raised collar
    hoff = halo_d / 2 + halo_gap
    hz = plate_t + collar + 0.43 * halo_d + 0.35
    for (x, y) in _b02_halo_points(outline, hoff, halo_d, halo_pitch_gap):
        seats.append(dict(kind='bezel', d=halo_d, pos=(x, y, hz), color=halo_color))
    collar_shape = outline.buffer(hoff + halo_d * 0.45, join_style=1).difference(outline.buffer(hoff - halo_d * 0.45, join_style=1))
    metal = [plate(collar_shape, plate_t + collar, 0.0, refine=None)]
    # --- centre stone, raised above the halo
    cz = plate_t + fz(cm) + center_lift
    if csh == 'round':
        seats.append(dict(kind='prong6' if cl >= 5 else 'prong4', d=cl, pos=(0, 0, cz), color=ccol))
        postr = 0.32 * cl + 0.6
    else:
        seats.append(dict(kind='prong', shape=csh, d=(cl, cw), pos=(0, 0, cz), rot=crot, color=ccol))
        postr = 0.45 * cm + 0.4
    metal.append(M.cylinder(center_lift + 0.9, postr + 0.3, postr, 40).translate([0, 0, plate_t - 0.1]))
    hole = outline.buffer(hoff - halo_d * 0.4, join_style=1)
    spokes = []
    for k in range(4):  # spokes from the centre post to the collar
        a = math.radians(45 + 90 * k)
        spokes.append(sg.LineString([(0, 0), _b02_ray_hit(outline.buffer(hoff, join_style=1), a)]).buffer(0.6))
    # --- petals round the halo: each (shape, l, w, color), spaced evenly by arc length, tips toward the centre
    hedge = hoff + halo_d / 2 + petal_gap
    path = outline.buffer(hedge, join_style=1, resolution=48)
    discs.append(outline.buffer(hedge + 0.25, join_style=1).difference(hole))
    n = len(petals)
    for (psh, pl, pw, pcol), (hx, hy, ang) in zip(petals, _b02_path_points(path, n, phase)):
        x, y = hx + pl / 2 * math.cos(math.radians(ang)), hy + pl / 2 * math.sin(math.radians(ang))
        rot = ang + 180 if psh in ('pear', 'heart') else ang
        seats.append(dict(kind='prong', shape=psh, d=(pl, pw), pos=(x, y, plate_t + fz(min(pl, pw))), rot=rot, color=pcol))
        discs.append(sa.translate(sa.rotate(sa.scale(fancy_outline(psh, pl, pw), 0.5, 0.5, origin=(0, 0)), rot,
                                            origin=(0, 0)), x, y).buffer(0.5))
        discs.append(sg.LineString([(hx, hy), (x, y)]).buffer(0.7))
    pl = max(p_[1] for p_ in petals)
    # --- accents in the gaps between petals
    if accents:
        d, acols, extra = accents
        apath = outline.buffer(hedge + pl / 2 + extra, join_style=1, resolution=48)
        for i, (x, y, ang) in enumerate(_b02_path_points(apath, n, phase + 0.5)):
            seats.append(dict(kind='bezel', d=d, pos=(x, y, plate_t + 0.43 * d + 0.35), color=acols[i % len(acols)]))
            discs.append(sg.Point(x, y).buffer(d / 2 + 0.45))
            discs.append(sg.LineString([(0.6 * x, 0.6 * y), (x, y)]).buffer(0.55))
    base = so.unary_union(discs).buffer(0.4, join_style=1).buffer(-0.4, join_style=1).difference(hole).union(so.unary_union(spokes))
    metal.append(plate(base, plate_t, refine=None))
    L.put(union(metal), seats)
    return L


def _oval_bloom(L):
    # pink oval along the finger, white halo; pears across the finger, marquises at the ends
    P, Mq = ('pear', 5, 3), ('marquise', 4, 2)
    petals = [Mq + ('white',), P + ('blush',), P + ('white',), P + ('blush',),
              Mq + ('white',), P + ('blush',), P + ('white',), P + ('blush',)]
    return halo_flower(L, ('oval', 7, 5, 'pink', 90), 1.5, petals)


mk_fancy('b02-blush-oval-halo-bloom', 'Blush Oval Halo Bloom', 'split', _oval_bloom, dict(gap_top=4.5),
         'Pink 7x5 oval in a halo of white 1.5 mm rounds, framed by six pear petals (blush and white) and two white marquises.')


def _round_star(L):
    petals = [('marquise', 5, 2.5, 'lavender' if i % 2 == 0 else 'pink') for i in range(10)]
    return halo_flower(L, ('round', 6, 6, 'aqua', 0), 1.5, petals, phase=0.5, halo_pitch_gap=0.75)


mk_fancy('b02-pastel-halo-starflower', 'Pastel Halo Starflower', 'taper', _round_star, dict(w_top=3.2, t_top=1.9),
         'Aqua 6 mm round in a white halo, ringed by ten marquise petals alternating lavender and pink.')
