"""Set s31, "Mille-fleurs": a dense field of many tiny different flowers, like the flowery ground of a
medieval mille-fleurs tapestry. Five little species, each with its own stone colour, are packed
edge to edge and joined underneath by fine stems, with tiny leaves tucked into the gaps.

Species (all flat florets, so the small petals cast cleanly):
  rose    five soft-heart petals, pink eye          violet  four round petals, lavender eye
  daisy   eight slim petals, yellow eye             pinks   six round petals, peach eye
  star    five pointed petals, aqua eye
Scale ladder (petal length, eye):
  XL  heart-petal blossom 5.0 mm petals, 4 mm pink centre   (statement ring, pendant, tiara centre)
  L   floret 3.2 mm petals, 2.5 mm eye                       (focal flowers of each field)
  M   floret 2.7 mm petals, 2.0 mm eye                       (the body of every field)
  S   floret 2.2 mm petals, 1.5 mm eye                       (fillers, stackers, small fields)
Every piece is the same field cut to a different outline: oval, band, roundel, bar, teardrop, arch.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import shapely.geometry as sg
import shapely.affinity as sa
from pieces import *  # noqa: F401,F403

SET = 's31'
THEME = 'Mille-fleurs'

SIZE = dict(L=(3.2, 2.5), M=(2.7, 2.0), S=(2.2, 1.5))
# species: petals, petal shape, width factor, eye colour
SPECIES = dict(
    rose=(5, None, 0.92, 'pink'),
    daisy=(8, DAISY, 0.52, 'yellow'),
    star=(5, POINT, 0.72, 'aqua'),
    violet=(4, ROUND, 1.0, 'lavender'),
    pinks=(6, ROUND, 0.74, 'peach'),
)
ORDER = ('rose', 'violet', 'daisy', 'pinks', 'star')


def flower(L, species, size, x=0.0, y=0.0, rot=0.0, color=None, stone=True, t=0.95):
    """stone=False gives a polished metal eye (fewer drilled seats in dense fields, and a texture contrast)."""
    n, shape, wf, eye = SPECIES[species]
    pl, d = SIZE[size]
    m, s = floret(d if stone else None, 'bezel', color or eye, n, pl, pl * wf, shape=shape, t=t)
    L.put(m, s, x=x, y=y, rot=rot)


def big_bloom(L, x=0.0, y=0.0, rot=0.0, color='pink'):
    m, s = blossom(4.0, 'prong4', color, 5, 5.0, 4.4, HEART, 12)
    L.put(m, s, x=x, y=y, rot=rot)


def stem(L, a, b, r=0.46, trim=1.9):
    """Fine stem joining two flowers under their petals (reads as a little vine in the gaps).
    It stops `trim` mm short of each flower's centre so the stone seats never cut through it."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    d = math.hypot(dx, dy)
    if d <= 2 * trim + 0.4:
        return
    ux, uy = dx / d, dy / d
    L.put(capsule_chain([[a[0] + ux * trim, a[1] + uy * trim, 0.5], [b[0] - ux * trim, b[1] - uy * trim, 0.5]], r, 10))


FLAT_T = 1.15  # flat pieces have no shank behind the seats: a little more metal round each one
R_OF = dict(XL=4.6, L=3.2, M=2.7, S=2.2)


def field(L, region, seed=1, mix=(('M', 3), ('S', 2)), focal=(), k=(0.86, 1.0), leaves=True,
          tries=3000, species=ORDER, margin=0.35, stems=True, metal_every=3, t=0.95):
    """Greedy mille-fleurs packing inside a shapely region.
    focal: list of (x, y, size or 'XL', species) placed first. Each new flower grows off an existing one
    at (r1 + r2) * k and is joined to it by a stem, so the field is always one connected tree.
    Returns the placed list [(x, y, r, species, size)]."""
    rng = np.random.default_rng(seed)
    placed = []
    sizes = [s for s, w in mix for _ in range(w)]
    cnt = 0
    for (x, y, sz, sp) in focal:
        if sz == 'XL':
            big_bloom(L, x, y, rng.uniform(0, 72))
        else:
            flower(L, sp, sz, x, y, rng.uniform(0, 360), t=t)
        if placed and stems:
            px, py = min(placed, key=lambda p: math.hypot(p[0] - x, p[1] - y))[:2]
            stem(L, (px, py), (x, y))
        placed.append((x, y, R_OF[sz], sp, sz))
    if not placed:
        c = region.representative_point()
        sz = sizes[0]
        sp = species[0]
        flower(L, sp, sz, c.x, c.y, 0)
        placed.append((c.x, c.y, R_OF[sz], sp, sz))
    for _ in range(tries):
        par = placed[rng.integers(len(placed))]
        sz = sizes[rng.integers(len(sizes))]
        r = R_OF[sz]
        ang = rng.uniform(0, 2 * math.pi)
        dist = (par[2] + r) * rng.uniform(*k)
        x, y = par[0] + dist * math.cos(ang), par[1] + dist * math.sin(ang)
        if not region.contains(sg.Point(x, y).buffer(r * margin)):
            continue
        if any(math.hypot(x - p[0], y - p[1]) < (p[2] + r) * k[0] for p in placed):
            continue
        # species differs from its nearest neighbours where possible: a tapestry, not a bed of one flower
        near = {p[3] for p in placed if math.hypot(x - p[0], y - p[1]) < (p[2] + r) * 1.3}
        opts = [s for s in species if s not in near] or list(species)
        sp = opts[cnt % len(opts)]
        cnt += 1
        flower(L, sp, sz, x, y, rng.uniform(0, 360), stone=not (sz == 'S' and metal_every and cnt % metal_every == 0), t=t)
        if stems:
            stem(L, par[:2], (x, y))
        placed.append((x, y, r, sp, sz))
    if leaves:
        for _ in range(tries // 3):
            par = placed[rng.integers(len(placed))]
            ang = rng.uniform(0, 2 * math.pi)
            bx, by = par[0] + (par[2] * 0.55) * math.cos(ang), par[1] + (par[2] * 0.55) * math.sin(ang)
            tx, ty = bx + 2.6 * math.cos(ang), by + 2.6 * math.sin(ang)
            mx, my = (bx + tx) / 2 + 0.6 * math.cos(ang), (by + ty) / 2 + 0.6 * math.sin(ang)
            if not region.contains(sg.Point(tx, ty)):
                continue
            if any(math.hypot(mx - p[0], my - p[1]) < p[2] + 0.4 and p is not par for p in placed):
                continue
            if any(math.hypot(tx - p[0], ty - p[1]) < p[2] + 0.2 for p in placed):
                continue
            L.put(leaf(2.6, 1.4), x=bx, y=by, rot=math.degrees(ang))
            placed.append((mx, my, 1.0, 'leaf', 'S'))
    return placed


def oval(w, h):
    return sa.scale(sg.Point(0, 0).buffer(1.0, 64), w / 2, h / 2)


def rect(w, h, cx=0.0, cy=0.0):
    return sg.box(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)


# ------------------------------------------------------------------ rings (6)

@set_piece('s31-ring-statement', 'Mille-fleurs Statement Ring', 'ring', SET,
           'A big heart-petal blossom with a 4 mm pink centre, set in a collar of tiny mixed florets.')
def build_s31_ring_statement(size=6.0):
    def lay(L):
        field(L, oval(19, 13), seed=4, mix=(('S', 1),), focal=[(0, 0, 'XL', 'rose')], leaves=True)
    return ring('s31-ring-statement', lay, size, 'taper', w_top=3.2)


@set_piece('s31-ring-tapestry', 'Mille-fleurs Tapestry Cocktail Ring', 'ring', SET,
           'An oval cocktail ring densely woven with roses, violets, daisies, pinks and stars in five stone colours.')
def build_s31_ring_tapestry(size=6.0):
    def lay(L):
        field(L, oval(17.5, 13), seed=11, mix=(('M', 1), ('S', 3)), focal=[(0, 0, 'L', 'rose')], k=(0.8, 0.92),
              tries=4000)
    return ring('s31-ring-tapestry', lay, size, 'split', gap_top=4.0)


@set_piece('s31-ring-half-eternity', 'Mille-fleurs Half Eternity', 'ring', SET,
           'A half eternity of little florets, every one a different flower and stone colour.')
def build_s31_ring_half_eternity(size=6.0):
    def lay(L):
        n = 7
        for i in range(n):
            x = (i - (n - 1) / 2) * 4.1
            flower(L, ORDER[i % 5], 'S', x, 0, i * 37)
            if i:
                stem(L, (x - 4.1, 0), (x, 0))
    return ring('s31-ring-half-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.5, t_top=1.5)


@set_piece('s31-ring-stacker', 'Mille-fleurs Posy Stacker', 'ring', SET,
           'Dainty band with a tiny posy: a violet between a rose and a star, with two leaves.')
def build_s31_ring_stacker(size=6.0):
    def lay(L):
        flower(L, 'violet', 'S', 0, 0.3, 45)
        flower(L, 'rose', 'S', -3.9, -0.3, 10); flower(L, 'star', 'S', 3.9, -0.3, 80)
        L.put(leaf(2.4, 1.3), x=-5.4, y=0.6, rot=165); L.put(leaf(2.4, 1.3), x=5.4, y=0.6, rot=15)
    return ring('s31-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s31-ring-bypass', 'Mille-fleurs Bypass Ring', 'ring', SET,
           'Open bypass ring whose two ends each finish in a little posy of three different florets.')
def build_s31_ring_bypass(size=6.0):
    def posy(main, a, b, seed):
        L = Layout()
        field(L, oval(12, 10.5), seed=seed, mix=(('S', 1),), focal=[(0, 0, 'M', main)], species=(a, b, main),
              k=(0.84, 0.95), tries=600)
        return union(L.parts), L.seats
    return bypass('s31-ring-bypass', size, lambda: posy('rose', 'daisy', 'violet', 3),
                  lambda: posy('star', 'pinks', 'rose', 5), leaves=False)


@set_piece('s31-ring-meadow-band', 'Mille-fleurs Meadow Band', 'ring', SET,
           'A wide band whose whole top is a strip of flowery tapestry, florets of all five kinds packed edge to edge.')
def build_s31_ring_meadow_band(size=6.0):
    def lay(L):
        field(L, rect(24, 8.4), seed=22, mix=(('M', 2), ('S', 1)), focal=[(0, 0, 'L', 'rose')], k=(0.8, 0.92),
              tries=4000, metal_every=2)
    return ring('s31-ring-meadow-band', lay, size, 'slim', w_bot=2.2, w_top=5.0, t_bot=1.5, t_top=1.5)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s31-cuff-tapestry', 'Mille-fleurs Tapestry Cuff', 'bracelet', SET,
           'A cuff whose front is a woven field of tiny mixed flowers, tapering to fine sprigs at the sides.')
def build_s31_cuff_tapestry(size=None):
    def lay(L):
        xs = np.linspace(-34, 34, 120)
        top = 3.6 + 2.0 * np.cos(xs / 34 * math.pi / 2)
        reg = sg.Polygon(list(zip(xs, top)) + list(zip(xs[::-1], -top[::-1])))
        field(L, reg, seed=31, mix=(('M', 2), ('S', 2)), focal=[(0, 0, 'L', 'rose')], tries=6000)
    return cuff('s31-cuff-tapestry', lay, w=5.0, t=1.6)


@set_piece('s31-bangle-posies', 'Mille-fleurs Posy Bangle', 'bracelet', SET,
           'Slim closed bangle with eight little posies of mixed florets round it.')
def build_s31_bangle_posies(size=None):
    def lay(L):
        for i in range(8):
            R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            a, b = ORDER[i % 5], ORDER[(i + 2) % 5]
            flower(L, a, 'M', x, 0, i * 40)
            flower(L, b, 'S', x + 4.0, 0.9, i * 23)
            flower(L, ORDER[(i + 4) % 5], 'S', x - 4.0, -0.9, i * 51)
            stem(L, (x - 4.0, -0.9), (x + 4.0, 0.9))
    return bangle('s31-bangle-posies', lay, w=2.6, t=1.6)


@set_piece('s31-chain-bracelet', 'Mille-fleurs Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one little tapestry patch of florets as its station (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s31_chain_bracelet(size=None):
    return station('s31-chain-bracelet', 'bracelet',
                   lambda L: field(L, oval(13, 8.4), seed=42, mix=(('S', 1),), focal=[(0, 0, 'M', 'violet')],
                                   k=(0.8, 0.9), tries=1200, metal_every=2, t=FLAT_T))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s31-pendant', 'Mille-fleurs Roundel Pendant', 'necklace', SET,
           'A round tapestry medallion: a big pink blossom ringed by tiny mixed florets, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s31_pendant(size=None):
    return pendant('s31-pendant', lambda L: field(L, sg.Point(0, 0).buffer(10.5, 64), seed=52,
                                                  mix=(('M', 1), ('S', 2)), focal=[(0, 0, 'XL', 'rose')], tries=4000,
                                                  k=(0.8, 0.92), metal_every=2, t=FLAT_T))


@set_piece('s31-station-necklace', 'Mille-fleurs Bar Necklace', 'necklace', SET,
           'A slim bar of tapestry florets on a 16 in chain (loops at each end).', bom=BOM['necklace16'])
def build_s31_station_necklace(size=None):
    return station('s31-station-necklace', 'necklace',
                   lambda L: field(L, rect(26, 7.4), seed=62, mix=(('M', 1), ('S', 2)),
                                   focal=[(0, 0, 'M', 'rose')], k=(0.8, 0.9), tries=3000,
                                   metal_every=2, t=FLAT_T))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s31-studs', 'Mille-fleurs Posy Studs', 'earrings', SET,
           'Tiny posy studs (pair): a pink-eyed rose with a violet and a polished metal star tucked beside it.', bom=BOM['stud'], qty=2)
def build_s31_studs(size=None):
    def lay(L):
        flower(L, 'rose', 'M', 0, 0, 0, t=FLAT_T)
        flower(L, 'violet', 'S', 3.7, 2.0, 20, t=FLAT_T); flower(L, 'star', 'S', 3.4, -2.4, 60, stone=False, t=FLAT_T)
        stem(L, (0, 0), (3.7, 2.0)); stem(L, (0, 0), (3.4, -2.4))
    return earring('s31-studs', lay, 'stud')


@set_piece('s31-drops', 'Mille-fleurs Teardrop Drops', 'earrings', SET,
           'Teardrop drops (pair) woven with tiny florets, on ear wires.', bom=BOM['drop'], qty=2)
def build_s31_drops(size=None):
    def lay(L):
        reg = sg.Point(0, -3).buffer(6.2, 64).union(sg.Polygon([(-4.2, 1.5), (4.2, 1.5), (0, 8.5)])).buffer(0.8)
        field(L, reg, seed=71, mix=(('S', 1),), focal=[(0, -3.2, 'M', 'rose')], tries=1500,
              k=(0.8, 0.92), metal_every=2, t=FLAT_T)
    return earring('s31-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s31-anklet', 'Mille-fleurs Anklet', 'anklet', SET,
           'Anklet chain with a little strip of florets as its station (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s31_anklet(size=None):
    return station('s31-anklet', 'anklet',
                   lambda L: field(L, rect(16, 5.2), seed=81, mix=(('S', 1),), focal=[(0, 0, 'S', 'daisy')],
                                   k=(0.8, 0.92), tries=1000, leaves=False, metal_every=2, t=FLAT_T))


@set_piece('s31-tiara', 'Mille-fleurs Tiara', 'tiara', SET,
           'A tapestry arch of tiny mixed flowers rising to a big pink blossom, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s31_tiara(size=None):
    def lay(L):
        xs = np.linspace(-60, 60, 200)
        top = 6.0 + 15.0 * np.cos(xs / 60 * math.pi / 2) ** 2
        reg = sg.Polygon(list(zip(xs, top)) + [(60, 1.0), (-60, 1.0)])
        placed = field(L, reg, seed=91, mix=(('M', 2), ('S', 2)),
                       focal=[(0, 14.5, 'XL', 'rose'), (0, 6.2, 'L', 'violet')], tries=9000,
                       metal_every=2, t=FLAT_T)
        # every flower in the bottom row is also tied to the rail
        for x, y, r, sp, sz in placed:
            if sp != 'leaf' and y - r < 3.0:
                L.put(capsule_chain([[x, 1.2, 0.5], [x, y, 0.5]], 0.46, 10))
    return tiara('s31-tiara', lay)
