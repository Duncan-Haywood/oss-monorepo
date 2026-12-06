"""Set s23, "Orchid": arching sprays of moth orchids.

Theme: the moth orchid face (two broad round petals, three narrower sepals, and a small lip that carries the
stone), strung along slender arching stems that end in round buds. White, blush and lavender stones;
refined and elegant rather than busy. One motif family at a ladder of scales, so every piece reads as the
same spray:
  XL  orchid, 6.6 mm petals, 6x4 pear lip            (statement ring, pendant, drops, cuff and tiara centre)
  L   orchid, 4.8 mm petals, 5x3 pear lip            (spray ring, toi et moi, bypass, cuff, tiara)
  M   flat orchid, 3.6 mm petals, 2 mm round lip     (bands, studs, stations, bangle, cuff ends)
  S   flat orchid, 2.7 mm petals, 1.5 mm round lip   (stacker, eternity, anklet, tiara ends)
  bud  a plump closed bud on a short stalk; stem = arching wire (>= 0.9 mm), ends in buds.
The petals at M and S are flat (no tilt or cup) so they cast cleanly; L and XL petals are lightly cupped.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's23'
THEME = 'Orchid'

# size -> (petal length, flat?, lip stone)
OSCALE = dict(XL=(6.6, False, ('pear', (6, 4))), L=(4.8, False, ('pear', (5, 3))),
              M=(3.6, True, ('round', 2.0)), S=(2.7, True, ('round', 1.5)))
PETAL = dict(a=0.95, b=0.32)     # narrow claw, broad round blade (moth-orchid petal)
SEPAL = dict(a=0.6, b=0.55)      # elliptic, softly pointed sepal


def s23_orchid(size='M', color='blush', lip='prong'):
    """One moth-orchid face, lip (stone) pointing down (-y). Returns (metal, seats), base at z=0."""
    pl, flat, (shape, d) = OSCALE[size]
    t = 0.95
    tilt, cup, cross = (0, 0.0, 0.05) if flat else (9, 0.12, 0.18)
    parts = []
    # three sepals behind (dorsal up, laterals down and out)
    for a, k in ((90, 0.92), (222, 0.88), (318, 0.88)):
        sp = petal3d(pl * k, pl * 0.5, t, SEPAL, tilt, cup, cross, groove=False)
        parts.append(sp.rotate([0, 0, a]))
    # two broad round petals in front, slightly raised
    for a in (18, 162):
        pt = petal3d(pl, pl * 0.98, t, PETAL, tilt, cup, cross * 0.8, groove=not flat and pl > 4.5)
        parts.append(pt.translate([0, 0, 0.35]).rotate([0, 0, a]))
    # heart of the flower: a raised boss that carries the lip stone
    m = d[0] if isinstance(d, tuple) else d
    w = d[1] if isinstance(d, tuple) else d
    ly = -0.14 * pl if shape == 'pear' else -0.1 * pl
    z = 0.35 + t + 0.43 * min(m, w) + (0.05 if flat else 0.25)
    if shape == 'pear':   # boss under the whole pear outline so the seat cutter never bites a petal edge
        boss = M.cylinder(z, 0.5 * w + 0.45, 0.42 * w + 0.4, 32).scale([1, m / w, 1]).translate([0, ly, 0])
    else:
        boss = M.cylinder(z, 0.42 * w + 0.45, 0.36 * w + 0.4, 32).translate([0, ly, 0])
    parts.append(boss)
    parts.append(M.cylinder(t + 0.35, pl * 0.26, pl * 0.26, 32))
    if shape == 'pear':   # pear lip: round lobe down, point up towards the column
        seats = [dict(kind=lip, shape='pear', d=d, pos=(0, ly, z), rot=90, color=color)]
    else:
        seats = [dict(kind='bezel', d=d, pos=(0, ly, z), color=color)]   # under 2.3 mm: bead (pave) set
    return union(parts), seats


def s23_bud(r=1.1, stalk=1.4):
    """closed bud: plump, slightly pointed ovoid on a short stalk along +x; base at z=0."""
    b = M.sphere(r, 24).scale([1.25, 1, 0.8]).translate([stalk + r * 1.1, 0, r * 0.8])
    st = capsule_chain([[0, 0, 0.5], [stalk + r * 0.4, 0, r * 0.7]], 0.48, 10)
    return union([b, st])


def orchid(L, size='M', x=0.0, y=0.0, rot=0.0, color='blush', z=0.0, lip='prong'):
    m, s = s23_orchid(size, color, lip)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def bud(L, x, y, rot, r=1.1, stalk=1.4):
    L.put(s23_bud(r, stalk), x=x, y=y, rot=rot)


def stem(L, pts, r=0.5):
    L.put(capsule_chain([[p[0], p[1], r] for p in pts], r, 10))


def arc_pts(x0, x1, sag, y0=0.0, n=9):
    """points on a shallow arch from x0 to x1, peaking `sag` above y0 in the middle."""
    xs = np.linspace(x0, x1, n)
    u = (xs - x0) / (x1 - x0)
    return [(float(x), float(y0 + sag * 4 * uu * (1 - uu))) for x, uu in zip(xs, u)]


# ------------------------------------------------------------------ rings (6)

@set_piece('s23-ring-statement', 'Orchid Statement Ring', 'ring', SET,
           'One large moth orchid with a 6x4 blush pear lip, a bud on each shoulder.')
def build_s23_ring_statement(size=6.0):
    def lay(L):
        orchid(L, 'XL', 0, 0.3, 0, 'blush')
        bud(L, 6.2, -0.8, -8, 1.1, 1.3); bud(L, -6.2, -0.8, 188, 1.1, 1.3)
    return ring('s23-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s23-ring-spray', 'Orchid Spray Ring', 'ring', SET,
           'An arching spray across the finger: one large orchid between two small ones, ending in buds.')
def build_s23_ring_spray(size=6.0):
    def lay(L):
        stem(L, arc_pts(-10.5, 10.5, 1.6, -1.2), 0.5)
        orchid(L, 'L', 0, 0.6, 0, 'blush')
        orchid(L, 'M', -6.2, 0.2, 8, 'white'); orchid(L, 'M', 6.2, 0.2, -8, 'lavender')
        bud(L, -9.4, -0.9, 200, 0.9, 0.9); bud(L, 9.4, -0.9, -20, 0.9, 0.9)
    return ring('s23-ring-spray', lay, size, 'split', gap_top=4.0)


@set_piece('s23-ring-eternity', 'Orchid Eternity Band', 'ring', SET,
           'Small flat orchids all the way round, white and lavender lips.')
def build_s23_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        n = 10
        for i in range(n):
            x = (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R
            orchid(L, 'S', x, 0, 0, 'white' if i % 2 else 'lavender')
    return ring('s23-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=1.8, t_bot=1.5, t_top=1.5)


@set_piece('s23-ring-stacker', 'Orchid Stacker', 'ring', SET, 'Dainty band with one small orchid and a bud either side.')
def build_s23_ring_stacker(size=6.0):
    def lay(L):
        orchid(L, 'S', 0, 0.2, 0, 'blush')
        bud(L, 2.6, -0.2, 0, 0.75, 0.7); bud(L, -2.6, -0.2, 180, 0.75, 0.7)
    return ring('s23-ring-stacker', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.5, t_top=1.6)


@set_piece('s23-ring-bypass', 'Orchid Bypass Ring', 'ring', SET,
           'Open bypass: one end an orchid with a blush lip, the other a smaller lavender orchid and a bud.')
def build_s23_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); orchid(L, 'L', color='blush'); return union(L.parts), L.seats
    def end_b():
        L = Layout(); orchid(L, 'M', color='lavender'); bud(L, 2.4, -0.9, -15, 0.85, 0.8); return union(L.parts), L.seats
    return bypass('s23-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s23-ring-toi-et-moi', 'Orchid Toi et Moi', 'ring', SET,
           'Two orchids side by side on a split shank, a blush pear lip and a lavender pear lip.')
def build_s23_ring_toi_et_moi(size=6.0):
    def lay(L):
        orchid(L, 'L', -3.9, -0.9, 14, 'blush')
        orchid(L, 'L', 3.9, 0.9, 194, 'lavender')
    return ring('s23-ring-toi-et-moi', lay, size, 'split', gap_top=4.4)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s23-cuff-spray', 'Orchid Spray Cuff', 'bracelet', SET,
           'Cuff with a full arching orchid spray across the top: graduated flowers and buds on one stem.')
def build_s23_cuff_spray(size=None):
    def lay(L):
        stem(L, arc_pts(-27, 27, 2.0, -1.6, 15), 0.55)
        for x, s, c, r in [(-18.5, 'M', 'lavender', 10), (-11.5, 'L', 'white', 6), (0, 'XL', 'blush', 0),
                           (11.5, 'L', 'white', -6), (18.5, 'M', 'lavender', -10)]:
            orchid(L, s, x, 0.5, r, c)
        for x, r in ((-24.5, 195), (24.5, -15)):
            bud(L, x, -1.2, r, 1.0, 1.0)
    return cuff('s23-cuff-spray', lay, w=4.0, t=1.7)


@set_piece('s23-bangle-orchids', 'Orchid Bangle', 'bracelet', SET,
           'Slim closed bangle with six small orchids spaced round it and a bud between each.')
def build_s23_bangle_orchids(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        C = 2 * math.pi * R
        for i in range(6):
            x = (i * C / 6 + math.pi * R) % C - math.pi * R
            orchid(L, 'M', x, 0, 0, ('white', 'blush', 'lavender')[i % 3])
            xb = (x + C / 12 + math.pi * R) % C - math.pi * R
            bud(L, xb - 2.2, 0, 0, 1.05, 0.9)
    return bangle('s23-bangle-orchids', lay, w=2.6, t=1.6)


@set_piece('s23-chain-bracelet', 'Orchid Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a single orchid-and-bud station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s23_chain_bracelet(size=None):
    return station('s23-chain-bracelet', 'bracelet',
                   lambda L: (orchid(L, 'M', 0, 0, 0, 'blush'), bud(L, 2.4, 1.6, 30, 0.8, 0.6)))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s23-pendant', 'Orchid Pendant', 'necklace', SET,
           'A large moth orchid hanging from a short arching stem with two buds, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s23_pendant(size=None):
    def lay(L):
        stem(L, [(0, 4.0), (0.8, 6.4), (2.6, 8.0), (4.6, 8.4)], 0.5)
        bud(L, 4.4, 8.4, -20, 1.0, 0.8)
        bud(L, 1.2, 6.8, 140, 0.85, 0.7)
        orchid(L, 'XL', 0, 0, 0, 'blush')
    return pendant('s23-pendant', lay)


@set_piece('s23-station-necklace', 'Orchid Station Necklace', 'necklace', SET,
           'A short arching orchid spray bar, three flowers and two buds, on a 16 in chain.', bom=BOM['necklace16'])
def build_s23_station_necklace(size=None):
    def lay(L):
        stem(L, arc_pts(-9.6, 9.6, 1.2, -1.0), 0.5)
        orchid(L, 'M', -5.4, 0.2, 6, 'white'); orchid(L, 'L', 0, 0.4, 0, 'blush'); orchid(L, 'M', 5.4, 0.2, -6, 'lavender')
        bud(L, -8.6, -0.9, 200, 0.8, 0.6); bud(L, 8.6, -0.9, -20, 0.8, 0.6)
    return station('s23-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s23-studs', 'Orchid Studs', 'earrings', SET, 'Small moth-orchid studs (pair) with blush lips.',
           bom=BOM['stud'], qty=2)
def build_s23_studs(size=None):
    return earring('s23-studs', lambda L: orchid(L, 'M', 0, 0, 0, 'blush'), 'stud')


@set_piece('s23-drops', 'Orchid Drops', 'earrings', SET,
           'A moth orchid with a 6x4 lavender pear lip hanging below a bud (pair), on ear wires.', bom=BOM['drop'], qty=2)
def build_s23_drops(size=None):
    def lay(L):
        stem(L, [(0, 4.4), (-0.4, 6.2), (0, 7.4)], 0.5)
        bud(L, -0.3, 6.0, 160, 0.85, 0.6)
        orchid(L, 'XL', 0, 0, 0, 'lavender')
    return earring('s23-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s23-anklet', 'Orchid Anklet', 'anklet', SET,
           'Anklet chain with a station of two small orchids on a stem (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s23_anklet(size=None):
    def lay(L):
        stem(L, [(-3.0, -0.6), (0, 0.0), (3.0, -0.6)], 0.45)
        orchid(L, 'S', -2.9, 0, 6, 'white'); orchid(L, 'S', 2.9, 0, -6, 'lavender')
    return station('s23-anklet', 'anklet', lay)


@set_piece('s23-tiara', 'Orchid Tiara', 'tiara', SET,
           'Two arching orchid sprays rising to a large centre orchid over a garland of small orchids, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s23_tiara(size=None):
    def lay(L):
        # the arching stem: low at the ends, high at the centre; flowers hang just below it
        hy = lambda x: 5.0 + 14.0 * (1 - (abs(x) / 62.0) ** 1.5)
        xs = np.linspace(-60, 60, 41)
        stem(L, [(float(x), hy(x) + 1.0) for x in xs], 0.6)
        spec = [(0, 'XL', 'blush'), (9.8, 'L', 'white'), (19.2, 'L', 'lavender'), (28.4, 'L', 'blush'),
                (36.4, 'M', 'white'), (43.2, 'M', 'lavender'), (49.4, 'S', 'blush'), (55.0, 'S', 'white')]
        xs_top = [x0 for x0, _, _ in spec]
        for i in range(len(xs_top) - 1):   # lower garland: small orchids resting on the rail between the stalks
            xm = (xs_top[i] + xs_top[i + 1]) / 2
            if xm > 50:
                continue
            for sg_ in (1, -1):
                orchid(L, 'S', sg_ * xm, 3.9, 0, 'white' if i % 2 else 'lavender')
        for x0, s, c in spec:
            for sg_ in ((1, -1) if x0 else (1,)):
                x = sg_ * x0
                h = hy(x) + (0.8 if s == 'XL' else 0)
                orchid(L, s, x, h, -sg_ * x0 * 0.2, c)
                L.put(capsule_chain([[x, 0.8, 0.55], [x, h - 1.5, 0.55]], 0.55, 10))
        for sg_ in (1, -1):   # buds: at the stem ends and rising above the centre orchid
            bud(L, sg_ * 59.5, hy(59.5) + 1.0, 90 - sg_ * 70, 1.0, 0.9)
            bud(L, sg_ * 4.6, hy(4.6) + 4.6, 90 - sg_ * 25, 1.15, 1.6)
            bud(L, sg_ * 14.0, hy(14.0) + 3.4, 90 - sg_ * 35, 0.95, 1.3)
            stem(L, [(sg_ * 3.6, hy(3.6) + 1.0), (sg_ * 4.6, hy(4.6) + 4.9)], 0.5)
            stem(L, [(sg_ * 13.2, hy(13.2) + 1.0), (sg_ * 14.0, hy(14.0) + 3.6)], 0.5)
    return tiara('s23-tiara', lay)

