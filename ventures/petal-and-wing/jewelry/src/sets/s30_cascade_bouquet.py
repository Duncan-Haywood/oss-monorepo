"""Set s30, "Cascade Bouquet": the bridal cascade arrangement in metal and stones.

Every piece is a bouquet: a gathered cluster of soft round-petalled blossoms (white and blush centres) that
flows into trailing greenery, a fine stem wire with leaves set alternately along it, ending in teardrop buds
(prong-set pear stones, point outward like a closed bud). The big pieces hang the cascade downward (pendant,
drops, tiara) and the long ones let it trail along the piece (rings, cuff). Palette: white and blush, with
champagne buds as the one warm note.
Scale ladder of one motif family:
  XL  blossom 5 round petals 5.0 mm, double layer, 4 mm white centre (statement, pendant, cuff, tiara)
  L   blossom 5 round petals 4.0 mm, 3 mm blush centre
  M   floret 5 flat petals 3.0 mm, 2 mm centre
  S   floret 5 flat petals 2.3 mm, 1.5 mm centre
  bud pear 6x4 on the end of a trailing stem (5x3 pear heads cast thin: 18% of surface under 0.5 mm)
"""
import math
import shapely.geometry as sg
import shapely.affinity as sa
from pieces import *  # noqa: F401,F403

SET = 's30'
THEME = 'Cascade Bouquet'
SCALE = dict(XL=(5.0, 4.4, 4.0), L=(4.0, 3.6, 3.0), M=(3.0, 2.7, 2.0), S=(2.3, 2.1, 1.5))
CENTRE = dict(XL='white', L='blush', M='white', S='blush')
PLATE_T = 0.95
DROP = 0.65   # pear seated a little into its pad so the head's base sits inside the metal (as s01)
WIRE_R = 0.5  # stem wire 1.0 mm across


def bloom(L, size='M', x=0.0, y=0.0, rot=0.0, color=None, double=True):
    pl, pw, d = SCALE[size]
    color = color or CENTRE[size]
    if size in ('S', 'M'):
        b, bs = floret(d, 'prong4' if d >= 2.5 else 'bezel', color, 5, pl, pw)
    else:
        b, bs = blossom(d, 'prong4', color, 5, pl, pw, ROUND, 12, layers2=(double and size == 'XL'))
    L.put(b, bs, x=x, y=y, rot=rot)


def bud(L, x, y, rot, d=(6, 4), color='champagne'):
    """teardrop bud: one pear stone, point along rot, on a pad whose round end takes the stem."""
    pl, pw = d
    seats = [dict(kind='prong', shape='pear', d=(pl, pw), pos=(0, 0, PLATE_T + fz(pw) - DROP), rot=0, color=color)]
    g = sa.scale(fancy_outline('pear', pl, pw), 0.7, 0.7, origin=(0, 0)).buffer(0.7)
    L.put(plate(g, PLATE_T, refine=None), seats, x=x, y=y, rot=rot)


def _smooth(pts, n=8):
    """Catmull-Rom through the control points (2D)."""
    P = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2
                                    + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in range(2)))
    out.append(tuple(pts[-1]))
    return out


def trail(L, pts, leaves=(), bud_d=(6, 4), bud_color='champagne', leaf_len=3.2, r=WIRE_R):
    """trailing greenery: a stem wire through pts, leaves at path fractions f on side s (+1 left, -1 right),
    and a teardrop bud at the end pointing on along the stem. leaves: [(f, s), ...] or [(f, s, length), ...]."""
    path = _smooth(pts)
    line = sg.LineString(path)
    L.put(capsule_chain([[px, py, r] for px, py in path], r, 10))
    for lf in leaves:
        f, s = lf[0], lf[1]
        ll = lf[2] if len(lf) > 2 else leaf_len
        p = line.interpolate(f, normalized=True)
        q = line.interpolate(min(1.0, f + 0.02), normalized=True)
        a = math.degrees(math.atan2(q.y - p.y, q.x - p.x))
        L.put(leaf(ll, ll * 0.5), x=p.x, y=p.y, rot=a + s * 48)
    if bud_d:
        (x1, y1), (x2, y2) = path[-2], path[-1]
        a = math.atan2(y2 - y1, x2 - x1)
        off = bud_d[0] * 0.5 - 0.6
        bud(L, x2 + off * math.cos(a), y2 + off * math.sin(a), math.degrees(a), bud_d, bud_color)


def band_x(i, n, size, t=1.5, off=0.0):
    R = us_size_to_inner_d(size) / 2 + t - 0.35
    return (i * 2 * math.pi * R / n + math.pi * R + off) % (2 * math.pi * R) - math.pi * R


# ------------------------------------------------------------------ rings (6)

@set_piece('s30-ring-statement', 'Cascade Bouquet Statement Ring', 'ring', SET,
           'A double-layer blossom with a 4 mm white centre, a blush blossom tucked beside it, and a stem of '
           'leaves trailing round the finger to a champagne pear bud.')
def build_s30_ring_statement(size=6.0):
    def lay(L):
        trail(L, [(1.5, 0.0), (5.5, 0.9), (8.6, -0.3)], leaves=[(0.5, 1, 3.0)])
        bloom(L, 'XL', 0, 0)
        bloom(L, 'M', -5.4, 1.4, 20, 'blush')
        L.put(leaf(3.0, 1.5), x=-4.6, y=-1.6, rot=200)
    return ring('s30-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s30-ring-cluster', 'Cascade Bouquet Cluster Ring', 'ring', SET,
           'Cocktail posy: a blush-centred blossom ringed by five white and blush florets and a ruff of leaves.')
def build_s30_ring_cluster(size=6.0):
    def lay(L):
        for i in range(5):
            a = math.radians(90 + 72 * i)
            L.put(leaf(2.8, 1.4), x=4.3 * math.cos(a + 0.63), y=4.3 * math.sin(a + 0.63), rot=math.degrees(a + 0.63))
        for i in range(5):
            a = math.radians(90 + 72 * i)
            bloom(L, 'M', 4.2 * math.cos(a), 4.2 * math.sin(a), i * 31, 'white' if i % 2 else 'blush')
        bloom(L, 'L', 0, 0, 36, 'blush')
    return ring('s30-ring-cluster', lay, size, 'split', gap_top=4.0)


@set_piece('s30-ring-half-eternity', 'Cascade Bouquet Half-Eternity Band', 'ring', SET,
           'Half band of small florets, white and blush, with a tiny leaf between each.')
def build_s30_ring_half_eternity(size=6.0):
    def lay(L):
        n = 7
        for i in range(n):
            x = (i - (n - 1) / 2) * 3.2
            bloom(L, 'S', x, 0, i * 29, 'white' if i % 2 == 0 else 'blush')
            if i < n - 1:
                L.put(leaf(2.0, 1.0), x=x + 1.6, y=0.7 if i % 2 else -0.7, rot=90 if i % 2 else -90)
    return ring('s30-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.5, t_top=1.5)


@set_piece('s30-ring-stacker', 'Cascade Bouquet Stacker', 'ring', SET,
           'Dainty band: one small blossom with a short stem of two leaves trailing to a tiny pear bud.')
def build_s30_ring_stacker(size=6.0):
    def lay(L):
        trail(L, [(0.8, 0), (3.8, 0.5), (6.6, -0.2)], leaves=[(0.45, 1, 2.6)], bud_d=(6, 4), bud_color='white')
        bloom(L, 'M', 0, 0, 0, 'blush')
    return ring('s30-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s30-ring-bypass', 'Cascade Bouquet Bypass Ring', 'ring', SET,
           'Open bypass: one end blooms, the other trails a leafy stem to a champagne pear bud.')
def build_s30_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); bloom(L, 'L', color='white'); L.put(leaf(2.8, 1.4), x=2.2, y=-2.0, rot=-50)
        return union(L.parts), L.seats

    def end_b():
        L = Layout()
        trail(L, [(-2.2, 0.6), (0.0, -0.2), (1.6, 0.0)], leaves=[(0.3, 1, 2.6)], bud_d=(6, 4))
        bloom(L, 'S', -2.4, 0.6, 0, 'blush')
        return union(L.parts), L.seats
    return bypass('s30-ring-bypass', size, end_a, end_b, color='blush', leaves=False)


@set_piece('s30-ring-cascade', 'Cascade Bouquet Trailing Band', 'ring', SET,
           'The cascade laid round the finger: blossoms graduate from large to small across the top and trail '
           'away in leaves to a pear bud.')
def build_s30_ring_cascade(size=6.0):
    def lay(L):
        trail(L, [(-6.5, 0.0), (-9.5, 0.7), (-12.0, -0.2)], leaves=[(0.5, -1, 2.8)],
              bud_d=(6, 4), bud_color='blush')
        L.put(capsule_chain([[x, 0, WIRE_R] for x in (-7.0, 7.0)], WIRE_R, 10))
        bloom(L, 'L', 0, 0, 0, 'white')
        bloom(L, 'M', -5.0, 0.2, 20, 'blush'); bloom(L, 'M', 5.0, -0.2, 40, 'blush')
        bloom(L, 'S', 8.6, 0.0, 10, 'white')
        L.put(leaf(2.6, 1.3), x=10.2, y=0.0, rot=0)
    return ring('s30-ring-cascade', lay, size, 'slim', w_top=2.2)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s30-cuff', 'Cascade Bouquet Cuff', 'bracelet', SET,
           'Cuff crowned by the bouquet: a double blossom between two blush blossoms, with leafy stems trailing '
           'both ways round the wrist to pear buds.')
def build_s30_cuff(size=None):
    def lay(L):
        for sgn in (-1, 1):
            trail(L, [(sgn * 8, 0), (sgn * 15, 1.2), (sgn * 22, -1.0), (sgn * 28, 0.6)],
                  leaves=[(0.18, 1 * sgn), (0.42, -1 * sgn), (0.66, 1 * sgn)], bud_d=(6, 4), bud_color='champagne')
        bloom(L, 'XL', 0, 0)
        bloom(L, 'L', -7.5, 0.3, 20); bloom(L, 'L', 7.5, -0.3, -20)
        bloom(L, 'M', -12.0, -1.6, 10, 'white'); bloom(L, 'M', 12.0, 1.6, 40, 'white')
    return cuff('s30-cuff', lay, w=4.0, t=1.7)


@set_piece('s30-bangle', 'Cascade Bouquet Bangle', 'bracelet', SET,
           'Slim closed bangle (64 mm, slips over the hand): twelve florets with pairs of leaves trailing between them all the way round.')
def build_s30_bangle(size=None):
    def lay(L):
        t = 1.6
        R = SIZES['bangle_inner_d'] / 2 + t - 0.35
        C = 2 * math.pi * R
        n = 12
        for i in range(n):
            x = (i * C / n + math.pi * R) % C - math.pi * R
            bloom(L, 'M', x, 0, i * 40, 'white' if i % 2 else 'blush')
            xl = x + C / n / 2
            if xl > math.pi * R:
                xl -= C
            L.put(leaf(3.4, 1.6), x=xl - 0.4, y=0.2, rot=168)   # a pair of leaves along the band, like a vine
            L.put(leaf(3.4, 1.6), x=xl + 0.4, y=-0.2, rot=-12)
    return bangle('s30-bangle', lay, w=2.6, t=1.6)


@set_piece('s30-chain-bracelet', 'Cascade Bouquet Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one station: a small blossom trailing a leafy stem to a pear bud (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s30_chain_bracelet(size=None):
    def lay(L):
        trail(L, [(1.0, 0), (4.0, 0.6), (6.6, -0.2)], leaves=[(0.45, 1, 2.6)], bud_d=(6, 4), bud_color='blush')
        bloom(L, 'M', -2.0, 0, 0, 'white')
        bloom(L, 'S', -5.6, 0, 20, 'blush')
    return station('s30-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s30-pendant', 'Cascade Bouquet Pendant', 'necklace', SET,
           'The full cascade: a gathered bouquet of five blossoms that flows down into three leafy stems ending in '
           'pear buds, on an 18 in chain.', bom=BOM['necklace18'])
def build_s30_pendant(size=None):
    def lay(L):
        trail(L, [(0, -3), (0.6, -8), (-0.6, -13), (0, -16.5)], leaves=[(0.3, 1), (0.55, -1), (0.8, 1, 2.8)],
              bud_d=(6, 4), bud_color='white')
        trail(L, [(-3, -3), (-5.4, -7.2), (-6.4, -10.4)], leaves=[(0.4, -1, 2.8)], bud_d=(6, 4), bud_color='champagne')
        trail(L, [(3, -3), (5.4, -7.2), (6.4, -10.4)], leaves=[(0.4, 1, 2.8)], bud_d=(6, 4), bud_color='champagne')
        bloom(L, 'XL', 0, 0)
        bloom(L, 'L', -6.6, -1.2, 20); bloom(L, 'L', 6.6, -1.2, -20)
        bloom(L, 'M', -3.4, 5.2, 0, 'blush'); bloom(L, 'M', 3.4, 5.2, 30, 'blush')
        bloom(L, 'S', 0, -6.2, 18, 'white')
    return pendant('s30-pendant', lay)


@set_piece('s30-station-necklace', 'Cascade Bouquet Station Necklace', 'necklace', SET,
           'A bar of blossoms, large between medium and small, with leaves trailing out to each end (16 in chain).',
           bom=BOM['necklace16'])
def build_s30_station_necklace(size=None):
    def lay(L):
        L.put(capsule_chain([[-11.0, 0, WIRE_R], [11.0, 0, WIRE_R]], WIRE_R, 10))
        bloom(L, 'L', 0, 0, 0, 'white')
        bloom(L, 'M', -5.0, 0, 20, 'blush'); bloom(L, 'M', 5.0, 0, 40, 'blush')
        bloom(L, 'S', -8.8, 0, 10, 'white'); bloom(L, 'S', 8.8, 0, 30, 'white')
        for sgn in (-1, 1):
            L.put(leaf(2.6, 1.3), x=sgn * 11.0, y=0, rot=90 - sgn * 50)
            L.put(leaf(2.6, 1.3), x=sgn * 11.0, y=0, rot=-90 + sgn * 50)
    return station('s30-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s30-studs', 'Cascade Bouquet Studs', 'earrings', SET,
           'Little posy studs (pair): a floret with two leaves tucked beneath.', bom=BOM['stud'], qty=2)
def build_s30_studs(size=None):
    def lay(L):
        for sgn in (-1, 1):  # flat leaves: tilted ones under a floret this small cast thin (8% of surface)
            L.put(plate(petal_outline(2.8, 1.5, a=0.6, b=0.9), 0.95, refine=None), x=sgn * 1.4, y=-2.4, rot=-90 + sgn * 35)
        bloom(L, 'M', 0, 0, 0, 'white')
    return earring('s30-studs', lay, 'stud')


@set_piece('s30-drops', 'Cascade Bouquet Drops', 'earrings', SET,
           'Mini cascades (pair) on ear wires: a blush-centred blossom trailing a leafy stem down to a white pear bud.',
           bom=BOM['drop'], qty=2)
def build_s30_drops(size=None):
    def lay(L):
        trail(L, [(0, -2.0), (0.6, -5.2), (-0.3, -8.4)], leaves=[(0.35, 1, 2.8), (0.7, -1, 2.6)], bud_d=(6, 4),
              bud_color='white')
        bloom(L, 'L', 0, 0, 18, 'blush')
    return earring('s30-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s30-anklet', 'Cascade Bouquet Anklet', 'anklet', SET,
           'Anklet chain (9 in, for a 7.5 in ankle) with one station: two tiny florets and a leaf trailing to a pear bud.',
           bom=BOM['anklet'])
def build_s30_anklet(size=None):
    def lay(L):
        trail(L, [(-0.4, 0), (2.4, 0.5), (4.6, -0.1)], leaves=[(0.5, 1, 2.4)], bud_d=(6, 4), bud_color='blush')
        bloom(L, 'S', -1.4, 0, 0, 'white')
        bloom(L, 'S', -4.8, 0, 36, 'blush')
    return station('s30-anklet', 'anklet', lay)


@set_piece('s30-tiara', 'Cascade Bouquet Tiara', 'tiara', SET,
           'Tiara front rising to a bridal bouquet of blossoms, with garlands of florets and leafy stems trailing '
           'out along the band to pear buds, for a stock tiara band.', bom=BOM['tiara'])
def build_s30_tiara(size=None):
    def lay(L):
        # centre bouquet
        bloom(L, 'XL', 0, 19.0)
        bloom(L, 'L', -7.2, 15.5, 20); bloom(L, 'L', 7.2, 15.5, -20)
        bloom(L, 'M', -4.2, 24.6, 0, 'blush'); bloom(L, 'M', 4.2, 24.6, 30, 'blush')
        bloom(L, 'S', 0, 27.2, 18, 'white')
        bloom(L, 'M', 0, 11.6, 10, 'white')
        L.put(capsule_chain([[0, 1.0, WIRE_R], [0, 10.0, WIRE_R]], WIRE_R, 10))
        for sgn in (-1, 1):
            # stems from the bouquet down to the rail
            L.put(capsule_chain([[sgn * 2.0, 1.0, WIRE_R], [sgn * 3.6, 9.0, WIRE_R], [sgn * 6.2, 14.0, WIRE_R]], WIRE_R, 10))
            # trailing garland out along the band
            trail(L, [(sgn * 10, 13.5), (sgn * 20, 8.6), (sgn * 32, 6.5), (sgn * 44, 4.6), (sgn * 56, 3.2)],
                  leaves=[(0.1, -sgn), (0.3, sgn), (0.52, -sgn), (0.74, sgn), (0.9, -sgn, 2.8)],
                  bud_d=(6, 4), bud_color='champagne')
            for x, h, s, c in ((16, 9.2, 'L', 'white'), (27, 7.2, 'M', 'blush'), (38, 5.6, 'M', 'white'),
                               (49, 3.9, 'S', 'blush')):
                bloom(L, s, sgn * x, h + 0.6, x * 7, c)
                L.put(capsule_chain([[sgn * x, 0.8, WIRE_R], [sgn * x, max(1.0, h - 1.0), WIRE_R]], WIRE_R, 10))
            # hanging bud under the side bouquet blossoms
            trail(L, [(sgn * 8.0, 12.5), (sgn * 9.2, 8.0)], leaves=(), bud_d=(6, 4), bud_color='white')
    return tiara('s30-tiara', lay)
