"""a09 refine: rounder rosebuds (two petal tiers cupping a bud with a carved spiral, so they read as roses
rather than faceted blobs: a coiled 1 mm wire rising to the centre); the leaves lie flat between the buds, angled like a garland, instead of
standing up sideways as fins; slightly lower profile for an all-round band."""
from designs import *
import math
import numpy as np


def a09_rosebud(i):
    """rolled rose: a 1 mm wire coiled into a rising spiral (centre highest) on a ring of low outer petals."""
    m, _ = flower3d([dict(n=5, L=2.3, W=2.4, tilt=12, rot=i * 17, cup=0.3, cross=0.45, shape=dict(a=0.45, b=0.2), t=1.0, groove=False)])
    pts = []
    turns = 1.75
    for k in range(70):
        u = k / 69
        a = u * 2 * math.pi * turns + i
        r = 0.25 + 1.45 * u
        pts.append([r * math.cos(a), r * math.sin(a), 1.75 - 0.95 * u])
    coil = capsule_chain(pts, 0.5, 10)
    core = M.cylinder(1.6, 1.25, 0.9, 32).translate([0, 0, 0.2])
    return union([m, core, coil]), []


def a09_leaves(i):
    """between buds: a pair of blunt little leaves (own outline, rounder tip than leaf3d) on a granule."""
    parts = [M.sphere(0.6, 16).translate([0, 0, 0.35])]
    out = petal_outline(2.0, 1.5, a=0.6, b=0.5, base=-0.4)
    lf = plate(out, 1.0, refine=None).translate([0, 0, -0.1])
    for sgn in (-1, 1):
        parts.append(lf.rotate([0, 0, 90 * sgn + (35 if i % 4 == 1 else -35) * sgn]).translate([0, 0.5 * sgn, -0.15]))
    return union(parts), []


@design('rosebud-eternity', 'Rosebud Eternity', blurb='Carved rosebuds all the way round, with little leaves peeking out between them.')
def build_rosebud_eternity(size=6.0):
    return flower_band('rosebud-eternity', size, 24, a09_rosebud, alt_fn=a09_leaves,
                       sk=dict(w_bot=1.8, w_top=1.8, t_bot=1.3, t_top=1.3))
