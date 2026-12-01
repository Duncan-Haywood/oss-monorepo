"""Set s29, "Crescent": the classic crescent flower arrangement in silver.

Theme: a moon-shaped sweep of tiny florets and leaves curving round one focal bloom. The sweep is
fullest at its back and tapers to two fine horns of leaves, like a crescent moon, and a fine wire runs
under it along the arc so every floret and leaf holds to the next.
Palette: white focal stones (moonlight), lavender and blush florets, champagne accents.
Scale ladder (the same motif at every size):
  XL  six-petal blossom 5.0 mm petals, 4 mm white centre   (statement ring, pendant, tiara, cuff centre)
  L   six-petal blossom 4.0 mm petals, 3 mm centre         (cluster, bypass, drops, station centre)
  M   flat floret 3.0 mm petals, 2 mm centre               (sweeps on the big pieces, studs, stations)
  S   flat floret 2.3 mm petals, 1.5 mm centre             (sweeps, bands, the small pieces)
  leaf 2.4-3.4 mm, laid along the arc and pointing to the horns.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's29'
THEME = 'Crescent'
SCALE = dict(XL=(5.0, 4.4, 4.0), L=(4.0, 3.6, 3.0), M=(3.0, 2.7, 2.0), S=(2.3, 2.1, 1.5))
RADIUS = dict(XL=4.7, L=3.75, M=2.95, S=2.25)     # outer radius of each bloom size (measured)
SWEEP = ('lavender', 'blush')                      # floret colours along a sweep, alternating
WIRE_R = 0.45                                      # backbone wire: 0.9 mm across


def bloom(L, size='M', x=0.0, y=0.0, rot=0.0, color='white', z=0.0):
    pl, pw, d = SCALE[size]
    k = 'prong4' if d >= 2.5 else 'bezel'
    if size in ('S', 'M'):
        b, bs = floret(d, k, color, 5, pl, pw)          # flat at small sizes: casts cleanly
    else:
        b, bs = blossom(d, k, color, 6, pl, pw, ROUND, 12)
    L.put(b, bs, x=x, y=y, z=z, rot=rot)


def sprig(L, x, y, rot, length=3.0):
    # laid nearly flat along the sweep (low tilt and curl): small leaves stay thick enough to cast
    L.put(leaf3d(length, length * 0.52, 1.0, 0.0, tilt=3, curl=0.12, veins=length >= 3.5), x=x, y=y, rot=rot)


def _width(item):
    if item[0] == 'leaf':
        return item[1] * 1.0
    return RADIUS[item[0]] * 1.72


def sweep(L, cx, cy, R, a_mid, half, colors=SWEEP, wire=True, mirror=True, tight=1.0):
    """A crescent sweep on a circle (centre cx, cy; radius R) centred on angle a_mid (deg).
    `half` lists items from the middle of the sweep out to one horn: 'S'/'M'/'L' florets or
    ('leaf', length). The middle item sits at a_mid; the list is mirrored to the other horn.
    Leaves lie along the arc pointing to their horn. Returns the angular half-span (deg)."""
    items = [(h,) if isinstance(h, str) else h for h in half]
    # a sweep that starts with a leaf has no middle item: two leaves meet at the back, tips apart
    angs = [math.degrees(_width(items[0]) * 0.5 * tight / R) if (items[0][0] == 'leaf' and mirror) else 0.0]
    for a, b in zip(items, items[1:]):
        angs.append(angs[-1] + math.degrees((_width(a) + _width(b)) / 2 * tight / R))
    sides = (1, -1) if mirror else (1,)
    ci = 0
    for sgn in sides:
        for i, (it, da) in enumerate(zip(items, angs)):
            if sgn < 0 and i == 0 and angs[0] == 0.0:
                continue
            a = math.radians(a_mid + sgn * da)
            px, py = cx + R * math.cos(a), cy + R * math.sin(a)
            if it[0] == 'leaf':
                ln = it[1]
                # base a little behind the arc point, leaf along the tangent, curving in with the arc
                tang = math.degrees(a) + sgn * 90 - sgn * math.degrees(ln * 0.45 / R)
                tb = math.radians(tang)
                bx, by = px - math.cos(tb) * ln * 0.35, py - math.sin(tb) * ln * 0.35
                sprig(L, bx, by, tang, ln)
            else:
                bloom(L, it[0], px, py, math.degrees(a) * 1.7 + 11 * i, colors[ci % len(colors)])
                ci += 1
    span = angs[-1] + (math.degrees(_width(items[-1]) * 0.45 / R) if items[-1][0] == 'leaf' else 0)
    if wire:
        a0 = a_mid - (span if mirror else 0) * 0.92
        a1 = a_mid + span * 0.92
        n = max(6, int(abs(a1 - a0) / 8))
        pts = [[cx + R * math.cos(math.radians(a)), cy + R * math.sin(math.radians(a)), 0.45]
               for a in np.linspace(a0, a1, n)]
        L.put(capsule_chain(pts, WIRE_R, 10))
    return span


# ------------------------------------------------------------------ rings (6)

@set_piece('s29-ring-statement', 'Crescent Statement Ring', 'ring', SET,
           'A big six-petal blossom with a 4 mm white centre, cradled by a crescent of lavender and blush '
           'florets and leaves that sweeps round below it.')
def build_s29_ring_statement(size=6.0):
    def lay(L):
        bloom(L, 'XL', 0, 0.9, 30)
        sweep(L, 0, 0.9, 6.1, 270, ['S', 'S', ('leaf', 3.0), ('leaf', 2.8)], tight=0.9)
    return ring('s29-ring-statement', lay, size, 'taper', w_top=3.2)


@set_piece('s29-ring-cluster', 'Crescent Moonstone Cocktail Ring', 'ring', SET,
           'A 7x5 white oval held high in the middle of a full crescent of florets and leaves: the cocktail ring of the set.')
def build_s29_ring_cluster(size=6.0):
    def lay(L):
        sweep(L, 0, 0, 5.6, 270, ['M', 'S', ('leaf', 2.8), 'S', ('leaf', 2.6)])
        L.put(M.cylinder(1.0, 2.6, 2.3, 40).scale([1.25, 1, 1]))
        L.seats.append(dict(kind='prong', shape='oval', d=(7, 5), pos=(0, 0, 1.0 + fz(5) - 0.2),
                            rot=0, color='white'))
    return ring('s29-ring-cluster', lay, size, 'split', gap_top=4.0)


@set_piece('s29-ring-half-eternity', 'Crescent Half-Eternity Band', 'ring', SET,
           'A row of small florets with leaves between, graduating from a lavender centre to fine leaf tips, '
           'bowed like a new moon across the top of a slim band.')
def build_s29_ring_half_eternity(size=6.0):
    def lay(L):
        sweep(L, 0, 46.0, 46.0, 270, ['M', 'S', ('leaf', 2.6), 'S', ('leaf', 2.6), 'S', ('leaf', 2.4)])
    return ring('s29-ring-half-eternity', lay, size, 'slim', w_top=2.2)


@set_piece('s29-ring-stacker', 'Crescent Stacker', 'ring', SET,
           'Dainty band with one white floret and a tiny crescent of leaves curling round it.')
def build_s29_ring_stacker(size=6.0):
    def lay(L):
        bloom(L, 'S', 0, 0.3, 0, 'white')
        sweep(L, 0, 0.3, 3.2, 270, [('leaf', 2.6), ('leaf', 2.4)], wire=False, tight=0.85)
    return ring('s29-ring-stacker', lay, size, 'slim', w_bot=1.7, w_top=2.0, t_bot=1.45, t_top=1.6)


@set_piece('s29-ring-bypass', 'Crescent Bypass Ring', 'ring', SET,
           'Open bypass: a white-centred blossom on one end, a little lavender crescent of floret and leaves on the other.')
def build_s29_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); bloom(L, 'L', 0, 0, 30, 'white'); return union(L.parts), L.seats
    def end_b():
        L = Layout(); bloom(L, 'M', 0, 0, 0, 'lavender')
        sweep(L, 0, 0, 3.7, 200, [('leaf', 3.2), ('leaf', 3.0)], wire=False, tight=0.85)
        return union(L.parts), L.seats
    return bypass('s29-ring-bypass', size, end_a, end_b, color='white', leaves=False)


@set_piece('s29-ring-toi-et-moi', 'Crescent Toi et Moi', 'ring', SET,
           'Two florets, lavender and blush, each held in its own crescent of leaves, turned to face each other.')
def build_s29_ring_toi_et_moi(size=6.0):
    def lay(L):
        for sg_, col in ((-1, 'lavender'), (1, 'blush')):
            cx, cy = sg_ * 3.0, -sg_ * 0.6
            bloom(L, 'M', cx, cy, 0, col)
            sweep(L, cx, cy, 3.8, 90 if sg_ < 0 else 270, [('leaf', 3.0), ('leaf', 2.6)], wire=False, tight=0.8)
    return ring('s29-ring-toi-et-moi', lay, size, 'split', gap_top=3.6)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s29-cuff-crescent', 'Crescent Cuff', 'bracelet', SET,
           'Cuff with a long crescent of florets and leaves across the top, fullest at a big white-centred '
           'blossom and tapering to leaf tips at both ends.')
def build_s29_cuff_crescent(size=None):
    def lay(L):
        bloom(L, 'XL', 0, -1.2, 30)
        sweep(L, 0, 120.0, 124.0, 270, ['M', 'M', ('leaf', 3.2), 'S', ('leaf', 3.0), 'S', ('leaf', 2.8), 'S',
                                         ('leaf', 2.6)], tight=0.95)
    return cuff('s29-cuff-crescent', lay, w=4.0, t=1.7)


@set_piece('s29-bangle-crescents', 'Crescent Bangle', 'bracelet', SET,
           'Slim closed bangle with eight little crescents of leaves, each round a lavender or blush floret.')
def build_s29_bangle_crescents(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n = 8
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            bloom(L, 'M', x, 0, i * 40, SWEEP[i % 2])
            sweep(L, x, 0, 3.7, 270 if i % 2 else 90, [('leaf', 3.2), ('leaf', 3.0)], wire=False, tight=0.85)
    return bangle('s29-bangle-crescents', lay, w=2.6, t=1.6)


@set_piece('s29-chain-bracelet', 'Crescent Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one cast station: a white-centred floret in a crescent of florets and leaves '
           '(7 in chain).', bom=BOM['chain_bracelet'])
def build_s29_chain_bracelet(size=None):
    def lay(L):
        bloom(L, 'M', 0, 0.8, 0, 'white')
        sweep(L, 0, 0.8, 4.9, 270, ['S', 'S', ('leaf', 3.0)], tight=0.88)
    return station('s29-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s29-pendant', 'Crescent Pendant', 'necklace', SET,
           'A big white-centred blossom cradled by a crescent of lavender and blush florets and leaves whose horns '
           'rise either side of it, on an 18 in chain.', bom=BOM['necklace18'])
def build_s29_pendant(size=None):
    def lay(L):
        bloom(L, 'XL', 0, 0, 30)
        sweep(L, 0, 0, 6.3, 270, ['M', 'S', 'S', ('leaf', 3.2), ('leaf', 3.0)], tight=0.92)
    return pendant('s29-pendant', lay)


@set_piece('s29-station-necklace', 'Crescent Bar Necklace', 'necklace', SET,
           'A crescent station: lavender and blush florets and leaves sweeping in a moon round a white-centred '
           'blossom, horns rising to the chain, on a 16 in chain.', bom=BOM['necklace16'])
def build_s29_station_necklace(size=None):
    def lay(L):
        bloom(L, 'L', 0, 0.3, 30)
        sweep(L, 0, 0.3, 5.9, 270, ['S', 'S', ('leaf', 3.2), 'S', ('leaf', 3.0)], tight=0.9)
    return station('s29-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s29-studs', 'Crescent Studs', 'earrings', SET,
           'White-centred floret studs (pair), each with a little crescent of leaves curled round one side.',
           bom=BOM['stud'], qty=2)
def build_s29_studs(size=None):
    def lay(L):
        bloom(L, 'M', 0, 0, 0, 'white')
        sweep(L, 0, 0, 3.7, 225, [('leaf', 3.0), ('leaf', 2.8)], wire=False, tight=0.85)
    return earring('s29-studs', lay, 'stud')


@set_piece('s29-drops', 'Crescent Moon Drops', 'earrings', SET,
           'Hoop-like crescent-moon drops (pair): an open C of florets and leaves round a white-centred floret, '
           'on ear wires.', bom=BOM['drop'], qty=2)
def build_s29_drops(size=None):
    def lay(L):
        bloom(L, 'M', -0.6, 0, 0, 'white')
        sweep(L, 0, 0, 5.2, 180, ['S', 'S', ('leaf', 3.0), 'S', ('leaf', 3.0)], tight=0.95)
    return earring('s29-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s29-anklet', 'Crescent Anklet', 'anklet', SET,
           'Anklet chain with one small station: a blush floret in a crescent of leaves (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s29_anklet(size=None):
    def lay(L):
        bloom(L, 'S', 0, 0.4, 0, 'blush')
        sweep(L, 0, 0.4, 3.1, 270, [('leaf', 3.0), ('leaf', 2.8)], wire=False, tight=0.85)
    return station('s29-anklet', 'anklet', lay)


@set_piece('s29-tiara', 'Crescent Tiara', 'tiara', SET,
           'A crescent moon of florets and leaves cradling a big white-centred blossom at the centre front, '
           'with sweeps of florets and leaves falling away to both sides; for a stock tiara band.',
           bom=BOM['tiara'])
def build_s29_tiara(size=None):
    def lay(L):
        cy = 19.0
        bloom(L, 'XL', 0, cy, 30)
        sweep(L, 0, cy, 7.4, 270, ['L', 'M', 'M', 'S', ('leaf', 3.8), ('leaf', 3.4)], tight=0.9)
        for x in (-2.2, 2.2):
            L.put(capsule_chain([[x, 1.6, 0.5], [x * 0.3, cy - 9.0, 0.5]], 0.6, 10))
        # side sweeps: a falling garland along h(x), wired along its length and posted to the rail
        h = lambda ax: 3.4 + 8.0 * (1 - (ax - 10) / 52) ** 1.4
        for sgn in (-1, 1):
            xs = [12.5, 18.5, 24.5, 30.5, 36, 41.5, 47, 52, 57, 61.5]
            for j, ax in enumerate(xs):
                x = sgn * ax
                s = 'M' if ax <= 31 else 'S'
                bloom(L, s, x, h(ax), ax * 9, SWEEP[j % 2])
                if j % 2 == 0:
                    L.put(capsule_chain([[x, 1.6, 0.5], [x, h(ax) - 1.0, 0.5]], 0.55, 10))
                if j < len(xs) - 1:
                    mx = (ax + xs[j + 1]) / 2
                    ang = math.degrees(math.atan2(h(mx + 1) - h(mx - 1), 2))
                    up = 1 if j % 2 else -1          # leaves alternate above and below the garland
                    rot = ang + 90 * up * 0.45
                    sprig(L, sgn * (mx - 0.6), h(mx) + up * 0.9, rot if sgn > 0 else 180 - rot, 3.2)
            pts = [[sgn * x, h(x), 0.45] for x in np.linspace(7, 61.5, 30)]
            L.put(capsule_chain(pts, WIRE_R, 10))
    return tiara('s29-tiara', lay)
