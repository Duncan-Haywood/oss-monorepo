"""Set s21, "Iris": bearded irises with slim sword leaves, lavender and sapphire with a yellow beard.

One motif, seen from the front as a painter draws it:
  iris   three upright standards (narrow, cupped and lifted, fanned at the top) over three broad,
         ruffled falls that droop down and out; a round stone where they meet and, on the lower
         fall, a tiny 1.5 mm yellow "beard" stone. Scale ladder (fall length, centre stone):
           XL 6.0 mm, 3.0 mm  (statement ring, pendant, cuff and tiara centres)
           L  4.8 mm, 2.5 mm  (toi et moi, bypass, drops, cuff, tiara)
           M  3.8 mm, 2.0 mm  (studs, stations, bangle)       flat petals, bead-set stones in walled collars
           S  3.0 mm, 1.5 mm  (eternity, stacker, anklet)     flat petals, no beard
  stone iris  the same flower drawn in stones (cocktail ring): lavender pear falls, sapphire pear
         standards, a yellow round heart.
  sword  the iris leaf: a slim, slightly curved blade with a raised midrib.
Palette: lavender and sapphire stones, a yellow beard on every iris large enough to carry one.
Flower 'up' (standards) is +y in the local frame.
"""
from pieces import *  # noqa: F401,F403

SET = 's21'
THEME = 'Iris'

IK = dict(XL=1.0, L=0.8, M=0.63, S=0.5)          # scale of the iris relative to XL
ID = dict(XL=3.0, L=2.5, M=2.0, S=1.5)           # centre stone
STANDARD = dict(a=0.6, b=0.35)
FALL = dict(a=0.55, b=0.3, ruffle=0.08, ruffle_n=4)
FALL_FLAT = dict(a=0.55, b=0.3)


def iris_motif(size='M', color='lavender', beard=True):
    """One bearded iris, standards up (+y). Returns (metal, seats) in a flat local frame."""
    k, d = IK[size], ID[size]
    flat = size in ('M', 'S')
    # (angle, length, width, tilt, cup, z, shape)
    stds = [(90, 5.2, 2.5, 20, 0.2, 0.45), (55, 4.6, 2.2, 16, 0.18, 0.3), (125, 4.6, 2.2, 16, 0.18, 0.3)]
    falls = [(270, 6.0, 4.3, 4, 0.08, 0.0), (208, 5.0, 3.5, 6, 0.1, 0.0), (332, 5.0, 3.5, 6, 0.1, 0.0)]
    parts = []
    for ang, Lp, Wp, tilt, cup, z in falls:
        if flat:
            pt = petal3d(Lp * k, Wp * k, 0.95, FALL_FLAT, 0, 0.0, 0.05, False)
        else:
            pt = petal3d(Lp * k, Wp * k, 0.95, FALL, tilt, cup, 0.22, False)
        parts.append(pt.rotate([0, 0, ang]).translate([0, -0.45 * k, 0]))
    for ang, Lp, Wp, tilt, cup, z in stds:
        if flat:
            pt = petal3d(Lp * k, Wp * k, 0.95, STANDARD, 0, 0.0, 0.05, False)
            z = 0.35
        else:
            pt = petal3d(Lp * k, Wp * k, 0.95, STANDARD, tilt, cup, 0.3, k > 0.9)
            z = z * k + 0.2
        parts.append(pt.translate([0, 0, z]).rotate([0, 0, ang]))
    if flat:
        zc = 1.55 + 0.1 * (d - 1.5)   # pave-low: the girdle just over the standards, no tower
        kind = 'bezel'
        zb = 0.43 * d + 1.6 - zc + 0.2  # back boss: walls the bead post and its light hole
        parts.append(M.cylinder(zb + 0.5, 0.36 * d + 0.6, 0.36 * d + 0.6, 32).translate([0, 0, -zb]))
        parts.append(M.cylinder(zc - 0.05, d / 2 + 0.6, d / 2 + 0.6, 40))  # collar: a 0.55 mm wall round the seat
    else:
        zc = 0.9 * k + 0.43 * d + 0.35
        kind = 'prong4'
        parts.append(M.cylinder(zc, 0.36 * d + 0.45, 0.36 * d + 0.45, 32))
    seats = [dict(kind=kind, d=d, pos=(0, 0, zc), color=color)]
    if beard and size != 'S':
        r = d / 2 + (0.55 if not flat else 0.4) + 0.9 + 0.2 * k
        rf = r - 0.45 * k  # distance along the lower fall
        if flat:
            g = 0.95 + 0.25
            parts.append(M.cylinder(1.65, 1.1, 1.1, 24).translate([0, -r, -1.25]))   # boss behind the fall
            parts.append(M.cylinder(g - 0.05, 1.35, 1.35, 32).translate([0, -r, 0]))  # collar round the seat
        else:
            top = 0.95 + rf * math.sin(math.radians(4)) + 0.08 * 6.0 * k * (rf / (6.0 * k)) ** 2
            g = top + 0.45
            parts.append(M.cylinder(g - 0.05, 1.3, 1.3, 32).translate([0, -r, 0]))  # collar round the seat
        seats.append(dict(kind='bead', d=1.5, pos=(0, -r, g), color='yellow'))
    return union(parts), seats


def iris(L, size='M', x=0.0, y=0.0, rot=0.0, color='lavender', z=0.0, beard=True):
    m, s = iris_motif(size, color, beard)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def sword_motif(length=6.0, w=1.5, bend=0.1, rib=True):
    """Iris leaf: slim blade along +x from the origin, curving toward +y, with a raised midrib."""
    out = petal_outline(length, w, a=0.3, b=0.8, base=-0.3)
    m = plate(out, 0.95, refine=None)
    if rib:
        m = union([m, capsule_chain([[0.05 * length, 0, 0.8], [0.8 * length, 0, 0.8]], 0.3, 10)])
    m = m.refine_to_length(0.4)

    def f(P):
        P = np.asarray(P, float).copy()
        x = np.clip(P[:, 0], 0, None)
        P[:, 1] += bend * x * x / length
        return P
    return m.warp_batch(f)


def sword(L, x, y, rot, length=6.0, w=1.5, bend=0.1, rib=True):
    L.put(sword_motif(length, w, bend, rib), x=x, y=y, rot=rot)


def bail_tab(L):
    """A short stem from the lifted top standard down to the bail / ear-wire loop, so they meet in metal
    (the tilted standard's tip otherwise floats over the builder's loop stem)."""
    y = union(L.parts).bounding_box()[4]
    L.put(capsule_chain([[0, y - 2.4, 1.2], [0, y - 0.2, 0.6]], 0.6, 10))


def stone_iris(L, x=0.0, y=0.0, rot=0.0, plate_t=0.95):
    """An iris drawn in stones: three lavender pear falls, three sapphire marquise standards and a
    yellow round heart (the beard)."""
    spec = [('pear', 6, 4, 270, 4.6, 'lavender'), ('pear', 6, 4, 202, 4.7, 'lavender'),
            ('pear', 6, 4, 338, 4.7, 'lavender'),
            ('pear', 5, 3, 90, 4.2, 'sapphire'), ('pear', 5, 3, 46, 4.1, 'sapphire'),
            ('pear', 5, 3, 134, 4.1, 'sapphire')]
    cd = 3.0
    seats, discs, bosses = [], [sg.Point(0, 0).buffer(cd * 0.4 + 0.6)], []
    for shp, pl, pw, a, r, col in spec:
        ca, sa_ = math.cos(math.radians(a)), math.sin(math.radians(a))
        px, py = r * ca, r * sa_
        srot = a + 180 if shp == 'pear' else a
        seats.append(dict(kind='prong', shape=shp, d=(pl, pw), pos=(px, py, plate_t + fz(min(pl, pw)) - 0.3), rot=srot,
                          color=col))
        core = sa.translate(sa.rotate(sa.scale(fancy_outline(shp, pl, pw), 0.5, 0.5, origin=(0, 0)), srot,
                                      origin=(0, 0)), px, py)
        discs.append(core.buffer(0.6))
        bosses.append(core.buffer(0.75))  # boss under each head: the light hole never leaves a thin tube
    seats.append(dict(kind='prong4', d=cd, pos=(0, 0, plate_t + fz(cd) + 0.5), color='yellow'))
    base = so.unary_union(discs).buffer(0.3).buffer(-0.3)
    metal = union([plate(base, plate_t, refine=None),
                   plate(so.unary_union(bosses), 1.6, -1.5, refine=None),
                   M.cylinder(0.8, cd * 0.4 + 0.5, cd * 0.35, 32).translate([0, 0, plate_t - 0.1])])
    L.put(metal, seats, x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s21-ring-statement', 'Iris Statement Ring', 'ring', SET,
           'One large bearded iris, sapphire heart and yellow beard, with a sword leaf down each shoulder.')
def build_s21_ring_statement(size=6.0):
    def lay(L):
        iris(L, 'XL', 0, 0.6, 0, 'sapphire')
        sword(L, 3.4, -0.9, 4, 8.0, 1.7, 0.1)
        sword(L, -3.4, -0.9, 176, 8.0, 1.7, -0.1)
    return ring('s21-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s21-ring-cocktail', 'Iris Jewel Cocktail Ring', 'ring', SET,
           'An iris drawn in stones: lavender pear falls, sapphire pear standards and a yellow heart.')
def build_s21_ring_cocktail(size=6.0):
    return ring('s21-ring-cocktail', lambda L: stone_iris(L, 0, 0.4), size, 'taper', w_top=3.2, t_top=1.9)


@set_piece('s21-ring-eternity', 'Iris Eternity Band', 'ring', SET,
           'Small irises all the way round, lavender and sapphire hearts.')
def build_s21_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        n = 10
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            iris(L, 'S', x, 0, 0, 'lavender' if i % 2 else 'sapphire')
    return ring('s21-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s21-ring-stacker', 'Iris Stacker', 'ring', SET, 'Dainty band with one small iris between two sword leaves.')
def build_s21_ring_stacker(size=6.0):
    def lay(L):
        iris(L, 'S', 0, 0, 0, 'sapphire')
        sword(L, 1.6, -0.6, 0, 4.2, 1.2, 0.08, rib=False)
        sword(L, -1.6, -0.6, 180, 4.2, 1.2, -0.08, rib=False)
    return ring('s21-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s21-ring-bypass', 'Iris Bypass Ring', 'ring', SET,
           'Open bypass ending in an iris at one tip and a smaller iris with a sword leaf at the other.')
def build_s21_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); iris(L, 'L', rot=-90, color='sapphire'); return union(L.parts), L.seats
    def end_b():
        L = Layout(); iris(L, 'M', rot=90, color='lavender'); sword(L, 1.0, -1.6, -40, 4.0, 1.5, 0.1)
        return union(L.parts), L.seats
    return bypass('s21-ring-bypass', size, end_a, end_b, leaves=False, y_sep=3.4)


@set_piece('s21-ring-toi-et-moi', 'Iris Toi et Moi', 'ring', SET,
           'Two irises side by side, one sapphire, one lavender, with a sword leaf between them, on a split shank.')
def build_s21_ring_toi_et_moi(size=6.0):
    def lay(L):
        iris(L, 'L', -3.9, 1.2, 12, 'sapphire')
        iris(L, 'L', 3.9, -1.2, -12, 'lavender')
        sword(L, -3.0, -3.2, 20, 6.0, 1.4, 0.1)
    return ring('s21-ring-toi-et-moi', lay, size, 'split', gap_top=4.4)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s21-cuff', 'Iris Garden Cuff', 'bracelet', SET,
           'Cuff with a row of seven irises, largest at the centre, and a sword leaf trailing from each end.')
def build_s21_cuff(size=None):
    def lay(L):
        for x, s, c in [(-31, 'M', 'lavender'), (-21, 'L', 'lavender'), (-10.8, 'L', 'sapphire'), (0, 'XL', 'sapphire'),
                        (10.8, 'L', 'sapphire'), (21, 'L', 'lavender'), (31, 'M', 'lavender')]:
            iris(L, s, x, 0.4, 0, c)
        for x in (-36.5, 36.5):
            sword(L, x, -0.4, 0 if x > 0 else 180, 6.5, 1.5, 0.08 if x > 0 else -0.08)
    return cuff('s21-cuff', lay, w=4.2, t=1.7)


@set_piece('s21-bangle', 'Iris Bangle', 'bracelet', SET,
           'Slim closed bangle with six small irises spaced round it, each with a sword leaf.')
def build_s21_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n = 6
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            iris(L, 'M', x, 0, 0, 'lavender' if i % 2 else 'sapphire')
            sword(L, x + 1.6, -0.4, 0, 5.0, 1.3, 0.06, rib=False)
    return bangle('s21-bangle', lay, w=2.6, t=1.6)


@set_piece('s21-chain-bracelet', 'Iris Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one iris station and its sword leaf (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s21_chain_bracelet(size=None):
    return station('s21-chain-bracelet', 'bracelet',
                   lambda L: (iris(L, 'M', 0, 0.4, 0, 'sapphire'), sword(L, 1.2, -1.6, -10, 4.4, 1.3, 0.1, rib=False)))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s21-pendant', 'Iris Pendant', 'necklace', SET,
           'Large bearded iris above a fan of three sword leaves, on an 18 in chain.', bom=BOM['necklace18'])
def build_s21_pendant(size=None):
    def lay(L):
        iris(L, 'XL', 0, 0, 0, 'sapphire')
        sword(L, 0.5, -2.2, -98, 10.0, 2.0, -0.12)
        sword(L, -0.5, -2.2, -74, 8.0, 1.8, 0.1)
        sword(L, 0.9, -2.2, -118, 6.5, 1.6, -0.1)
        bail_tab(L)
    return pendant('s21-pendant', lay)


@set_piece('s21-station-necklace', 'Iris Station Necklace', 'necklace', SET,
           'Bar of three irises, lavender, sapphire, lavender, on a 16 in chain.', bom=BOM['necklace16'])
def build_s21_station_necklace(size=None):
    return station('s21-station-necklace', 'necklace',
                   lambda L: (iris(L, 'M', -6.2, -0.3, 0, 'lavender'), iris(L, 'L', 0, 0.2, 0, 'sapphire'),
                              iris(L, 'M', 6.2, -0.3, 0, 'lavender')))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s21-studs', 'Iris Studs', 'earrings', SET, 'Small bearded iris studs (pair) with sapphire hearts.',
           bom=BOM['stud'], qty=2)
def build_s21_studs(size=None):
    return earring('s21-studs', lambda L: iris(L, 'M', 0, 0, 0, 'sapphire'), 'stud')


@set_piece('s21-drops', 'Iris Drops', 'earrings', SET,
           'An iris on a pair of sword leaves, hanging from ear wires (pair).', bom=BOM['drop'], qty=2)
def build_s21_drops(size=None):
    def lay(L):
        iris(L, 'L', 0, 0, 0, 'lavender')
        sword(L, 0.3, -1.9, -95, 6.5, 1.5, -0.1)
        bail_tab(L)
    return earring('s21-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s21-anklet', 'Iris Anklet', 'anklet', SET,
           'Anklet chain with a station of two small irises (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s21_anklet(size=None):
    return station('s21-anklet', 'anklet',
                   lambda L: (iris(L, 'S', -2.7, 0, 0, 'lavender'), iris(L, 'S', 2.7, 0, 0, 'sapphire')))


@set_piece('s21-tiara', 'Iris Tiara', 'tiara', SET,
           'Nine irises on stems among rising sword leaves, the tallest and largest at the centre.',
           bom=BOM['tiara'])
def build_s21_tiara(size=None):
    def lay(L):
        xs = [-54, -40.5, -27, -13.5, 0, 13.5, 27, 40.5, 54]
        size_of = lambda ax: 'XL' if ax == 0 else 'L' if ax <= 27 else 'M'
        hs = {0: 21.0, 13.5: 17.5, 27: 14.5, 40.5: 11.0, 54: 8.5}
        for x in xs:
            ax = abs(x)
            s, h = size_of(ax), hs[ax]
            # each iris on its stem, with a sword leaf either side of it rising from the rail
            L.put(capsule_chain([[x, 1.2, 0.5], [x, h - 2.0, 0.5]], 0.6, 10))
            for sgn in (-1, 1):
                sword(L, x + sgn * 0.9, 1.4, 90 - sgn * 13, h * 0.84, 1.8, sgn * 0.05)  # tips tuck under the falls: braces the stem
            iris(L, s, x, h, 0, 'sapphire' if s != 'M' else 'lavender', z=0.3)
        for i in range(len(xs) - 1):
            xm = (xs[i] + xs[i + 1]) / 2
            hm = (hs[abs(xs[i])] + hs[abs(xs[i + 1])]) / 2
            sword(L, xm, 1.2, 90, hm * 0.78, 2.0, 0.0)          # tall blade between two irises
    return tiara('s21-tiara', lay)
