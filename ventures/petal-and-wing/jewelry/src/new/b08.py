"""b08: stone-flower bands.

Little flowers whose petals are small fancy-cut stones (marquise 4x2 / pear 5x3) around a round
centre that sits a step higher on its own post, the petal tips tucked under it.  Flowers ride a
low scalloped plate on a slim band; tiny round accents fill the gaps between flowers.
(1) all-white bridal half-eternity, (2) rainbow-pastel band.
"""
from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

_PT = 0.95  # base plate thickness (casting minimum)


def _b08_head(name, L, W, pr=None):
    """jlib.fancy_head with the gallery rail dropped and widened (same fix as b06's pear head): the stock rail
    sits where the seat cutter's cone shaves it to a knife edge (~5% thin surface on these small heads)."""
    import jlib
    poly = fancy_outline(name, L, W, 64)
    m = min(L, W)
    pr = max(0.5, 0.085 * m) if pr is None else pr
    base_z = -(0.43 * m + 0.6)
    top_z = 0.12 * m + 0.3
    parts = []
    for q in jlib._prong_points(name, poly, L, W):
        nrm = q / (np.linalg.norm(q) + 1e-9)
        top = q + nrm * (pr - 0.22)
        bot = q * 0.45
        knee = M.sphere(pr, 14).translate([top[0], top[1], -0.25 * m])
        parts.append(M.batch_hull([M.sphere(pr, 14).translate([bot[0], bot[1], base_z]), knee]))
        parts.append(M.batch_hull([knee, M.sphere(pr, 14).translate([top[0], top[1], top_z])]))
    gal = sa.scale(poly, 0.75, 0.75, origin=(0, 0))
    parts.append(plate(gal.difference(gal.buffer(-1.0)) if not gal.buffer(-1.0).is_empty else gal, 0.7,
                       -0.3 * m - 1.15, refine=None))
    parts.append(plate(sa.scale(poly, 0.45, 0.45, origin=(0, 0)).buffer(pr), 2.4, base_z - 1.8, refine=None))
    return union(parts)


class B08Piece(Piece):
    """Piece whose prong-set fancy stones use _b08_head (both variants); everything else as jlib."""

    def build(self, gems=True):
        import jlib
        metal = union(self.metal)
        cuts, stones, adds = list(self.cutters), [], []
        for s in self.seats:
            fancy = s.shape_name in ('pear', 'marquise') and s.kind != 'bezel'
            if gems:
                add, cut, stone = seat_parts(s)
                if fancy:
                    add = _b08_head(s.shape_name, *s.d).transform(s.frame)
                if add is not None:
                    adds.append(add)
                cuts.append(cut)
                stones.append((stone, s))
            else:
                if fancy:
                    adds.append(fancy_bead(jlib.Seat('bezel', s.d, s.frame, s.color, s.bead, s.shape_name)))
                    adds.append(_b08_head(s.shape_name, *s.d).transform(s.frame))
                else:
                    adds.append(bead_parts(s))
        metal = union([metal] + adds)
        if cuts:
            metal = metal - union(cuts)
        if self.finger_cut is not None:
            metal = metal - self.finger_cut
        metal, self.bridges = bridge_components(metal)
        return metal, stones


def _b08_ring(name, size, shank, **sk):
    Ri = us_size_to_inner_d(size) / 2
    p = B08Piece(name, 'ring', size)
    s, Rtop = make_shank(shank, Ri, **sk)
    p.add(s)
    p.finger_cut = finger_cylinder(Ri)
    p.Ri, p.Rtop = Ri, Rtop
    return p


def _b08_flower(shape, n, pl, pw, r, colors, dc, cc, rot0=0.0, lift_c=1.0, plate_t=_PT):
    """one stone flower in its local frame. returns (metal, seats, footprint polygon)."""
    m = min(pl, pw)
    zg = plate_t + fz(m) - 0.25          # petal girdle height
    seats, discs, outl = [], [], []
    for i in range(n):
        a = rot0 + 360.0 * i / n
        x, y = r * math.cos(math.radians(a)), r * math.sin(math.radians(a))
        rot = a + 180 if shape in ('pear', 'heart') else a
        seats.append(dict(kind='prong', shape=shape, d=(pl, pw), pos=(x, y, zg), rot=rot,
                          color=colors[i % len(colors)]))
        o = sa.translate(sa.rotate(fancy_outline(shape, pl, pw), rot, origin=(0, 0)), x, y)
        outl.append(o)
        discs.append(sa.translate(sa.rotate(sa.scale(fancy_outline(shape, pl, pw), 0.5, 0.5, origin=(0, 0)), rot,
                                            origin=(0, 0)), x, y).buffer(0.45))
    zc = zg + lift_c
    seats.append(dict(kind='prong4', d=dc, pos=(0, 0, zc), color=cc))
    discs.append(sg.Point(0, 0).buffer(dc * 0.5 + 0.5))
    base = so.unary_union(discs).buffer(0.35).buffer(-0.35)
    metal = plate(base, plate_t, refine=None)
    # centre post: raises the round above the petal tips
    post = M.cylinder(zc - 0.43 * dc - 0.1, 0.95, 0.6, 32).translate([0, 0, plate_t - 0.1])
    metal = union([metal, post])
    return metal, seats, so.unary_union(outl), base


def _b08_gap_check(seats):
    """smallest girdle-to-girdle gap between stones at about the same height (debug aid)."""
    polys = []
    for s in seats:
        if s.get('shape'):
            g = sa.rotate(fancy_outline(s['shape'], *s['d']), s.get('rot', 0), origin=(0, 0))
        else:
            g = sg.Point(0, 0).buffer(s['d'] / 2)
        polys.append((sa.translate(g, s['pos'][0], s['pos'][1]), s['pos'][2]))
    best = 9
    for i in range(len(polys)):
        for j in range(i + 1, len(polys)):
            if abs(polys[i][1] - polys[j][1]) < 0.6:
                best = min(best, polys[i][0].distance(polys[j][0]))
    return best


def _b08_band(slug, size, flowers, accents, sk):
    """flowers: list of (x, y, kwargs for _b08_flower); accents: list of (x, y, d, color)."""
    p = _b08_ring(slug, size, 'slim', **sk)
    L = Layout()
    allseats = []
    bases = []
    for (x, y, kw) in flowers:
        mtl, s, _, base = _b08_flower(**kw)
        L.put(mtl, s, x=x, y=y)
        bases.append(sa.translate(base, x, y))
        allseats += [dict(q, pos=(q['pos'][0] + x, q['pos'][1] + y, q['pos'][2])) for q in s]
    for (x, y, d, col) in accents:
        z = _PT + fz(d) - 0.25
        disc = sg.Point(x, y).buffer(d * 0.5 + 0.35)
        bases.append(disc)
        L.put(plate(disc, _PT, refine=None), [dict(kind='prong4', d=d, pos=(x, y, z), color=col)])
        allseats.append(dict(kind='prong4', d=d, pos=(x, y, z), color=col))
    # thin connecting ribbon under everything so the plates read as one lace strip
    xs = [f[0] for f in flowers]
    if len(xs) > 1:
        L.put(plate(sg.box(min(xs), -0.7, max(xs), 0.7), _PT * 0.99, refine=None))
    p._b08_gap = _b08_gap_check(allseats)
    L.apply(p, Wrap(p.Rtop - 0.35), refine=0.5)
    return p


# ================================================================== (1) bridal, all white

@design('b08-bridal-marquise-daisy-band', 'Bridal Marquise Daisy Band', 'ring',
        'Half-eternity of three white flowers, each five 4x2 marquise petals round a raised 2 mm centre, '
        'with tiny white rounds tucked between and trailing off the ends.')
def build_b08_bridal_marquise_daisy_band(size=6.0):
    W = ['white']
    fl = []
    pitch = 9.4
    for k in (-1, 0, 1):
        fl.append((k * pitch, 0.0, dict(shape='marquise', n=5, pl=4, pw=2, r=2.7, colors=W, dc=2.0, cc='white',
                                        rot0=90 if k == 0 else -90)))
    acc = []
    for sx in (-1, 1):
        acc += [(sx * pitch * 0.5, 2.9, 1.8, 'white'), (sx * pitch * 0.5, -2.9, 1.8, 'white')]
        acc += [(sx * (pitch + 5.75), 0.0, 1.8, 'white')]
    p = _b08_band('b08-bridal-marquise-daisy-band', size, fl, acc, dict(w_bot=1.8, w_top=2.6, t_bot=1.4, t_top=1.5))
    return p


# ================================================================== (2) rainbow pastel

@design('b08-rainbow-marquise-posy-band', 'Rainbow Posy Band', 'ring',
        'Half-eternity of five four-petal flowers of 4x2 marquise stones, each flower its own pastel '
        '(pink, peach, yellow, mint, aqua) round a raised white centre, tiny lavender rounds between them.')
def build_b08_rainbow_marquise_posy_band(size=6.0):
    cols = ['pink', 'peach', 'yellow', 'mint', 'aqua']
    pitch = _B08_PITCH
    fl = [((k - 2) * pitch, 0.0, dict(shape='marquise', n=4, pl=4, pw=2, r=2.6, colors=[cols[k]], dc=1.5, cc='white',
                                      rot0=45, lift_c=0.9)) for k in range(5)]
    acc = [((k - 1.5) * pitch, 0.0, 1.5, 'lavender') for k in range(4)]
    return _b08_band('b08-rainbow-marquise-posy-band', size, fl, acc, dict(w_bot=1.7, w_top=2.4, t_bot=1.3, t_top=1.45))


_B08_PITCH = 7.0
