"""Set s01, "Rainbow Pear Blossom".

Theme: flowers whose petals are pastel pear-cut stones (pink, lavender, aqua, yellow, mint, peach), points
inward, around a white round centre, with a polished silver dewdrop bead between each pair of petals.
One motif family at a ladder of scales, so every piece reads as the same rainbow garden:
  XL  5 pear 7x5 petals, 4 mm centre    (statement ring, pendant, tiara centre)
  L   5 pear 6x4 petals, 3 mm centre    (cluster, bypass, tiara)
  M   5 pear 5x3 petals, 2.5 mm centre  (toi et moi, drops, cuff, stations, bangle)
  S   4 pear 5x3 petals, 2 mm centre    (studs, anklet, tiara ends)
  petal  a single pear 'fallen petal' with a dewdrop (stacker, eternity, toi et moi, station bar, pendant)
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import math
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so
from pieces import *  # noqa: F401,F403

SET = 's01'
THEME = 'Rainbow Pear Blossom'
RAINBOW = ['pink', 'lavender', 'aqua', 'yellow', 'mint', 'peach']
# size: (pear L, pear W, petals, petal-centre radius, centre d, dewdrop r)
SCALE = dict(XL=(7, 5, 5, 4.55, 4.0, 0.85), L=(6, 4, 5, 3.75, 3.0, 0.75),
             M=(5, 3, 5, 3.4, 2.5, 0.62), S=(5, 3, 4, 2.75, 2.0, 0.6))
PLATE_T = 0.95
DROP = 0.65  # seat pears lower so each prong head's base sits inside the plate (no thin tube round the light hole)


def rb(i, k=0):
    return RAINBOW[(i + k) % len(RAINBOW)]


def collar(pl, pw, gz, wall=0.95):
    """Solid pear-shaped collar round the lower part of a pear head (library heads have a wall only
    about one prong radius thick round the light hole, which reads as thin metal on 5x3 stones).
    wall: collar wall outside the head's footprint (studs use a slimmer one to stay under 1 g)."""
    m = min(pl, pw)
    z0 = gz - (0.43 * m + 0.6) - 1.8
    g = sa.scale(fancy_outline('pear', pl, pw), 0.42, 0.42, origin=(0, 0)).convex_hull.buffer(wall)
    return plate(g, PLATE_T - z0, z0, refine=None)


def bloom_parts(size='M', k=0, center='white', dew=True, wall=0.95):
    """(metal, seats) of one pear blossom in its own frame. k rotates the rainbow start colour."""
    pl, pw, n, r, cd, dr = SCALE[size]
    seats, discs, dews = [], [sg.Point(0, 0).buffer(cd * 0.4 + 0.6)], []
    for i in range(n):
        a = 360.0 * i / n + 90
        ca, sn = math.cos(math.radians(a)), math.sin(math.radians(a))
        x, y = r * ca, r * sn
        rot = a + 180  # pear point toward the centre
        gz = PLATE_T + fz(pw) - DROP
        seats.append(dict(kind='prong', shape='pear', d=(pl, pw), pos=(x, y, gz), rot=rot, color=rb(i, k)))
        dews.append(collar(pl, pw, gz, wall=wall).rotate([0, 0, rot]).translate([x, y, 0]))
        out = sa.rotate(sa.scale(fancy_outline('pear', pl, pw), 0.55, 0.55, origin=(0, 0)), rot, origin=(0, 0))
        discs.append(sa.translate(out, x, y).buffer(0.6))
        if dew:
            b = math.radians(a + 180.0 / n)
            rd = r + pl * 0.5 + 0.1
            dx, dy = rd * math.cos(b), rd * math.sin(b)
            discs.append(sg.Point(dx, dy).buffer(dr + 0.15))
            discs.append(sg.LineString([(0, 0), (dx, dy)]).buffer(0.55))
            dews.append(M.sphere(dr, 20).scale([1, 1, 0.85]).translate([dx, dy, PLATE_T + dr * 0.55]))
    seats.append(dict(kind='prong4', d=cd, pos=(0, 0, PLATE_T + fz(cd) + 0.5), color=center))
    base = so.unary_union(discs).buffer(0.3).buffer(-0.3)
    metal = union([plate(base, PLATE_T, refine=None),
                   M.cylinder(0.8, cd * 0.4 + 0.5, cd * 0.35, 32).translate([0, 0, PLATE_T - 0.1])] + dews)
    return metal, seats


def bloom(L, size='M', x=0.0, y=0.0, rot=0.0, k=0, center='white', dew=True, wall=0.95):
    m, s = bloom_parts(size, k, center, dew, wall)
    L.put(m, s, x=x, y=y, rot=rot)


def petal(L, x=0.0, y=0.0, rot=0.0, color='pink', d=(5, 3), dew=True):
    """A single 'fallen petal': one pear stone (point toward +x before rot) with a dewdrop at its tip."""
    pl, pw = d
    gz = PLATE_T + fz(pw) - DROP
    seats = [dict(kind='prong', shape='pear', d=(pl, pw), pos=(0, 0, gz), rot=0, color=color)]
    g = sa.scale(fancy_outline('pear', pl, pw), 0.7, 0.7, origin=(0, 0)).buffer(0.7)
    parts = [collar(pl, pw, gz)]
    if dew:
        g = g.union(sg.LineString([(0, 0), (pl / 2 + 0.9, 0)]).buffer(0.55)).union(sg.Point(pl / 2 + 0.9, 0).buffer(0.65))
        parts.append(M.sphere(0.55, 20).scale([1, 1, 0.85]).translate([pl / 2 + 0.9, 0, PLATE_T + 0.3]))
    m = union([plate(g, PLATE_T, refine=None)] + parts)
    L.put(m, seats, x=x, y=y, rot=rot)


def dewdrop(L, x, y, r=0.6, link_to=None):
    """Loose silver dewdrop bead sitting on a small pad (link_to: (x, y) to bar it to)."""
    g = sg.Point(x, y).buffer(r + 0.15)
    if link_to:
        g = g.union(sg.LineString([(x, y), link_to]).buffer(0.5))
    L.put(union([plate(g, PLATE_T, refine=None), M.sphere(r, 20).scale([1, 1, 0.85]).translate([x, y, PLATE_T + r * 0.55])]))


# ------------------------------------------------------------------ rings (6)

@set_piece('s01-ring-statement', 'Rainbow Pear Blossom Statement Ring', 'ring', SET,
           'One big blossom of five pastel 7x5 pear petals round a 4 mm white centre, silver dewdrops between.')
def build_s01_ring_statement(size=6.0):
    return ring('s01-ring-statement', lambda L: bloom(L, 'XL'), size, 'taper', w_top=3.4, t_top=1.9)


@set_piece('s01-ring-cluster', 'Rainbow Pear Blossom Cluster Ring', 'ring', SET,
           'A 6x4 pear blossom with a fallen pear petal and dewdrop sweeping off each shoulder.')
def build_s01_ring_cluster(size=6.0):
    def lay(L):
        bloom(L, 'L', k=1)
        petal(L, 9.2, -1.2, 180 + 15, 'pink')
        petal(L, -9.2, 1.2, 15, 'aqua')
    return ring('s01-ring-cluster', lay, size, 'split', gap_top=4.5)


@set_piece('s01-ring-half-eternity', 'Rainbow Petal Half-eternity Band', 'ring', SET,
           'Four pastel pear petals along the band pointing in to a white 3 mm round, a silver dewdrop at each point.')
def build_s01_ring_half_eternity(size=6.0):
    def lay(L):
        L.put(plate(sg.Point(0, 0).buffer(1.9), PLATE_T, refine=None),
              [dict(kind='prong4', d=3.0, pos=(0, 0, PLATE_T + fz(3.0) - 0.3), color='white')])
        for i, x in enumerate((-13.0, -6.4)):
            petal(L, x, 0, 0, rb(i))
            petal(L, -x, 0, 180, rb(i + 2))
    return ring('s01-ring-half-eternity', lay, size, 'slim', w_bot=2.0, w_top=2.4, t_bot=1.5, t_top=1.6)


@set_piece('s01-ring-stacker', 'Rainbow Dewdrop Stacker', 'ring', SET,
           'Dainty band with one pink pear petal and a white round, a dewdrop either side.')
def build_s01_ring_stacker(size=6.0):
    def lay(L):
        L.put(plate(sg.Point(2.9, 0).buffer(1.5), PLATE_T, refine=None),
              [dict(kind='prong4', d=2.0, pos=(2.9, 0, PLATE_T + fz(2.0)), color='white')])
        petal(L, -1.2, 0, 0, 'pink', dew=False)
        dewdrop(L, 5.6, 0, 0.55, (3.9, 0))
        dewdrop(L, -5.5, 0, 0.55, (-3.2, 0))
    return ring('s01-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s01-ring-bypass', 'Rainbow Pear Blossom Bypass Ring', 'ring', SET,
           'Open bypass wire whose two ends each open into a pear blossom, one large and one small.')
def build_s01_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); bloom(L, 'L', k=0); return union(L.parts), L.seats
    def end_b():
        L = Layout(); bloom(L, 'M', k=3); return union(L.parts), L.seats
    return bypass('s01-ring-bypass', size, end_a, end_b, leaves=False, color='white')


@set_piece('s01-ring-toi-et-moi', 'Rainbow Pear Blossom Toi et Moi', 'ring', SET,
           'Toi et moi: a small pear blossom and the big 8x5 peach pear petal falling from it, a dewdrop between.')
def build_s01_ring_toi_et_moi(size=6.0):
    def lay(L):
        bloom(L, 'M', -5.2, 0.6, 18, k=0)
        petal(L, 5.4, -0.6, 180, 'peach', d=(8, 5), dew=False)
    return ring('s01-ring-toi-et-moi', lay, size, 'taper', w_top=3.2)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s01-cuff', 'Rainbow Pear Blossom Cuff', 'bracelet', SET,
           'Cuff with a large pear blossom between two medium ones, pear petals scattered between.')
def build_s01_cuff(size=None):
    def lay(L):
        bloom(L, 'XL', 0, 0, 0, k=0)
        bloom(L, 'M', -17.5, 0, 20, k=2); bloom(L, 'M', 17.5, 0, -20, k=4)
        petal(L, -10.0, 0.5, 0, 'peach'); petal(L, 10.0, -0.5, 180, 'mint')
        petal(L, -25.5, -0.3, 0, 'lavender'); petal(L, 25.5, 0.3, 180, 'pink')
    return cuff('s01-cuff', lay, w=4.0, t=1.7)


@set_piece('s01-bangle', 'Rainbow Pear Blossom Bangle', 'bracelet', SET,
           'Slim closed bangle with six small pear blossoms spaced round it, each starting the rainbow on a new colour.')
def build_s01_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n = 6
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            bloom(L, 'M', x, 0, i * 12, k=i)
    return bangle('s01-bangle', lay, w=2.8, t=1.6)


@set_piece('s01-chain-bracelet', 'Rainbow Pear Blossom Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one small pear blossom station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s01_chain_bracelet(size=None):
    return station('s01-chain-bracelet', 'bracelet', lambda L: bloom(L, 'M', k=1))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s01-pendant', 'Rainbow Pear Blossom Pendant', 'necklace', SET,
           'Large pear blossom pendant with a single pink pear petal falling below, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s01_pendant(size=None):
    def lay(L):
        bloom(L, 'XL', 0, 0, 0, k=1)
        petal(L, 0, -12.6, 90, 'pink')
    return pendant('s01-pendant', lay)


@set_piece('s01-station-necklace', 'Rainbow Pear Blossom Station Necklace', 'necklace', SET,
           'Bar of a pear blossom between two fallen pear petals pointing in, dewdrops at the tips, on a 16 in chain.',
           bom=BOM['necklace16'])
def build_s01_station_necklace(size=None):
    def lay(L):
        bloom(L, 'M', 0, 0, 0, k=0)
        petal(L, -10.4, 0, 0, 'peach')
        petal(L, 10.4, 0, 180, 'peach')
        dewdrop(L, -14.6, 0, 0.6, (-12.4, 0)); dewdrop(L, 14.6, 0, 0.6, (12.4, 0))
    return station('s01-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s01-studs', 'Rainbow Pear Blossom Studs', 'earrings', SET,
           'Small pear blossom studs (pair): four pastel 5x3 pears round a white centre.', bom=BOM['stud'], qty=2)
def build_s01_studs(size=None):
    return earring('s01-studs', lambda L: bloom(L, 'S', rot=45, k=0, dew=False, wall=0.8), 'stud')


@set_piece('s01-drops', 'Rainbow Pear Blossom Drops', 'earrings', SET,
           'Pear blossom drops (pair) with a single pastel pear petal hanging below, on ear wires.',
           bom=BOM['drop'], qty=2)
def build_s01_drops(size=None):
    def lay(L):
        bloom(L, 'M', 0, 0, 0, k=2)
        petal(L, 0, -9.4, 90, 'lavender')
    return earring('s01-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s01-anklet', 'Rainbow Petal Anklet', 'anklet', SET,
           'Anklet chain with a small pear blossom station flanked by two dewdrops (9 in chain, 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s01_anklet(size=None):
    def lay(L):
        bloom(L, 'S', 0, 0, 45, k=3)
        dewdrop(L, -7.2, 0, 0.6, (-3.0, 0)); dewdrop(L, 7.2, 0, 0.6, (3.0, 0))
    return station('s01-anklet', 'anklet', lay)


@set_piece('s01-tiara', 'Rainbow Pear Blossom Tiara', 'tiara', SET,
           'A garland of pear blossoms rising to a large centre bloom, dewdrops on the stems, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s01_tiara(size=None):
    def lay(L):
        xs = [-54, -40, -26, -13, 0, 13, 26, 40, 54]
        for i, x in enumerate(xs):
            ax = abs(x)
            s = 'XL' if ax == 0 else 'L' if ax <= 13 else 'M' if ax <= 26 else 'S'
            h = {'XL': 16.0, 'L': 12.0, 'M': 9.0, 'S': 6.8}[s]
            bloom(L, s, x, h, x * 3, k=i)
            L.put(capsule_chain([[x, 0.8, 0.5], [x, h - 1.5, 0.5]], 0.6, 10))
        for x in (-33, -19.5, -6.5, 6.5, 19.5, 33, -47, 47):
            hd = 4.5
            L.put(capsule_chain([[x, 0.8, 0.5], [x, hd, 0.5]], 0.5, 8))
            L.put(M.sphere(0.8, 20).scale([1, 1, 0.85]).translate([x, hd + 0.4, 0.6]))
    return tiara('s01-tiara', lay)
