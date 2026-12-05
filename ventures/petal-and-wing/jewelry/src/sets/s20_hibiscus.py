"""Set s20, "Hibiscus": big five-petal tropical blooms with the long beaded stamen column.

Every bloom has five broad, overlapping, softly ruffled petals (each with a radiating vein groove)
around a jewelled throat, and the hibiscus signature: a beaded silver column that springs from the
throat and arches out over one petal, tipped with a tiny yellow "pollen" stone. Glossy, lightly
serrated leaves and pear-stone buds fill in. Palette: pink and peach stones, ruby throats on the
big blooms, yellow column tips; vivid and summery.
Scale ladder of one motif family:
  XL  hibiscus  petals 6.2 mm, 4 mm centre, column with 3 beads + 1.5 mm tip stone (statement, pendant, cuff, tiara)
  L   hibiscus  petals 5.0 mm, 3 mm centre, column with 2 beads + 1.5 mm tip stone
  M   hibiscus  petals 3.8 mm, 2 mm centre, short column with a metal bead tip
  S   floret    5 flat petals 2.6 mm, 1.5 mm centre (bands, accents)
  bud           a pear stone (6x4 / 5x3) in prongs, cupped by two sepals
The bud sits on a solid pear-shaped calyx that reaches down to the prong head's base plate: without it
the seat's light hole left thin walls under flat pieces (pendant, station necklace: 9-18% thin surface).
All 15 pieces pass `jtool.py check` (2026-12-01).
"""
import math
import shapely.affinity as sa
from pieces import *  # noqa: F401,F403

SET = 's20'
THEME = 'Hibiscus'

# petal shape: broad obovate petal, widest near the tip, with a soft ruffled rim
HIBI = dict(a=0.42, b=0.2, ruffle=0.07, ruffle_n=6)
#           petal L, W,  centre d, column reach, rise, beads, tip stone d
HSCALE = dict(XL=(6.2, 5.8, 4.0, 4.3, 2.1, 3, 1.5),
              L=(5.0, 4.7, 3.0, 3.5, 1.8, 2, 1.5),
              M=(3.8, 3.6, 2.0, 2.6, 1.3, 1, 0.0),
              S=(2.6, 2.4, 1.5, 0.0, 0.0, 0, 0.0))


def _column(r0, z0, reach, rise, beads, tip_d, wire_r=0.45):
    """the stamen column: a wire arching out along +x from (r0, 0, z0), beads along it, and either a
    tiny bead-set stone or a granulated metal knob at the tip. Returns (metal, seats)."""
    n = 10
    pts = []
    for i in range(n + 1):
        s = i / n
        pts.append([r0 + reach * s, 0.0, z0 + rise * math.sin(s * math.pi / 2) - 0.25 * s * s])
    parts = [capsule_chain(pts, wire_r, 10)]
    for k in range(beads):
        s = (k + 1) / (beads + 1) * 0.8
        x = r0 + reach * s
        z = z0 + rise * math.sin(s * math.pi / 2) - 0.25 * s * s
        parts.append(M.sphere(0.62, 14).translate([x, 0, z]))
    tx, tz = pts[-1][0], pts[-1][2]
    seats = []
    # pollen granules round the tip
    for a in range(0, 360, 72):
        ca, sa_ = math.cos(math.radians(a)), math.sin(math.radians(a))
        parts.append(M.sphere(0.42, 12).translate([tx - 0.5 + 0.2 * ca, 0.62 * sa_, tz + 0.62 * ca]))
    if tip_d:
        seats.append(dict(kind='bead', d=tip_d, pos=(tx + 0.35, 0, tz + 0.55), color='yellow'))
    else:
        parts.append(M.sphere(0.6, 14).translate([tx + 0.2, 0, tz + 0.15]))
    return union(parts), seats


def hibiscus(size='L', color='pink', column=True, col=36.0):
    """one hibiscus bloom, centred at the origin, its column arching out over the petal at angle `col`
    (degrees from +x; petals sit at 36 + 72k). Returns (metal, seats)."""
    pl, pw, d, reach, rise, beads, tip = HSCALE[size]
    if size == 'S':
        return floret(d, 'bezel', color, 5, pl, pw)
    kind = 'prong4' if d >= 2.5 else 'bezel'
    layers = [dict(n=5, L=pl, W=pw, t=0.95, tilt=11 if size != 'M' else 6, cup=0.16, cross=0.18,
                   shape=HIBI, groove=pw > 2.4, rot=36)]
    zc = 0.45 + 0.43 * d + 0.3
    m, seats = flower3d(layers, dict(d=d, kind=kind, color=color, z=zc))
    if column:
        c, cs = _column(d / 2 + 0.2, zc - 0.25 * d, reach, rise, beads, tip)
        Lc = Layout(); Lc.put(c, cs, rot=col)
        m = union([m] + Lc.parts)
        seats = list(seats) + Lc.seats
    return m, seats


def hib(L, size='L', x=0.0, y=0.0, rot=0.0, color='pink', column=True, col=36.0):
    m, s = hibiscus(size, color, column, col)
    L.put(m, s, x=x, y=y, rot=rot)


def gleaf(L, x, y, rot, length=4.2):
    """glossy hibiscus leaf: broad, lightly serrated."""
    L.put(leaf(length, length * 0.6, serrate=0.08 if length >= 3.5 else 0.0), x=x, y=y, rot=rot)


def bud(L, x=0.0, y=0.0, rot=0.0, big=True, color='peach'):
    """a hibiscus bud: pear stone (point outward along +x) in prongs, cupped by two sepal leaves."""
    pd = (6, 4) if big else (5, 3)
    cx = pd[0] * 0.18
    zc = 0.43 * pd[1] + 0.95
    # solid calyx under the pear: the head's base and the seat's light hole sit in thick metal
    calyx = sa.translate(sa.scale(fancy_outline('pear', pd[0], pd[1], 64), 0.85, 0.85, origin=(0, 0)), cx, 0)
    zb = zc - (0.43 * pd[1] + 0.6) - 1.8          # bottom of the prong head's base plate
    m = [plate(calyx, 1.0 - zb, zb, refine=None)]
    for sgn in (-1, 1):
        m.append(leaf3d(pd[0] * 0.55, pd[1] * 0.5, 0.95, 0.0, 6, 0.2, veins=False)
                 .rotate([0, 0, 180 + sgn * 28]).translate([-0.6, sgn * 0.3, 0]))
    seats = [dict(kind='prong', shape='pear', d=pd, pos=(cx, 0, zc), rot=0, color=color)]
    L.put(union(m), seats, x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s20-ring-statement', 'Hibiscus Statement Ring', 'ring', SET,
           'One big hibiscus with a 4 mm pink centre, a beaded stamen column tipped in yellow, and a leaf on each shoulder.')
def build_s20_ring_statement(size=6.0):
    def lay(L):
        hib(L, 'XL', 0, 0, 0)
        gleaf(L, 7.4, -1.2, -15, 4.2); gleaf(L, -7.4, 1.2, 165, 4.2)
    return ring('s20-ring-statement', lay, size, 'taper', w_top=3.2)


@set_piece('s20-ring-cocktail', 'Hibiscus Cocktail Ring', 'ring', SET,
           'A large hibiscus flanked by two peach pear-stone buds and glossy leaves, on a split shank.')
def build_s20_ring_cocktail(size=6.0):
    def lay(L):
        hib(L, 'L', 0, 0.4, 0, 'pink', col=108)
        bud(L, 5.6, -1.6, -25, big=False); bud(L, -5.6, -1.6, 205, big=False)
        gleaf(L, 4.6, 2.6, 35, 3.4); gleaf(L, -4.6, 2.6, 145, 3.4)
    return ring('s20-ring-cocktail', lay, size, 'split', gap_top=4.2)


@set_piece('s20-ring-eternity', 'Hibiscus Eternity Band', 'ring', SET,
           'Little hibiscus florets all the way round, pink and peach in turn.')
def build_s20_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        n = 12
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            hib(L, 'S', x, 0, i * 31, 'pink' if i % 2 else 'peach')
    return ring('s20-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s20-ring-stacker', 'Hibiscus Stacker', 'ring', SET,
           'Dainty band with one small hibiscus, its tiny beaded column, and a leaf each side.')
def build_s20_ring_stacker(size=6.0):
    def lay(L):
        hib(L, 'M', 0, 0, 0, 'peach', col=36)
        gleaf(L, 4.4, -0.8, -12, 3.0); gleaf(L, -4.4, 0.8, 168, 3.0)
    return ring('s20-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.9, t_bot=1.4, t_top=1.5)


@set_piece('s20-ring-bypass', 'Hibiscus Bypass Ring', 'ring', SET,
           'Open bypass: a hibiscus in bloom at one end, a peach pear-stone bud on a leaf at the other.')
def build_s20_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); hib(L, 'L', 0, 0, 0, 'pink', col=108); return union(L.parts), L.seats
    def end_b():
        L = Layout(); bud(L, 0, 0, 90, big=True); gleaf(L, 1.4, -1.4, -40, 3.4); return union(L.parts), L.seats
    return bypass('s20-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s20-ring-toi-et-moi', 'Hibiscus Toi et Moi', 'ring', SET,
           'Two small hibiscus, pink and peach, side by side with their columns reaching opposite ways.')
def build_s20_ring_toi_et_moi(size=6.0):
    def lay(L):
        hib(L, 'M', -3.3, 1.0, 0, 'pink', col=108)
        hib(L, 'M', 3.3, -1.0, 180, 'peach', col=108)
    return ring('s20-ring-toi-et-moi', lay, size, 'split', gap_top=3.6)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s20-cuff-lei', 'Hibiscus Lei Cuff', 'bracelet', SET,
           'Cuff with a lei of graduated hibiscus, leaves and buds across the top, a big bloom at the centre.')
def build_s20_cuff_lei(size=None):
    def lay(L):
        hib(L, 'XL', 0, 0, 0, 'pink', col=108)
        hib(L, 'L', -13.5, 0.4, 20, 'peach', col=108); hib(L, 'L', 13.5, -0.4, -20, 'peach', col=36)
        hib(L, 'M', -23.5, 0, 0, 'pink', col=108); hib(L, 'M', 23.5, 0, 0, 'pink', col=36)
        for x, y, r in ((-6.8, -3.8, -150), (6.8, 3.8, 30), (-18.4, 3.0, 150), (18.4, -3.0, -30)):
            gleaf(L, x, y, r, 3.8)
        bud(L, -27.4, 0.4, 180, big=False); bud(L, 27.4, -0.4, 0, big=False)
    return cuff('s20-cuff-lei', lay, w=4.2, t=1.7)


@set_piece('s20-bangle', 'Hibiscus Bangle', 'bracelet', SET,
           'Slim closed bangle ringed with eight small hibiscus and leaves, little florets between.')
def build_s20_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        C = 2 * math.pi * R
        for i in range(8):
            x = (i * C / 8 + math.pi * R) % C - math.pi * R
            hib(L, 'M', x, 0, 0, 'pink' if i % 2 else 'peach', col=36)
            gleaf(L, x - 4.4, -0.5, 192, 3.0)
            xs = x + C / 16
            xs = (xs + math.pi * R) % C - math.pi * R
            hib(L, 'S', xs, 0, i * 29, 'peach' if i % 2 else 'pink')
    return bangle('s20-bangle', lay, w=2.6, t=1.6)


@set_piece('s20-chain-bracelet', 'Hibiscus Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one hibiscus-and-leaf station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s20_chain_bracelet(size=None):
    return station('s20-chain-bracelet', 'bracelet',
                   lambda L: (hib(L, 'M', 0, 0, 0, 'pink', col=36), gleaf(L, -1.6, -2.4, 220, 3.0)))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s20-pendant', 'Hibiscus Pendant', 'necklace', SET,
           'A big hibiscus whose beaded column hangs down over a petal, with a leaf and a bud, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s20_pendant(size=None):
    def lay(L):
        hib(L, 'XL', 0, 0, 234, 'pink', col=36)
        gleaf(L, -4.6, 3.6, 145, 4.4)
        bud(L, 4.6, 3.6, 40, big=False)
    return pendant('s20-pendant', lay)


@set_piece('s20-station-necklace', 'Hibiscus Station Necklace', 'necklace', SET,
           'A hibiscus between two peach buds, on a 16 in chain (stations at each end).', bom=BOM['necklace16'])
def build_s20_station_necklace(size=None):
    def lay(L):
        hib(L, 'L', 0, 0, 234, 'pink', col=36)
        bud(L, -5.4, 0.4, 180, big=False); bud(L, 5.4, 0.4, 0, big=False)
    return station('s20-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s20-studs', 'Hibiscus Studs', 'earrings', SET,
           'Small hibiscus studs (pair) with peach centres and a beaded column.', bom=BOM['stud'], qty=2)
def build_s20_studs(size=None):
    return earring('s20-studs', lambda L: hib(L, 'M', 0, 0, 0, 'peach', col=36), 'stud')


@set_piece('s20-drops', 'Hibiscus Drops', 'earrings', SET,
           'Hibiscus drops (pair) on ear wires, a leaf above and the yellow-tipped column hanging below.',
           bom=BOM['drop'], qty=2)
def build_s20_drops(size=None):
    def lay(L):
        hib(L, 'L', 0, 0, 234, 'pink', col=36)
        gleaf(L, 0.6, 4.6, 80, 3.6)
    return earring('s20-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s20-anklet', 'Hibiscus Anklet', 'anklet', SET,
           'Anklet chain with a hibiscus station between two little florets (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s20_anklet(size=None):
    def lay(L):
        hib(L, 'M', 0, 0, 0, 'pink', col=108)
        hib(L, 'S', -5.2, -0.4, 10, 'peach'); hib(L, 'S', 5.2, -0.4, 40, 'peach')
    return station('s20-anklet', 'anklet', lay)


@set_piece('s20-tiara', 'Hibiscus Tiara', 'tiara', SET,
           'A garland of hibiscus on stems rising to a big centre bloom, with leaves and buds, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s20_tiara(size=None):
    def lay(L):
        spec = [(0, 'XL', 12.5), (-12.5, 'L', 10.0), (12.5, 'L', 10.0), (-23.5, 'M', 7.8), (23.5, 'M', 7.8),
                (-32.5, 'M', 6.6), (32.5, 'M', 6.6), (-41, 'S', 5.0), (41, 'S', 5.0), (-48, 'S', 4.4), (48, 'S', 4.4),
                (-55, 'S', 3.9), (55, 'S', 3.9), (-61.5, 'S', 3.4), (61.5, 'S', 3.4)]
        for x, s, h in spec:
            L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.0, h - 1.0), 0.5]], 0.6, 10))
            if s == 'S':
                hib(L, 'S', x, h, x * 7, 'peach' if abs(x) < 50 else 'pink')
            else:
                # whole bloom turned so its column points up and outward
                hib(L, s, x, h, 54 + (18 if x < 0 else -18 if x > 0 else 0), 'pink' if s != 'M' else 'peach', col=36)
        for x, y, r in ((-6.6, 4.4, 200), (6.6, 4.4, -20), (-18.2, 3.6, 205), (18.2, 3.6, -25),
                        (-28.0, 3.0, 205), (28.0, 3.0, -25)):
            gleaf(L, x, y, r, 4.6)
        for x in (-37.0, 37.0):
            bud(L, x, 8.6, 90 + (20 if x < 0 else -20), big=False)
            L.put(capsule_chain([[x * 0.97, 1.0, 0.5], [x, 7.0, 0.5]], 0.55, 10))
    return tiara('s20-tiara', lay)
