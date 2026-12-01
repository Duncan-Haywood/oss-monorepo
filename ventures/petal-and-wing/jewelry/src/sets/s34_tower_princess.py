"""Set s34, "Tower Princess": an original storybook theme after the public-domain tale of the girl with
long hair in a tower. Our own motif language, no film imagery:
  * the turret: a little round tower seen from the front, a flared cone roof tipped with a stone,
    a beaded corbel band under the roof and a stone (or an arched pierced) window in the wall;
  * the braid: a long three-strand plait (oval plaits in a herringbone over a spine), the "long hair";
  * climbing flowers: flat florets and leaves that climb the tower walls and the braid;
  * a tiny songbird with an upturned tail and a raised wing.
Palette: white, blush and lavender stones.
Scale ladder (same turret, smaller and simpler):
  XL  6.4 mm wall: white 5x3 pear finial, lavender 2.5 mm window          (statement, pendant, tiara centre)
  L   5.0 mm wall: white 2 mm finial, lavender 2 mm window                (cuff, tiara, tiara ring centre)
  M   3.8 mm wall: white 1.5 mm finial, arched pierced window             (studs, tiara ring sides, tiara)
  S   2.9 mm wall: polished bead finial                                    (stacker, tiara ends)
Florets: L 4.0/3.0 mm centre, M 3.0/2.0, S 2.3/1.5 (s00's ladder; flat florets under 3.5 mm petals).
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so
from pieces import *  # noqa: F401,F403

SET = 's34'
THEME = 'Tower Princess'
PT = 1.0  # plate thickness for turrets and birds

TOWER = dict(
    XL=dict(w=5.6, hb=7.6, band=1.2, roof=6.4, eave=0.8, fin=('pear', (5, 3), 'white'),
            win=('round', 2.5, 'lavender'), bead=0.4),
    L=dict(w=4.6, hb=6.0, band=1.1, roof=5.2, eave=0.7, fin=('round', 2.0, 'white'),
           win=('round', 2.0, 'lavender'), bead=0.38),
    M=dict(w=3.6, hb=4.6, band=1.0, roof=4.0, eave=0.55, fin=('round', 1.5, 'white'), win=('arch', 1.1), bead=0.34),
    S=dict(w=2.8, hb=3.2, band=0.9, roof=3.0, eave=0.45, fin=('fin', 0.6), win=None, bead=0.0),
)
FLORET = dict(L=(4.0, 3.6, 3.0), M=(3.0, 2.7, 2.0), S=(2.3, 2.1, 1.5))


# ------------------------------------------------------------------ motifs

def tower_parts(size='M', fin=None, win=None, colors=None, k=1.0, spire=False):
    """One turret front in the flat frame, base at y=0, roof toward +y. Returns metal, seats, top y."""
    c = TOWER[size]
    w, hb, band, roof, eave = (c[q] * k for q in ('w', 'hb', 'band', 'roof', 'eave'))
    fin = fin or c['fin']
    win = c['win'] if win is None else win
    col = lambda k: (colors or {}).get(k, k)
    hw = w / 2
    body = sg.box(-hw, 0, hw, hb + 0.2)
    corb = sg.box(-hw - eave, hb, hw + eave, hb + band)
    # flared (slightly concave) cone roof
    yb, ya = hb + band - 0.1, hb + band + roof
    s = np.linspace(0, 1, 40)
    half = (hw + eave) * (1 - s) ** 1.35 + 0.4 * s
    ys = yb + (ya - yb) * s
    rf = sg.Polygon(list(zip(-half, ys)) + list(zip(half, ys))[::-1])
    geom = [body, corb, rf]
    seats, extra, holes = [], [], []
    kind = fin[0]
    if kind == 'pear':
        l, wd = fin[1]
        cy = ya + l / 2 - wd * 0.7
        geom.append(sa.translate(sa.rotate(fancy_outline('pear', l, wd), 90, origin=(0, 0)), 0, cy)
                    .buffer(-wd * 0.18).buffer(0.25))
        seats.append(dict(kind='prong', shape='pear', d=(l, wd), pos=(0, cy, PT + 0.43 * wd + 0.45), rot=90,
                          color=col(fin[2])))
        top = cy + l / 2
        if spire:  # a little spire and ball above the pear tip
            extra.append(capsule_chain([[0, cy + l / 2 - 1.0, 0.5], [0, cy + l / 2 + 1.0, 0.5]], 0.5, 12))
            extra.append(M.sphere(0.75, 18).translate([0, cy + l / 2 + 1.5, 0.6]))
            geom.append(sg.box(-0.5, cy, 0.5, cy + l / 2 - 0.6))
            top = cy + l / 2 + 2.25
    elif kind == 'round':
        d = fin[1]
        geom.append(sg.Point(0, ya).buffer(d / 2 + 0.45, 32))
        z = PT + 0.25 if d < 2.3 else PT + 0.43 * d + 0.45
        seats.append(dict(kind='bezel' if d < 2.3 else 'prong4', d=d, pos=(0, ya, z), color=col(fin[2])))
        top = ya + d / 2 + 0.45
    else:
        r = fin[1]
        geom.append(sg.Point(0, ya).buffer(r + 0.1, 24))
        extra.append(M.sphere(r, 18).translate([0, ya, PT - 0.05]))
        top = ya + r + 0.1
    if win:
        if win[0] == 'round':
            d = win[1]
            wy = hb * 0.5
            z = PT + 0.25 if d < 2.3 else PT + 0.43 * d + 0.45
            seats.append(dict(kind='bezel' if d < 2.3 else 'prong4', d=d, pos=(0, wy, z), color=col(win[2])))
            ra = d / 2 + 0.85
            arc = [[ra * math.cos(t), wy + ra * math.sin(t), PT - 0.1] for t in np.linspace(0.15, math.pi - 0.15, 9)]
            extra.append(capsule_chain(arc, 0.4, 10))
        else:  # arched window, pierced
            ww = win[1]
            y0, y1 = hb * 0.3, hb * 0.58
            holes.append(sg.box(-ww / 2, y0, ww / 2, y1).union(sg.Point(0, y1).buffer(ww / 2, 24)))
    shape = so.unary_union(geom)
    if holes:
        shape = shape.difference(so.unary_union(holes))
    shape = shape.buffer(0.3).buffer(-0.3).buffer(-0.3).buffer(0.3)
    metal = plate(shape, PT, refine=None)
    # beaded corbel band under the roof
    br = c['bead'] * min(k, 1.25)
    if br:
        pitch = 2 * br + 0.15
        nb = int((w + 2 * eave - 0.6) / pitch)
        for j in range(nb):
            extra.append(M.sphere(br, 14).translate([-(nb - 1) * pitch / 2 + j * pitch, hb + band / 2, PT - 0.12]))
    # a raised tier band across the roof
    yt = yb + (ya - yb) * 0.42
    ht = (hw + eave) * 0.58 ** 1.35 + 0.4 * 0.42 - 0.35
    extra.append(capsule_chain([[-ht, yt, PT - 0.1], [ht, yt, PT - 0.1]], 0.36, 10))
    # raised sill under the window and a stone course at the foot of the wall
    extra.append(capsule_chain([[-hw + 0.45, 0.45 * k, PT - 0.1], [hw - 0.45, 0.45 * k, PT - 0.1]], 0.4, 10))
    if extra:
        metal = union([metal] + extra)
    return metal, seats, top


def tower(L, size='M', x=0.0, y=0.0, rot=0.0, centred=False, **kw):
    """Place a turret. Base at (x, y) unless centred (then its middle). Returns its height."""
    m, s, H = tower_parts(size, **kw)
    dy = -H / 2 if centred else 0.0
    L.put(m.translate([0, dy, 0]), [dict(q, pos=(q['pos'][0], q['pos'][1] + dy, q['pos'][2])) for q in s],
          x=x, y=y, rot=rot)
    return H


def braid_parts(length, W=3.0, r=None):
    """A three-strand plait along x from 0 to `length`, width W across y, centred on y=0: oval plaits in
    a herringbone over a spine (the spine keeps it one solid). Returns metal."""
    r = r or max(0.5, W * 0.25)
    p = W * 0.56
    n = max(1, int(length / p))
    x0 = (length - n * p) / 2
    zc = r * 0.85
    caps = [capsule_chain([[x0, 0, r * 0.55], [x0 + n * p, 0, r * 0.55]], r * 0.75, 12)]
    e = W / 2 - r * 0.95
    for i in range(n):
        for side, off in ((1, 0.0), (-1, 0.5)):
            xs = x0 + (i + off) * p
            if xs + p * 0.85 > length + 0.01:
                continue
            a, b = [xs, side * 0.15, zc - 0.05], [xs + p * 0.85, side * e, zc - 0.1]
            m = [(a[0] + b[0]) / 2, side * (e + 0.15) / 2, zc + 0.12]
            caps.append(capsule_chain([a, m, b], [r * 0.72, r * 1.05, r * 0.72], 14))
    return union(caps)


def braid(L, cx, cy, length, W=3.0, rot=0.0, r=None):
    """Place a braid of `length` centred at (cx, cy), running along `rot` (degrees from +x)."""
    m = braid_parts(length, W, r).translate([-length / 2, 0, 0])
    L.put(m, x=cx, y=cy, rot=rot)


def bird_parts(scale=1.0, stone=None, perch=False):
    """Tiny songbird facing +x, upturned tail, raised wing. ~9.5 mm long at scale 1. Returns metal, seats."""
    body = sa.rotate(sg.Point(0, 0).buffer(1.0, 48), 0)
    body = sa.rotate(sa.scale(body, 2.7, 1.75), 12, origin=(0, 0))
    head = sg.Point(2.35, 1.25).buffer(1.3, 40)
    beak = sg.LineString([(3.3, 1.35), (4.25, 1.15)]).buffer(0.42, cap_style=1)
    tail = sg.Polygon([(-1.6, 0.5), (-1.9, -0.7), (-4.5, 0.6), (-4.3, 2.0)]).buffer(0.35)
    shape = so.unary_union([body, head, beak, tail]).buffer(0.3).buffer(-0.3)
    shape = sa.scale(shape, scale, scale, origin=(0, 0))
    metal = [plate(shape, PT, refine=None)]
    wing = sa.rotate(sa.scale(sg.Point(0, 0).buffer(1.0, 40), 1.9, 1.0), 18, origin=(0, 0))
    wing = sa.scale(sa.translate(wing, -0.5, 0.15), scale, scale, origin=(0, 0))
    metal.append(plate(wing, 0.55, z0=PT - 0.05, refine=None))
    seats = []
    if stone:
        d, col = stone
        seats.append(dict(kind='bezel', d=d, pos=(-0.4 * scale, 0.2 * scale, PT + 0.5 + 0.25), color=col))
    else:  # feather lines on the wing
        for k in (-0.35, 0.3):
            a = np.array([-1.9, 0.0 + k]); b = np.array([0.4, 0.75 + k])
            metal.append(capsule_chain([[*(a * scale), PT + 0.45], [*(b * scale), PT + 0.45]], 0.32 * scale + 0.1, 10))
    if perch:
        for fx in (-0.2, 0.5):
            metal.append(capsule_chain([[fx * scale, -1.3 * scale, 0.45], [(fx + 0.15) * scale, -2.6 * scale, 0.45]],
                                       0.42, 10))
    return union(metal), seats


def bird(L, x=0.0, y=0.0, rot=0.0, scale=1.0, flip=False, **kw):
    m, s = bird_parts(scale, **kw)
    if flip:
        m = m.scale([-1, 1, 1])
        s = [dict(q, pos=(-q['pos'][0], q['pos'][1], q['pos'][2])) for q in s]
    L.put(m, s, x=x, y=y, rot=rot)


def bloom(L, size='M', x=0.0, y=0.0, rot=0.0, color='blush', z=0.0):
    pl, pw, d = FLORET[size]
    b, bs = floret(d, 'prong4' if d >= 2.5 else 'bezel', color, 5, pl, pw)
    L.put(b, bs, x=x, y=y, z=z, rot=rot)


def sprig(L, x, y, rot, length=3.2):
    L.put(leaf(length, length * 0.5), x=x, y=y, rot=rot)


def vine(L, pts, r=0.45):
    L.put(capsule_chain([[px, py, 0.5] for px, py in pts], r, 10))


# ------------------------------------------------------------------ rings (6)

@set_piece('s34-ring-statement', 'Tower Princess Statement Ring', 'ring', SET,
           'A turret with a white pear on its flared roof and a lavender window stone, '
           'blush and lavender flowers climbing its walls.')
def build_s34_ring_statement(size=6.0):
    def lay(L):
        H = tower(L, 'L', 0, 0, centred=True, win=('round', 2.5, 'lavender'))
        y0 = -H / 2
        vine(L, [(-3.9, y0 + 0.6), (-3.2, y0 + 3.0), (-3.9, y0 + 5.0)])
        bloom(L, 'M', -4.1, y0 + 1.4, 10, 'blush')
        sprig(L, -3.6, y0 + 4.4, 100, 2.8)
        bloom(L, 'S', 3.9, y0 + 1.6, 30, 'lavender')
        sprig(L, 3.4, y0 + 3.9, 80, 2.6)
    return ring('s34-ring-statement', lay, size, 'taper', w_top=3.2, t_top=1.8)


@set_piece('s34-ring-turret-tiara', 'Turret Tiara Ring', 'ring', SET,
           'A little castle tiara for the finger: three turrets on a braided wall, white stones on the roofs.')
def build_s34_ring_turret_tiara(size=6.0):
    def lay(L):
        y0 = -4.6
        braid(L, 0, y0 + 0.9, 17.0, W=2.2)
        tower(L, 'M', 0, y0 + 1.2)
        tower(L, 'S', -5.3, y0 + 1.2)
        tower(L, 'S', 5.3, y0 + 1.2)
    return ring('s34-ring-turret-tiara', lay, size, 'slim', w_top=2.4)


@set_piece('s34-ring-braid-eternity', 'Braid Eternity Band', 'ring', SET,
           'A braided band all the way round, tied at six points with little blush and lavender flowers.')
def build_s34_ring_braid_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        C = 2 * math.pi * R
        n = 6
        for i in range(n):
            x = i * C / n - C / 2 + C / (2 * n)
            bloom(L, 'S', x, 0, i * 31, 'lavender' if i % 2 else 'blush')
            braid(L, x + C / (2 * n), 0, C / n - 2.6, W=2.2)
    return ring('s34-ring-braid-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s34-ring-stacker', 'Little Turret Stacker', 'ring', SET,
           'Dainty band with a tiny turret on a short braid.')
def build_s34_ring_stacker(size=6.0):
    def lay(L):
        H = tower(L, 'S', 0, 0, centred=True)
        braid(L, -4.6, -H / 2 + 1.0, 5.6, W=1.9)
        braid(L, 4.6, -H / 2 + 1.0, 5.6, W=1.9)
    return ring('s34-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s34-ring-songbird-bouquet', 'Songbird Bouquet Ring', 'ring', SET,
           'Cocktail cluster: a lavender flower between two blush ones, a little songbird perched on top.')
def build_s34_ring_songbird_bouquet(size=6.0):
    def lay(L):
        bloom(L, 'L', 0, -1.2, 0, 'lavender')
        bloom(L, 'M', -5.0, -2.0, 20, 'blush')
        bloom(L, 'M', 5.0, -2.0, -20, 'blush')
        sprig(L, -7.6, -1.0, 170, 2.8); sprig(L, 7.6, -1.0, 10, 2.8)
        bird(L, 0.6, 3.9, 0, 0.72, perch=True)
    return ring('s34-ring-songbird-bouquet', lay, size, 'split', gap_top=4.2)


@set_piece('s34-ring-bypass', 'Songbird & Flower Bypass Ring', 'ring', SET,
           'Open bypass: a songbird with a blush stone in its wing meets a lavender flower.')
def build_s34_ring_bypass(size=6.0):
    def end_a():
        return bird_parts(0.75, stone=(1.8, 'blush'))
    def end_b():
        L = Layout(); bloom(L, 'L', color='lavender'); sprig(L, 2.6, -2.4, -60, 3.0)
        return union(L.parts), L.seats
    return bypass('s34-ring-bypass', size, end_a, end_b, leaves=False)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s34-cuff-braid', 'Tower Princess Braid Cuff', 'bracelet', SET,
           'A long braid round the cuff, tied with climbing flowers; at the centre two songbirds face a '
           'lavender flower.')
def build_s34_cuff_braid(size=None):
    def lay(L):
        braid(L, 0, -0.9, 132.0, W=3.4)
        bloom(L, 'L', 0, 0.2, 0, 'lavender')
        for i, x in enumerate((-36, -22, 22, 36)):
            bloom(L, 'M', x, -0.6, i * 37, 'blush' if i % 2 == 0 else 'lavender')
        bird(L, -8.6, 2.0, 0, 0.6, perch=True)
        bird(L, 8.6, 2.0, 0, 0.6, perch=True, flip=True)
        for sgn in (-1, 1):
            sprig(L, sgn * 14.0, 1.4, 90 - sgn * 60, 3.0)
    return cuff('s34-cuff-braid', lay, w=6.0, t=1.6)


@set_piece('s34-bangle-braid', 'Braid Bangle', 'bracelet', SET,
           'Closed bangle braided all the way round, tied with four little flowers.')
def build_s34_bangle_braid(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        C = 2 * math.pi * R
        n = 4
        for i in range(n):
            x = i * C / n - C / 2 + C / (2 * n)
            bloom(L, 'M', x, 0, i * 40, 'lavender' if i % 2 else 'blush')
            braid(L, x + C / (2 * n), 0, C / n - 3.2, W=2.8)
    return bangle('s34-bangle-braid', lay, w=2.6, t=1.6)


@set_piece('s34-chain-bracelet', 'Songbird Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a songbird perched on a braid (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s34_chain_bracelet(size=None):
    def lay(L):
        braid(L, 0, -1.9, 9.0, W=2.0)
        bird(L, 0.2, 0.3, 0, 0.66, perch=True, stone=(1.5, 'blush'))
    return station('s34-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s34-pendant', 'Tower Princess Pendant', 'necklace', SET,
           'The tall turret with a white pear on the roof, flowers climbing the wall and a songbird on the eave, '
           'on an 18 in chain.', bom=BOM['necklace18'])
def build_s34_pendant(size=None):
    def lay(L):
        tower(L, 'XL', 0, 0, spire=True)
        vine(L, [(-3.4, 0.6), (-4.4, 2.6), (-3.8, 4.6), (-4.6, 6.4)])
        bloom(L, 'M', -4.6, 1.6, 10, 'blush')
        bloom(L, 'S', -4.6, 5.0, 40, 'lavender')
        sprig(L, -5.2, 3.4, 160, 2.6)
        bird(L, 5.6, 9.6, 0, 0.55, perch=True, flip=True)
    return pendant('s34-pendant', lay)


@set_piece('s34-station-necklace', 'Braid Station Necklace', 'necklace', SET,
           'A braided bar tied with a lavender flower and two blush ones, on a 16 in chain.', bom=BOM['necklace16'])
def build_s34_station_necklace(size=None):
    def lay(L):
        braid(L, 0, 0, 24.0, W=2.6)
        bloom(L, 'M', 0, 0, 0, 'lavender')
        bloom(L, 'S', -7.4, 0, 20, 'blush'); bloom(L, 'S', 7.4, 0, 50, 'blush')
    return station('s34-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s34-studs', 'Little Turret Studs', 'earrings', SET,
           'Turret studs (pair) with a white roof stone and an arched window.', bom=BOM['stud'], qty=2)
def build_s34_studs(size=None):
    return earring('s34-studs', lambda L: tower(L, 'M', 0, 0, centred=True), 'stud')


@set_piece('s34-drops', 'Braid Drops', 'earrings', SET,
           'A short braid hanging from a blush flower, tied at the end with a lavender one (pair, on ear wires).',
           bom=BOM['drop'], qty=2)
def build_s34_drops(size=None):
    def lay(L):
        bloom(L, 'M', 0, 5.2, 0, 'blush')
        braid(L, 0, -0.4, 9.0, W=2.2, rot=90)
        bloom(L, 'S', 0, -5.6, 36, 'lavender')
        sprig(L, 1.3, -7.2, -60, 2.4)
    return earring('s34-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s34-anklet', 'Braid Anklet', 'anklet', SET,
           'Anklet chain with a short braid station tied with two little flowers (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s34_anklet(size=None):
    def lay(L):
        braid(L, 0, 0, 5.4, W=2.0)
        bloom(L, 'S', -4.2, 0, 0, 'blush'); bloom(L, 'S', 4.2, 0, 36, 'lavender')
    return station('s34-anklet', 'anklet', lay)


@set_piece('s34-tiara', 'Tower Princess Tiara', 'tiara', SET,
           'A braided rail rising to five turrets, the tallest crowned with a white pear, flowers climbing '
           'between them and two songbirds, for a stock tiara band.', bom=BOM['tiara'])
def build_s34_tiara(size=None):
    def lay(L):
        braid(L, 0, 3.0, 128.0, W=3.0)
        tower(L, 'XL', 0, 3.4, k=1.5, fin=('pear', (8, 5), 'white'), win=('round', 4, 'lavender'), spire=True)
        for sgn in (-1, 1):
            tower(L, 'L', sgn * 22, 3.4, k=1.45, win=('round', 3, 'lavender'), fin=('pear', (6, 4), 'white'))
            tower(L, 'M', sgn * 40, 3.4, k=1.4, win=('round', 2, 'lavender'), fin=('round', 2.5, 'white'))
            tower(L, 'S', sgn * 54, 3.4, k=1.3, fin=('round', 1.8, 'white'))
            bloom(L, 'L', sgn * 11.2, 5.4, sgn * 20, 'blush')
            bloom(L, 'M', sgn * 31.2, 5.0, sgn * 40, 'lavender')
            bloom(L, 'S', sgn * 47.2, 4.8, 0, 'blush')
            sprig(L, sgn * 13.8, 9.4, 90 - sgn * 30, 3.4)
            sprig(L, sgn * 33.0, 8.4, 90 - sgn * 30, 3.0)
            bird(L, sgn * 30.4, 11.4, 0, 0.75, perch=True, flip=sgn > 0, stone=(1.8, 'blush'))
    return tiara('s34-tiara', lay)
