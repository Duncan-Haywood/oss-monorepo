"""Set s24, "Wisteria": hanging racemes of tiny graduated stones on twisting vines.

Theme: a wisteria arbour in May. Every piece is built from one motif, the raceme: a hanging cluster of
florets that is broad and open at the top and narrows to pale closed buds at the tip. Each floret is a
bezel- or bead-set round stone on a scalloped cast backing, with a little cupped standard petal (the
wisteria "banner") rising behind it; the colour runs lavender at the top through blush to white at the
tip, then a metal bud. Racemes hang from a vine of two twisted strands carrying pinnate leaflets and the
odd curling tendril. Everything is one cast solid: racemes are fused to their vine, nothing dangles loose.
Scale ladder (raceme length, top stone, rows):
  XL  ~17 mm, 2.5 mm top stones, 8 rows   (pendant, statement ring, tiara centre, cuff centre)
  L   ~13 mm, 2.0 mm top stones, 6 rows   (drops, cocktail ring, necklace centre)
  M   ~9 mm,  1.8 mm top stones, 5 rows   (bands, bracelet, studs, stations)
  S   ~6 mm,  1.5 mm stones, 3 rows       (eternity, stacker, anklet, tiara ends)
Palette: lavender, blush, white (CZ), with a single aqua-free, all-pastel look.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import math
import numpy as np
import shapely.geometry as sg
import shapely.ops as so
import shapely.affinity as sa
from pieces import *  # noqa: F401,F403

SET = 's24'
THEME = 'Wisteria'

# rows from the top: (stones in row, stone d). Rows alternate pairs and singles, graduating down.
RACEME = dict(
    XL=[(2, 2.5), (3, 1.8), (2, 2.0), (1, 2.0), (2, 1.8), (1, 1.8), (2, 1.5), (1, 1.5), (1, 1.5)],
    L=[(3, 1.8), (2, 2.0), (1, 1.8), (2, 1.5), (1, 1.5), (1, 1.5)],
    M=[(2, 1.8), (1, 1.8), (2, 1.5), (1, 1.5)],
    S=[(2, 1.5), (1, 1.5), (1, 1.5)],
)
# colour per row: open florets lavender at the top, blush, white, then closed metal buds (None) at the tip
FADE = dict(
    XL=['lavender', 'lavender', 'lavender', 'lavender', 'blush', 'blush', 'white', None, None],
    L=['lavender', 'lavender', 'blush', 'white', None, None],
    M=['lavender', 'blush', 'white', None],
    S=['lavender', 'blush', None],
)
T = 0.95          # backing plate
GAP = 0.6        # clear metal between neighbouring settings


def seat_z(d):
    """Girdle height. A bead seat's post reaches 0.43*d + 1.6 mm under the girdle: keep it inside the metal,
    or it pokes out of the back as a thin drilled tube."""
    return max(T + 0.43 * d + 0.3, 0.43 * d + 1.65) if d < 2.3 else T + 0.43 * d + 0.3


def collar(d, zs):
    """Metal round a floret's seat. Bead-set stones (< 2.3 mm) get a cup up to just under the girdle, so the
    wall round the drilled seat is about 0.6 mm rather than the bead post's bare 0.32 mm rim."""
    if d < 2.3:
        return M.cylinder(zs - 0.12, d / 2 + 0.85, d / 2 + 0.62, 32)
    return M.cylinder(T, d / 2 + 0.32, d / 2 + 0.32, 32)


def raceme_motif(size='M', colors=None, banner=True, sway=0.0):
    """One raceme hanging toward -y from its stalk at (0, 0). Returns (metal, seats), flat local frame.
    sway bends the tip sideways (mm at the tip), as real racemes curve."""
    rows = RACEME[size]
    n = len(rows)
    colors = colors or FADE[size]
    pos = []
    y = -(rows[0][1] / 2 + 0.7)
    prev = None
    for i, (k, d) in enumerate(rows):
        pitchx = d + GAP + 0.1
        xs = [(j - (k - 1) / 2) * pitchx for j in range(k)]
        if k == 1 and prev is not None and len(prev[1]) == 1:
            xs = [0.3 * (1 if i % 2 else -1)]
        if prev is not None:
            pd, pxs = prev
            need = (d + pd) / 2 + GAP
            pitch = 0.6 * need
            for xi in xs:
                for xj in pxs:
                    dx = abs(xi - xj)
                    if dx < need:
                        pitch = max(pitch, math.sqrt(need ** 2 - dx ** 2))
            y -= pitch
        pos.append((i, d, xs, y))
        prev = (d, xs)
    tip_y = y - rows[-1][1] / 2 - 0.9
    span = -tip_y

    def bend(x, yy):
        return x + sway * (yy / tip_y) ** 2
    seats, parts = [], []
    spine = [[0, 0.0, 0.5]]
    for i, d, xs, yy in pos:
        zs = seat_z(d)
        spine.append([bend(0, yy), yy, 0.5])
        for x in xs:
            bx = bend(x, yy)
            if colors[i]:
                seats.append(dict(kind='bezel', d=d, pos=(bx, yy, zs), color=colors[i]))
                parts.append(collar(d, zs).translate([bx, yy, 0]))
            else:  # a closed bud: a plump keel-shaped dome of metal
                parts.append(M.sphere(d / 2 + 0.25, 20).scale([0.95, 1.12, 0.75]).translate([bx, yy - 0.1, T * 0.8]))
                parts.append(M.cylinder(T, d / 2 + 0.2, d / 2 + 0.2, 24).translate([bx, yy, 0]))
            if abs(x) > 0.5:
                parts.append(capsule_chain([[bend(0, yy + 0.4), yy + 0.4, 0.5], [bx, yy, 0.5]], 0.5, 10))
            if banner and colors[i]:
                # two soft wing petals flaring up and out behind the open floret
                Lb, Wb = 0.75 * d + 1.0, 1.05 * d + 0.45
                pt = petal3d(Lb, Wb, 0.95, dict(a=0.45, b=0.55), 8, 0.1, 0.15, False)
                for ang in ((150, 30) if abs(x) < 0.5 else (150, 95) if x < 0 else (85, 30)):
                    parts.append(pt.translate([-0.05 * d, 0, 0.05]).rotate([0, 0, ang]).translate([bx, yy, 0]))
    spine.append([bend(0, tip_y), tip_y, 0.5])
    parts.append(capsule_chain(spine, 0.5, 10))
    parts.append(M.sphere(0.62, 16).scale([1, 1.3, 0.9]).translate([bend(0, tip_y), tip_y - 0.1, 0.6]))
    return union(parts), seats


_LEN = {}


def raceme_len(size):
    """Stalk-to-tip length of a raceme (mm)."""
    if size not in _LEN:
        bb = raceme_motif(size)[0].bounding_box()
        _LEN[size] = -bb[1]
    return _LEN[size]


def raceme(L, size='M', x=0.0, y=0.0, rot=0.0, colors=None, banner=True, z=0.0, sway=0.0):
    """Place a raceme whose stalk top is at (x, y); rot=0 hangs it toward -y."""
    m, s = raceme_motif(size, colors, banner, sway)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def vine(L, pts, r=0.45, twist=1.6, amp=0.42, z0=0.0, n=None):
    """Two strands twisting round each other along a polyline (flat frame). twist = turns per 10 mm."""
    P = np.asarray(pts, float)
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    total = seg[-1]
    n = n or max(8, int(total / 0.6))
    s = np.linspace(0, total, n)
    px, py = np.interp(s, seg, P[:, 0]), np.interp(s, seg, P[:, 1])
    tx, ty = np.gradient(px), np.gradient(py)
    nl = np.hypot(tx, ty) + 1e-9
    nx, ny = -ty / nl, tx / nl
    out = []
    for ph in (0.0, math.pi):
        a = 2 * math.pi * twist * s / 10.0 + ph
        off = amp * np.sin(a)
        zz = z0 + r + amp * (1 + np.cos(a)) * 0.5
        out.append(capsule_chain(np.stack([px + nx * off, py + ny * off, zz], 1), r, 10))
    L.put(union(out))


def leaflets(L, x, y, rot, pairs=2, size=2.2):
    """Pinnate wisteria leaf: a short midrib with pairs of small leaflets and one at the tip, along +x at rot=0."""
    parts = []
    step = size * 0.78
    length = step * pairs + size * 0.5
    parts.append(capsule_chain([[0, 0, 0.42], [length, 0, 0.42]], 0.42, 10))
    lf = leaf3d(size, size * 0.5, 0.95, 0.0, 0, curl=0.08, veins=False)
    for i in range(pairs):
        xi = step * (i + 0.6)
        parts.append(lf.rotate([0, 0, 55]).translate([xi, 0.15, 0]))
        parts.append(lf.rotate([0, 0, -55]).translate([xi, -0.15, 0]))
    parts.append(lf.translate([length - 0.4, 0, 0]))
    L.put(union(parts), x=x, y=y, rot=rot)


def tendril(L, x, y, rot=0.0, r0=1.6, turns=1.3, wire=0.45):
    """A curling tendril: a spiral wire from (x, y) curling in toward its centre."""
    th = np.linspace(0, 2 * math.pi * turns, 40)
    rr = r0 * (1 - 0.55 * th / th[-1])
    pts = np.stack([rr * np.cos(th) - r0, rr * np.sin(th), np.full_like(th, wire)], 1)
    L.put(capsule_chain(pts, wire, 10), x=x, y=y, rot=rot)


def floret(L, d, x, y, color='lavender', rot=0.0):
    """A single open wisteria floret seen face-on (studs, accents): stone with two banner petals behind."""
    parts = [plate(sg.Point(0, 0).buffer(d / 2 + 0.5, 24), T, refine=None)]
    for a in (65, 115):
        parts.append(petal3d(d * 0.75 + 0.5, d * 0.95, 0.95, dict(a=0.45, b=0.55), 0, 0.1, 0.08, False).rotate([0, 0, a])
                     .translate([0, 0.1 * d, T - 0.1]))
    L.put(union(parts), [dict(kind='bezel', d=d, pos=(0, 0, T + 0.43 * d + 0.3), color=color)], x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s24-ring-statement', 'Wisteria Statement Ring', 'ring', SET,
           'A full wisteria raceme draped across the top of the finger, lavender fading to white, from a twisted vine with leaflets.')
def build_s24_ring_statement(size=6.0):
    def lay(L):
        vine(L, [[-11.0, -0.8], [-9.0, 0.4], [-6.5, 0.2]])
        raceme(L, 'L', -7.0, 0.0, 90, sway=-1.0)
        leaflets(L, -8.0, 0.6, 150, 1, 2.0)
        leaflets(L, -8.0, -0.6, 210, 1, 2.0)
    return ring('s24-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s24-ring-cocktail', 'Wisteria Cocktail Ring', 'ring', SET,
           'A 3 mm lavender floret with two racemes trailing out round the finger and wisteria leaflets above and below.')
def build_s24_ring_cocktail(size=6.0):
    def lay(L):
        leaflets(L, 0.2, 1.4, 70, 1, 2.0)
        leaflets(L, -0.2, -1.4, 250, 1, 2.0)
        raceme(L, 'M', 1.2, 0.0, 90, sway=0.8)
        raceme(L, 'M', -1.2, 0.0, -90, sway=0.8)
        floret(L, 3.0, 0, 0, 'lavender')
    return ring('s24-ring-cocktail', lay, size, 'split', gap_top=4.0)


@set_piece('s24-ring-half-eternity', 'Wisteria Half-Eternity Band', 'ring', SET,
           'Five small racemes hanging one after another across the top of a twisted-vine band.')
def build_s24_ring_half_eternity(size=6.0):
    def lay(L):
        for i in range(5):
            raceme(L, 'S', -15.5 + i * 6.4, 0.0, 90)
    return ring('s24-ring-half-eternity', lay, size, 'rope', wire_r=0.6, twists=12)


@set_piece('s24-ring-stacker', 'Wisteria Stacker', 'ring', SET,
           'Dainty band with a short twisted vine, one small raceme and a leaflet.')
def build_s24_ring_stacker(size=6.0):
    def lay(L):
        vine(L, [[-6.5, 0], [-2.0, 0]], r=0.4, amp=0.35)
        raceme(L, 'S', -2.4, 0.0, 90)
        leaflets(L, -5.0, 0.2, 160, 1, 1.9)
    return ring('s24-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s24-ring-bypass', 'Wisteria Bypass Ring', 'ring', SET,
           'Open bypass of twisted wire: one end a raceme, the other a floret with a leaflet.')
def build_s24_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); raceme(L, 'M', 0, 1.0, 0, sway=0.6); return union(L.parts), L.seats
    def end_b():
        L = Layout(); floret(L, 2.5, 0, 0, 'lavender'); leaflets(L, 1.2, -1.0, -40, 1, 2.0)
        return union(L.parts), L.seats
    return bypass('s24-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s24-ring-toi-et-moi', 'Wisteria Toi et Moi', 'ring', SET,
           'Two racemes, one lavender and one blush, crossing past each other from a twisted-vine knot.')
def build_s24_ring_toi_et_moi(size=6.0):
    def lay(L):
        vine(L, [[-2.6, -1.4], [0, 0], [2.6, 1.4]], r=0.45)
        raceme(L, 'M', -2.2, 1.0, 90, sway=-0.6)
        raceme(L, 'M', 2.2, -1.0, -90, sway=-0.6,
               colors=['blush', 'blush', 'white', None])
    return ring('s24-ring-toi-et-moi', lay, size, 'taper', w_top=2.6)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s24-cuff', 'Wisteria Cascade Cuff', 'bracelet', SET,
           'Cuff with a twisted vine along its upper edge and a fringe of racemes hanging across the wrist, longest at the centre.')
def build_s24_cuff(size=None):
    def lay(L):
        top = 4.6
        vine(L, [[-31, top - 0.6], [-16, top + 0.2], [0, top + 0.5], [16, top + 0.2], [31, top - 0.6]], r=0.5)
        plan = [(0, 'L'), (6.8, 'M'), (13.4, 'M'), (19.8, 'S'), (25.6, 'S')]
        for x, sz in plan:
            for sgn in ((1,) if x == 0 else (-1, 1)):
                yy = top + 0.5 - 0.0012 * x * x
                raceme(L, sz, sgn * x, yy, 4 * sgn if x else 0, sway=0.5 * sgn if x else 0.6)
        for sgn in (-1, 1):
            leaflets(L, sgn * 3.2, top + 0.6, 90 - 70 * sgn, 1, 2.0)
            tendril(L, sgn * 29.0, top + 0.4, 90 + 90 * sgn, 1.3, 1.2)
    return cuff('s24-cuff', lay, w=8.0, t=1.5, taper=0.5)


@set_piece('s24-bangle', 'Wisteria Bangle', 'bracelet', SET,
           'Slim closed bangle with eight small racemes falling one after another round it.')
def build_s24_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            raceme(L, 'S', x - 3.0, 0, 90)
    return bangle('s24-bangle', lay, w=2.6, t=1.6)


@set_piece('s24-chain-bracelet', 'Wisteria Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one station: a twisted vine bar with two small racemes hanging from it (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s24_chain_bracelet(size=None):
    def lay(L):
        vine(L, [[-5.5, 0], [5.5, 0]], r=0.42, amp=0.38)
        raceme(L, 'S', -2.2, 0.3, 8, sway=0.4)
        raceme(L, 'S', 2.2, 0.3, -8, sway=-0.4)
    return station('s24-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s24-pendant', 'Wisteria Pendant', 'necklace', SET,
           'One long wisteria raceme, lavender fading to white, hanging from a twisted vine knot with leaflets, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s24_pendant(size=None):
    def lay(L):
        vine(L, [[-5.5, 0.6], [-2.5, 1.4], [0, 1.0], [2.5, 1.4], [5.5, 0.6]])
        raceme(L, 'XL', 0, 1.0, sway=1.2)
        leaflets(L, 4.6, 0.8, -25, 2, 2.2)
        leaflets(L, -4.6, 0.8, 205, 2, 2.2)
    return pendant('s24-pendant', lay)


@set_piece('s24-station-necklace', 'Wisteria Arbour Necklace', 'necklace', SET,
           'A twisted vine bar with three racemes hanging from it, the longest in the middle, on a 16 in chain.',
           bom=BOM['necklace16'])
def build_s24_station_necklace(size=None):
    def lay(L):
        vine(L, [[-13, -0.4], [-7, 0.6], [0, 0.9], [7, 0.6], [13, -0.4]])
        raceme(L, 'M', -8.0, 0.6, -12, sway=-0.6)
        raceme(L, 'L', 0, 0.9, 0, sway=0.7)
        raceme(L, 'M', 8.0, 0.6, 12, sway=0.6)
        for sgn in (-1, 1):
            leaflets(L, sgn * 3.6, 1.4, 90 - 60 * sgn, 1, 2.0)
    return station('s24-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s24-studs', 'Wisteria Floret Studs', 'earrings', SET,
           'A single wisteria floret (pair): a 3 mm lavender stone cupped by two notched banner petals.',
           bom=BOM['stud'], qty=2)
def build_s24_studs(size=None):
    return earring('s24-studs', lambda L: floret(L, 3.0, 0, 0, 'lavender'), 'stud')


@set_piece('s24-drops', 'Wisteria Drops', 'earrings', SET,
           'A raceme of graduated florets (pair) hanging from a curl of twisted vine with a leaflet, on ear wires.',
           bom=BOM['drop'], qty=2)
def build_s24_drops(size=None):
    def lay(L):
        vine(L, [[-1.8, 1.6], [0, 1.0], [1.4, 1.9]], r=0.42, amp=0.3)
        leaflets(L, 1.2, 1.6, -20, 1, 1.9)
        raceme(L, 'L', 0, 1.0, sway=0.8)
    return earring('s24-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s24-anklet', 'Wisteria Anklet', 'anklet', SET,
           'Anklet with one station: a small raceme hanging from a twisted vine bar with a leaflet (9 in chain, 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s24_anklet(size=None):
    def lay(L):
        vine(L, [[-4.5, 0], [4.5, 0]], r=0.42, amp=0.38)
        raceme(L, 'S', 0.6, 0.3, 0, sway=0.4)
        leaflets(L, -0.8, 0.0, 200, 1, 1.9)
    return station('s24-anklet', 'anklet', lay)


@set_piece('s24-tiara', 'Wisteria Arbour Tiara', 'tiara', SET,
           'An arch of twisted vine with racemes hanging from it down to the rail, longest at the centre, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s24_tiara(size=None):
    def lay(L):
        rail = 2.4
        plan = [(0, 'XL')] + [(s * x, z) for x, z in ((8.5, 'L'), (17, 'L'), (25.5, 'M'), (33.5, 'M'),
                                                       (41.5, 'S'), (48.5, 'S'), (55.5, 'S')) for s in (-1, 1)]
        tops = {x: rail + raceme_len(z) - 0.4 for x, z in plan}
        xs = sorted(tops)
        pts = [[-63.5, rail + 0.4]] + [[x, tops[x] + 0.3] for x in xs] + [[63.5, rail + 0.4]]
        vine(L, pts, r=0.55, amp=0.5)
        for x, z in plan:
            raceme(L, z, x, tops[x], 0, sway=0.0)
        for sgn in (-1, 1):
            leaflets(L, sgn * 4.2, tops[0] + 0.4, 90 - 50 * sgn, 2, 2.4)
            tendril(L, sgn * 29.5, tops[25.5 * sgn] + 1.0, 90 + 90 * sgn, 1.5, 1.3)
    return tiara('s24-tiara', lay)
