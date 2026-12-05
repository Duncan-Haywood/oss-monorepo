"""a04 refine: filigree-butterfly -> open wings: 0.9 mm rim, a C-scroll curl in each wing lobe ending in a domed
bead, milgrain beads along the curls, bezel-set stones down the body (2.5 pink, 1.8 + 1.5 white). Openings are
morphologically opened to >= 0.8 mm, wires 0.85 mm."""
from designs import *
import math
import numpy as np


def _a04_scroll(c, r0, r1, a0, sweep, side, n=40):
    """spiral centreline around c from radius r1 (start, angle a0) inward to r0 over `sweep` radians."""
    pts = []
    for u in np.linspace(0, 1, n):
        a = a0 + side * sweep * u
        r = r1 + (r0 - r1) * u
        pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a)))
    return pts


def _a04_lobes(span):
    Lu = span / 2 * 1.02
    up = sa.rotate(petal_outline(Lu, Lu * 0.78, a=0.7, b=0.28, base=-0.6), 28, origin=(0, 0))
    lo = sa.rotate(petal_outline(Lu * 0.72, Lu * 0.62, a=0.6, b=0.35, base=-0.6), -42, origin=(0, 0))
    return up, lo


def _a04_filigree_wing(span, side=1, rim=0.9, wire=0.85, pitch=2.15):
    """rim + one spiral curl per lobe ending in a bead; openings opened to >= 0.9 mm."""
    right, _, info = butterfly_wings2d(span, 'classic', 1.0)
    up, lo = _a04_lobes(span)
    mir = (lambda g: g) if side > 0 else (lambda g: sa.scale(g, -1, 1, origin=(0, 0)))
    wing = mir(right)
    keep = wing.difference(wing.buffer(-rim, join_style=1))
    lines, beads = [], []
    for lobe, turn in ((mir(up), -side), (mir(lo), side)):
        inner = lobe.buffer(-rim)
        c = so.polylabel(inner, 0.05)
        R = inner.exterior.distance(c) + wire / 2   # outer turn merges into the rim
        r_in = 0.95
        sweep = 2 * math.pi * (R - r_in) / pitch
        a0 = math.atan2(-c.y, -c.x)                 # start on the body side of the lobe
        lines.append(_a04_scroll((c.x, c.y), r_in, R, a0, sweep, turn))
        beads.append((c.x, c.y))
        keep = keep.union(sg.Point(c).buffer(0.75, 24))
    for ln in lines:
        keep = keep.union(sg.LineString(ln).buffer(wire / 2, cap_style=1).intersection(wing))
    holes = wing.difference(keep).buffer(-0.4, join_style=1).buffer(0.4, join_style=1)
    keep = wing.difference(holes)
    return keep, beads, lines, info


@design('filigree-butterfly', 'Filigree Butterfly', 'ring',
        'Openwork butterfly: every wing a spiral filigree curl ending in a domed bead, milgrain along the curls, '
        'a pink 2.5 mm stone on the thorax and two white stones down the body, slim band.')
def build_filigree_butterfly(size=6.0):
    p = new_ring('filigree-butterfly', size, 'slim', w_top=2.4)
    span, t = 17.0, 1.0
    L = Layout()
    body, _, binfo = butterfly3d(span, 'classic', 'solid', t, 0, antennae=True)
    right, left, info = butterfly_wings2d(span, 'classic', 1.0)
    cutw = plate(right.union(left).difference(sg.box(-1.05, -20, 1.05, 20)), t + 0.4, -0.2, refine=None)
    L.put(body - cutw)
    for side in (1, -1):
        shp, beads, lines, _ = _a04_filigree_wing(span, side)
        L.put(plate(shp, t, refine=None))
        for (x, y) in beads:
            L.put(M.sphere(0.8, 18).scale([1, 1, 0.75]).translate([x, y, t]))
        for ln in lines:
            ls = sg.LineString(ln)
            k = 1
            while k * 1.0 < ls.length - 1.2:
                q = ls.interpolate(k * 1.0)
                if all(math.hypot(q.x - bx, q.y - by) > 1.6 for bx, by in beads):
                    L.put(M.sphere(0.45, 12).translate([q.x, q.y, t - 0.08]))
                k += 1
    bl = binfo['body_len']
    for y, d, col in ((bl * 0.12, 2.5, 'pink'), (-1.3, 1.8, 'white'), (-3.2, 1.5, 'white')):
        L.seat('bezel', d, 0, y, t * 0.7 + 0.85, col)
    L.apply(p, chain(lift(9), Wrap(p.Rtop - 0.35)))
    return p
