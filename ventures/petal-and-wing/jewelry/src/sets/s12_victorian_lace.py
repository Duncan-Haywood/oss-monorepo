"""Set s12, "Victorian Lace": milgrain-collared medallions and filigree scrolls.

Theme: a Victorian lace medallion. A centre stone (oval or octagon at the large sizes, round at the small)
sits in a flat collar ringed with a halo of tiny white stones and edged in milgrain beads; filigree
C-scrolls with ball ends curl out from the collar as lyres. Palette: blush and champagne with white.
One medallion at a ladder of scales, so every piece reads as the same lace:
  XL  8x6 centre (oval or octagon), halo of 1.5 mm white  (statement ring, pendant, tiara centre)
  L   6x4 centre (oval or octagon), halo of 1.5 mm white  (cocktail, toi et moi, cuff, drops)
  M   3 mm round in prongs, halo of 1.5 mm white          (studs, stations, cluster sides)
  S   2 mm round bead-set in a milgrain collar            (stacker, half-eternity, bangle)
Filigree: flat 2D lattice (every bar >= 0.9 mm, small holes filled) with a half-round wire laid on top,
adapted from new/b14.py.
"""
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so
from pieces import *  # noqa: F401,F403

SET = 's12'
THEME = 'Victorian Lace'
BAR = 0.9          # filigree bar width
TL = 0.75          # flat lattice thickness (wire on top brings it to ~1.2 mm)
CT = 1.0           # medallion collar thickness
# size -> (centre stone dims, halo stone d or None)
MED = dict(XL=((8, 6), 1.5), L=((6, 4), 1.5), M=(3.0, 1.5), S=(2.0, None))


# ------------------------------------------------------------------ filigree primitives (after b14)

def s12_spiral(c, r0, r1, a0, sweep, n=None):
    n = n or max(8, int(abs(sweep) / 12))
    out = []
    for i in range(n + 1):
        u = i / n
        r = r0 * (r1 / r0) ** u
        a = math.radians(a0 + sweep * u)
        out.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a)))
    return out


def s12_mx(pts):
    return [(-x, y) for x, y in pts]


def s12_my(pts):
    return [(x, -y) for x, y in pts]


def s12_lattice(lines, solids=(), bar=BAR, min_hole=0.6):
    geo = [sg.LineString(l).buffer(bar / 2, cap_style=1, join_style=1) for l in lines if len(l) > 1]
    g = so.unary_union(geo + list(solids))
    g = g.buffer(0.32, join_style=1).buffer(-0.32, join_style=1)
    out = []
    for p in getattr(g, 'geoms', [g]):
        keep = [h for h in p.interiors
                if sg.Polygon(h).area >= 0.8 and not sg.Polygon(h).buffer(-min_hole / 2).is_empty]
        out.append(sg.Polygon(p.exterior, keep))
    out.sort(key=lambda p: -p.area)
    return out[0]


def s12_wire(lines, z, r=BAR / 2, ball=0.62):
    parts = []
    for l in lines:
        parts.append(capsule_chain([(x, y, z) for x, y in l], r, 10))
        if ball:
            x, y = l[-1]
            parts.append(M.sphere(ball, 14).translate([x, y, z]))
    return union(parts)


def s12_milgrain(line, z, r=0.4, pitch=0.95):
    n = max(6, int(line.length / pitch))
    return union([M.sphere(r, 10).translate([p.x, p.y, z])
                  for p in (line.interpolate(i / n, normalized=True) for i in range(n))])


def s12_filigree(lines, solids=(), cut=None, z=TL):
    """lattice plate + wire overlay. Returns metal."""
    lat = s12_lattice(lines, solids)
    if cut is not None:
        lat = lat.difference(cut)
        if lat.geom_type == 'MultiPolygon':
            lat = max(lat.geoms, key=lambda g: g.area)
    return union([plate(lat, z, refine=None), s12_wire(lines, z)])


# ------------------------------------------------------------------ the medallion

def s12_medallion(size='M', color='blush', shape='oval', rot=90):
    """Centre stone in a milgrain-edged collar with a halo of white 1.5 mm stones. Returns
    (metal, seats, outline polygon of the collar). Long axis of fancy stones along local y (rot=90)."""
    d, hd = MED[size]
    seats, parts = [], []
    if isinstance(d, tuple):
        out = sa.rotate(fancy_outline(shape, d[0], d[1]), rot, origin=(0, 0))
        m = min(d)
        seats.append(dict(kind='prong', shape=shape, d=d, pos=(0, 0, CT + fz(m) - 0.55), rot=rot, color=color))
    else:
        out = sg.Point(0, 0).buffer(d / 2, 64)
        if d >= 2.3:
            seats.append(dict(kind='prong4', d=d, pos=(0, 0, CT + fz(d) - 0.3), color=color, rot=45))
        else:
            seats.append(dict(kind='bezel', d=d, pos=(0, 0, CT + 0.12), color=color))
    if hd:
        ring_ = out.buffer(hd / 2 + 0.45, 32).exterior
        n = int(ring_.length / (hd + 0.85))
        pts = [ring_.interpolate((i + 0.5) / n, normalized=True) for i in range(n)]
        collar = so.unary_union([out.buffer(0.6)] + [q.buffer(hd / 2 + 0.72, 32) for q in pts]).buffer(-0.3).buffer(0.3)
        for q in pts:
            seats.append(dict(kind='bezel', d=hd, pos=(q.x, q.y, CT + 0.12), color='white'))
        for i in range(n):   # granules between the halo stones
            q = ring_.interpolate(i / n, normalized=True)
            parts.append(M.sphere(0.42, 12).translate([q.x, q.y, CT]))
    else:
        collar = out.buffer(1.25, 64)
    parts.append(plate(collar, CT, refine=None))
    parts.append(s12_milgrain(collar.buffer(-0.34).exterior, CT, 0.38, 0.85))
    return union(parts), seats, collar


def s12_lyre(x0, tip_x, R=2.3, tip_d=2.0, curl_r=0.9):
    """right-hand (x>0) lyre of two C-scrolls (mirrored in y) springing from x0 and curling back, a spine to
    the tip and small curls beside it. Returns (centre-lines, tip pad, tip seat)."""
    lines = []
    cx = x0 + R * 0.92
    for f in ((lambda P: P), s12_my):
        lines.append(f(s12_spiral((cx, R * 0.73), R, R * 0.3, 222, -372)))
        lines.append(f(s12_spiral((tip_x - curl_r * 0.95, curl_r * 2.6), curl_r, 0.42, 250, 260)))
    lines.append([(x0 - 0.6, 0.0), (tip_x, 0.0)])
    pad = sg.Point(tip_x, 0).buffer(tip_d / 2 + 0.65, 32) if tip_d else sg.Point(tip_x, 0).buffer(0.9, 24)
    seat = dict(kind='bezel', d=tip_d, pos=(tip_x, 0, TL + 0.1), color='white') if tip_d else None
    return lines, pad, seat


def s12_scrolls(x0, R=1.25):
    """small right-hand C-scroll pair (no stone): a little lyre for the M/S medallions."""
    lines = []
    cx = x0 + R * 0.9
    for f in ((lambda P: P), s12_my):
        lines.append(f(s12_spiral((cx, R * 0.75), R, 0.5, 222, -340)))
    lines.append([(x0 - 0.5, 0.0), (cx + R * 0.6, 0.0)])
    return lines


def put_medallion(L, size='M', x=0.0, y=0.0, color='blush', shape='oval', rot=90, lyres=None, tip_d=2.0, spin=0.0):
    """medallion + optional side ornaments ('lyre' or 'scroll') on both sides (along local x),
    the whole group rotated by `spin` and placed at (x, y)."""
    m, s, collar = s12_medallion(size, color, shape, rot)
    parts, seats = [m], list(s)
    x0 = collar.bounds[2] - 0.5
    if lyres:
        for sgn in (1, -1):
            if lyres == 'lyre':
                R = 2.3 if size in ('XL', 'L') else 1.7
                tip = x0 + (6.6 if size in ('XL', 'L') else 4.8)
                ls, pad, st = s12_lyre(x0, tip, R, tip_d, 0.9 if R > 2 else 0.75)
                solids = [pad, collar.buffer(0.3)]
            else:
                ls = s12_scrolls(x0)
                st, solids = None, [collar.buffer(0.3)]
            if sgn < 0:
                ls = [s12_mx(l) for l in ls]
                solids = [sa.scale(g, -1, 1, origin=(0, 0)) for g in solids]
                if st:
                    st = dict(st, pos=(-st['pos'][0],) + tuple(st['pos'][1:]))
            parts.append(s12_filigree(ls, solids, cut=collar.buffer(-0.2)))
            if st:
                seats.append(st)
    L.put(union(parts), seats, x=x, y=y, rot=spin)
    return collar


# ------------------------------------------------------------------ rings (6)

@set_piece('s12-ring-statement', 'Victorian Lace Statement Ring', 'ring', SET,
           'A blush 8x6 octagon in claws inside a halo of white stones and a milgrain collar, flanked by '
           'filigree lyres of curling C-scrolls with a white stone at each tip.')
def build_s12_ring_statement(size=6.0):
    def lay(L):
        put_medallion(L, 'XL', color='blush', shape='octagon', lyres='lyre')
    return ring('s12-ring-statement', lay, size, 'taper', w_bot=1.8, w_top=2.6, t_top=1.6)
