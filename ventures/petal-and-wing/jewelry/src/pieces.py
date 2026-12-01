"""Matching-set framework: one motif, every piece type, proportional sizes.

A set is ~6 rings, 2-3 bracelets, 1-2 necklaces, 2 pairs of earrings, an anklet and a tiara,
all built from the same motif functions. Every builder takes `layout(L)`, a function that places
motif parts and stone seats in the flat local frame (x across, y along, z up; base at z=0), exactly
like the rings in designs.py, and turns it into a finished, castable piece.

Default sizes (customisable per order): rings US 6 (also built at 5.5 and 6.5), wrist 6.5 in,
ankle 7.5 in, necklaces 16 and 18 in, tiara on an adult head (front arc radius 78 mm).
Chains, ear posts/wires, clasps and tiara bands are stock sterling findings listed in each piece's
bill of materials (BOM), not cast: that is how casting houses and jewellers make these pieces.
"""
import math
import numpy as np
from designs import *  # noqa: F401,F403  (Layout, Wrap, new_ring, new_cuff, cuff_wrap, lift, chain, motifs...)
import designs

IN = 25.4
SIZES = dict(ring_us=[5.5, 6.0, 6.5], ring_default=6.0, wrist_mm=6.5 * IN, ankle_mm=7.5 * IN,
             neck_in=[16, 18], head_front_r=78.0, bangle_inner_d=64.0)

PIECE_TYPES = ('ring', 'bracelet', 'necklace', 'earrings', 'anklet', 'tiara')


# ------------------------------------------------------------------ registry

def set_piece(slug, title, ptype, set_id, blurb='', bom=None, qty=1):
    """Register a set piece. `bom` = list of dict(item=<costs.json findings key>, qty=n, note=..).
    `qty` = how many castings of this STL the piece needs (2 for a pair of earrings)."""
    assert ptype in PIECE_TYPES, ptype

    def deco(fn):
        designs.REG.append(dict(slug=slug, title=title, kind=ptype, fn=fn, blurb=blurb, set=set_id,
                                bom=list(bom or []), cast_qty=qty))
        return fn
    return deco


# ------------------------------------------------------------------ helpers

def ellipse_axes_for_perimeter(P, ratio=1.22):
    """semi-axes (a, b) with a/b = ratio whose perimeter is P (Ramanujan)."""
    def per(b):
        a = ratio * b
        h = ((a - b) / (a + b)) ** 2
        return math.pi * (a + b) * (1 + 3 * h / (10 + math.sqrt(4 - 3 * h)))
    lo, hi = 5.0, 100.0
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if per(mid) < P else (lo, mid)
    return ratio * lo, lo


def jump_loop(x, y, z=0.5, r_major=1.1, r_minor=0.45, axis='z'):
    """A closed cast loop (ID 2*(r_major - r_minor)) for a jump ring, chain or ear wire."""
    ring = CS([superellipse(r_major, 0, r_minor, r_minor, 2, 16)]).revolve(40)
    if axis == 'x':
        ring = ring.rotate([0, 90, 0])
    elif axis == 'y':
        ring = ring.rotate([90, 0, 0])
    return ring.translate([x, y, z])


def flat_piece(name, kind, layout, extra=None, plate_hint=None):
    """Pendant / earring / station: the motif stays flat (z up = front). Returns (piece, L)."""
    p = Piece(name, kind, None)
    L = Layout()
    layout(L)
    if extra:
        for m in extra:
            L.put(m)
    L.apply(p, lambda P: np.asarray(P, float), refine=None)
    return p


def motif_bounds(layout):
    """x/y extent of a layout's metal (to place loops and bails)."""
    L = Layout()
    layout(L)
    bb = union(L.parts).bounding_box()
    return bb  # (xmin, ymin, zmin, xmax, ymax, zmax)


# ------------------------------------------------------------------ piece builders

def ring(name, layout, size=6.0, shank='taper', dihedral=0.0, **sk):
    p = new_ring(name, size, shank, **sk)
    L = Layout()
    layout(L)
    f = Wrap(p.Rtop - 0.35)
    if dihedral:
        f = chain(lift(dihedral), f)
    L.apply(p, f)
    return p


def cuff(name, layout, wrist_mm=None, w=4.0, t=1.7, taper=0.3, gap=27.0, lifted=0.0):
    """Open cuff sized to the wrist: inner ellipse perimeter = wrist + 12 mm ease (gap included)."""
    wrist_mm = wrist_mm or SIZES['wrist_mm']
    ax, az = ellipse_axes_for_perimeter(wrist_mm + 12.0)
    p = new_cuff(name, ax=ax, az=az, gap=gap, w=w, t=t, taper=taper)
    L = Layout()
    layout(L)
    f = cuff_wrap(p)
    if lifted:
        f = chain(lift(lifted), f)
    L.apply(p, f)
    return p


def bangle(name, layout, inner_d=None, w=3.0, t=1.6):
    """Closed bangle: must pass over the hand, so its size follows the hand, not the wrist."""
    inner_d = inner_d or SIZES['bangle_inner_d']
    Ri = inner_d / 2
    p = Piece(name, 'bracelet', None)
    p.add(shank_tapered(Ri, w, w, t, t, n=720))
    L = Layout()
    layout(L)
    L.apply(p, Wrap(Ri + t - 0.35))
    return p


def station(name, kind, layout, loop_dx=None, loop_r=1.1):
    """A cast station/charm with a loop at each side (x), for a stock chain: anklets, chain bracelets,
    station necklaces. The chain attaches with jump rings through the loops."""
    bb = motif_bounds(layout)
    dx = loop_dx if loop_dx is not None else max(abs(bb[0]), abs(bb[3])) + loop_r - 0.2
    loops = [jump_loop(-dx, 0, 0.5, loop_r), jump_loop(dx, 0, 0.5, loop_r),
             capsule_chain([[-dx + loop_r * 0.6, 0, 0.5], [dx - loop_r * 0.6, 0, 0.5]], 0.45, 10)]
    return flat_piece(name, kind, layout, loops)


def pendant(name, layout, bail_r=1.6):
    """Necklace pendant: motif + a bail at the top (+y) that the chain threads through (hole along x)."""
    bb = motif_bounds(layout)
    top = bb[4]
    # bail: a loop standing up off the back-top edge, its hole running along x so the chain threads through
    bail = CS([superellipse(bail_r, 0, 0.55, 0.55, 2, 16)]).revolve(40).rotate([0, 90, 0]) \
        .translate([0, top + bail_r - 0.35, bail_r * 0.55])
    stem = capsule_chain([[0, top - 1.2, 0.6], [0, top + 0.2, 0.6]], 0.6, 10)
    return flat_piece(name, 'necklace', layout, [bail, stem])


def earring(name, layout, style='stud'):
    """One earring (cast twice for the pair). stud: a solder pad on the back for a stock sterling post
    + back; drop: a loop at the top for a stock ear wire."""
    bb = motif_bounds(layout)
    if style == 'stud':
        cx, cy = (bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2
        pad = M.cylinder(0.9, 1.3, 1.3, 32).translate([cx, cy, -0.6])
        return flat_piece(name, 'earrings', layout, [pad])
    top = bb[4]
    return flat_piece(name, 'earrings', layout, [jump_loop(0, top + 0.9, 0.5, 1.05, 0.45),
                                                 capsule_chain([[0, top - 1.0, 0.5], [0, top + 0.2, 0.5]], 0.5, 10)])


class HeadArc:
    """Tiara frame: local x along the front of the head, y up, z outward (thickness)."""

    def __init__(self, R):
        self.R = R

    def __call__(self, P):
        P = np.asarray(P, float)
        a = P[:, 0] / self.R
        r = self.R + P[:, 2]
        # front of the tiara faces -Y; keeps the mapping right-handed (no inside-out solids)
        return np.stack([r * np.sin(a), -(r * np.cos(a) - self.R), P[:, 1]], 1)


def tiara(name, layout, span=130.0, rail_w=2.4, loops_every=22.0):
    """Tiara front on the curve of the head. layout places motifs with y = height above the bottom rail
    (rail at y in [0, rail_w]); loops under the rail let it be wired to a stock tiara band or comb."""
    p = Piece(name, 'tiara', None)
    L = Layout()
    xs = np.linspace(-span / 2, span / 2, 300)
    rail = plate(sg.Polygon(list(zip(xs, np.zeros_like(xs))) + list(zip(xs[::-1], np.full_like(xs, rail_w)))), 1.4, refine=None)
    L.put(rail)
    n = max(3, int(span / loops_every) + 1)
    for x in np.linspace(-span / 2 + 4, span / 2 - 4, n):
        L.put(CS([superellipse(1.1, 0, 0.45, 0.45, 2, 16)]).revolve(32).translate([x, -0.6, 0.7]))
    layout(L)
    L.apply(p, HeadArc(SIZES['head_front_r']), refine=0.6)
    return p


# Standard BOM snippets (keys priced in costs.json -> findings)
BOM = dict(
    stud=[dict(item='ear_post_and_back_pair', qty=1)],
    drop=[dict(item='ear_wire_pair', qty=1), dict(item='jump_ring', qty=2)],
    necklace16=[dict(item='chain_16in', qty=1), dict(item='jump_ring', qty=1)],
    necklace18=[dict(item='chain_18in', qty=1), dict(item='jump_ring', qty=1)],
    anklet=[dict(item='chain_anklet_9in', qty=1), dict(item='jump_ring', qty=2)],
    chain_bracelet=[dict(item='chain_bracelet_7in', qty=1), dict(item='jump_ring', qty=2)],
    tiara=[dict(item='tiara_band', qty=1), dict(item='wire_wrap', qty=1)],
)


# ------------------------------------------------------------------ small motifs that cast cleanly

SOFT_HEART = dict(a=0.55, b=0.3, notch=0.5)


def floret(d_center=None, kind='bezel', color='pink', petals=5, L=3.0, W=2.7, shape=None, t=0.95, bead=None):
    """Flat blossom for small sizes (petals under ~3.5 mm). Tilted, cupped petals overlap in thin
    wedges at these sizes (thin-metal check 5-14%); flat, uncupped petals read the same at arm's
    length and cast cleanly (0.3-2.5%). Returns (metal, seats) like blossom()."""
    shape = shape or (ROUND if L < 2.8 else SOFT_HEART)
    layers = [dict(n=petals, L=L, W=W, t=t, tilt=0, cup=0.0, cross=0.05, shape=shape, groove=False)]
    center = None
    if d_center:
        center = dict(d=d_center, kind=kind, color=color, bead=bead, z=0.45 + 0.43 * d_center)
    m, seats = flower3d(layers, center)
    if not d_center:
        m = union([m, M.sphere(0.75, 16).scale([1, 1, 0.7]).translate([0, 0, t + 0.1])])
    return m, seats
