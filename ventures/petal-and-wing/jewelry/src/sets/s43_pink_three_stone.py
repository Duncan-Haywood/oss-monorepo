"""Set s43, "Pink Three-Stone": glamorous pinks in the engagement-ring style.

Theme: a light-pink (blush) step-cut or cushion centre flanked by two deeper-pink side stones, emerald/octagon
centres with tapered baguettes, pink pave shoulders and stackable pink eternity bands. Every other piece repeats
the same two ideas: the THREE-STONE (big centre, two smaller sides) and the LINE (stones end to end, baguettes
in a row). Palette: blush centres, pink sides and pave; no other colours.

Scale ladder (the same three-stone motif at every size):
  XL  cushion 7x7 / octagon 8x6 / radiant 8x6 centre, 5 mm rounds or 5x2.5 tapered baguettes   (rings, pendant, cuff, tiara)
  L   radiant 6x4 / octagon 7x5 centre, 2.5-3.5 mm rounds or 5x2.5 baguettes                    (bypass, stations, studs, drops)
  M   3 mm round centre, 2 mm pave sides                                                       (stacker, bangle)
  S   2 mm pave line, 4x2 baguettes                                                            (eternity, half-eternity, anklet)
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
Stock note: the brief's calibrated list has no cushion size; the 7x7 cushion (statement ring only) needs confirming.
"""
from pieces import *  # noqa: F401,F403

SET = 's43'
THEME = 'Pink Three-Stone'
BASE = 0.9  # plate thickness under a stone group


def _outline(shape, d, x, y, rot, k=0.6, buf=0.35):
    if shape == 'round':
        return sg.Point(x, y).buffer(d * 0.3 + 0.6)
    l_, w_ = d
    o = sa.scale(fancy_outline(shape, l_, w_), k, k, origin=(0, 0))
    return sa.translate(sa.rotate(o, rot, origin=(0, 0)), x, y).buffer(buf)


def pedestal(shape, d, zg):
    """Solid basket under a prong-set fancy stone. The stock fancy head leaves 0.3-0.45 mm walls round the light
    hole under narrow stones (gallery and base plate, width <= 3 mm); this fills them out to 0.75 mm or more. It stops
    below the seat cone, so the stone still sits on its girdle and the light hole is still cut through."""
    l_, w_ = d
    m = min(d)
    top = zg - 0.3 * m - 0.35
    bot = zg - (0.43 * m + 0.6) - 1.8
    poly = sa.scale(fancy_outline(shape, l_, w_), 0.72, 0.72, origin=(0, 0)).buffer(0.45)
    return plate(poly, top - bot, bot, refine=None)


def gems(L, spec, base=BASE, bars=True, plate_on=True, z0=0.0):
    """spec: list of (shape, d, x, y, rot, color). Rounds: d float; fancy: d=(l, w).
    Prong-set stones on one plate; consecutive stones joined by a bar under the plate."""
    discs = []
    for i, it in enumerate(spec):
        shape, d, x, y, rot, col = it[:6]
        kind = it[6] if len(it) > 6 else 'prong'
        if shape == 'round':
            k = 'prong4' if d < 5 else 'prong6'
            L.seat(k if d >= 2.3 else 'bead', d, x, y, z0 + base + fz(d) - 0.2 + (0.0 if d >= 2.3 else -0.6), col)
        else:
            m = min(d)
            zg = z0 + base + fz(m) - 0.2
            if kind != 'none':  # 'none': plate only (to join a stone placed by an earlier call)
                L.seats.append(dict(kind=kind, shape=shape, d=tuple(d), pos=(x, y, zg), rot=rot, color=col))
            if kind == 'prong' and m <= 3:
                L.put(pedestal(shape, d, zg), x=x, y=y, rot=rot)
        discs.append(_outline(shape, d, x, y, rot))
        if bars and i:
            px, py = spec[i - 1][2], spec[i - 1][3]
            discs.append(sg.LineString([(px, py), (x, y)]).buffer(0.85))
    if plate_on:
        base_poly = so.unary_union(discs).buffer(0.4).buffer(-0.4)
        L.put(plate(base_poly, base, z0, refine=None))
    return L


def pave(L, pts, d=1.8, colors=('pink',), z=0.45):
    """bead-set pave stones straight into the metal under them (girdle at z)."""
    for i, (x, y) in enumerate(pts):
        L.seat('bead', d, x, y, z, colors[i % len(colors)])
    return L


def around(R, n, i):
    return (i * 2 * math.pi * R / n + math.pi * R) % (2 * math.pi * R) - math.pi * R


# ------------------------------------------------------------------ rings (6)

@set_piece('s43-ring-three-stone', 'Pink Three-Stone Ring', 'ring', SET,
           'Blush cushion centre (7x7) between two 4 mm pink rounds, with pink pave down both shoulders.')
def build_s43_ring_three_stone(size=6.0):
    def lay(L):
        gems(L, [('round', 4.0, -5.9, 0, 0, 'pink'), ('cushion', (7, 7), 0, 0, 0, 'blush'),
                 ('round', 4.0, 5.9, 0, 0, 'pink')], z0=-0.8)
        pave(L, [(s * x, 0) for s in (-1, 1) for x in (9.3, 11.6, 13.8)], 1.8, ('pink',))
        pave(L, [(s * 15.9, 0) for s in (-1, 1)], 1.5, ('pink',))
    return ring('s43-ring-three-stone', lay, size, 'taper', w_top=3.0, w_bot=2.0, t_top=1.9)


@set_piece('s43-ring-emerald-baguette', 'Pink Emerald and Baguette Ring', 'ring', SET,
           'Blush octagon (8x6) centre, long axis along the finger, between two pink tapered baguettes.')
def build_s43_ring_emerald_baguette(size=6.0):
    def lay(L):
        gems(L, [('tapered_baguette', (5, 2.5), -6.0, 0, 180, 'pink'), ('octagon', (8, 6), 0, 0, 90, 'blush'),
                 ('tapered_baguette', (5, 2.5), 6.0, 0, 0, 'pink')], z0=-0.4)
        pave(L, [(s * x, 0) for s in (-1, 1) for x in (9.7, 11.8)], 1.5, ('pink',))
    return ring('s43-ring-emerald-baguette', lay, size, 'taper', w_top=2.8, w_bot=1.9, t_top=1.8)


@set_piece('s43-ring-eternity', 'Pink Eternity Band', 'ring', SET,
           'Full eternity band of 2 mm pave rounds, pink and blush alternating all the way round.')
def build_s43_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.7 - 0.35
        n = int(2 * math.pi * R / 3.1)
        pave(L, [(around(R, n, i), 0) for i in range(n)], 2.0, ('pink', 'blush'), z=-0.05)
    return ring('s43-ring-eternity', lay, size, 'slim', w_bot=3.0, w_top=3.0, t_bot=1.7, t_top=1.7)


@set_piece('s43-ring-baguette-half', 'Pink Baguette Half-Eternity', 'ring', SET,
           'Half-eternity of nine 4x2 baguettes set crosswise, pink and blush, in a low channel.')
def build_s43_ring_baguette_half(size=6.0):
    def lay(L):
        xs = [i * 3.3 for i in range(-4, 5)]
        gems(L, [('baguette', (4, 2), x, 0, 90, 'pink' if i % 2 else 'blush') for i, x in enumerate(xs)], base=0.9, bars=True)
    return ring('s43-ring-baguette-half', lay, size, 'slim', w_top=3.0, w_bot=1.8, t_top=1.5, t_bot=1.4)


@set_piece('s43-ring-stacker', 'Petite Pink Three-Stone Stacker', 'ring', SET,
           'Dainty stacking band: a 3 mm blush round between two 2 mm pink pave stones.')
def build_s43_ring_stacker(size=6.0):
    def lay(L):
        gems(L, [('round', 2.0, -2.9, 0, 0, 'pink'), ('round', 3.0, 0, 0, 0, 'blush'), ('round', 2.0, 2.9, 0, 0, 'pink')],
             base=0.8)
    return ring('s43-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.9, t_bot=1.4, t_top=1.5)


@set_piece('s43-ring-bypass', 'Pink Radiant Bypass Ring', 'ring', SET,
           'Open bypass ring: a blush radiant (6x4) at one end, a pink 4 mm round with a tapered baguette at the other.')
def build_s43_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); gems(L, [('radiant', (6, 4), -0.8, 0, 90, 'blush')], base=1.2)
        L.put(plate(sg.box(-0.8, -1.1, 0.6, 1.1), 1.2, refine=None)); return union(L.parts), L.seats
    def end_b():
        L = Layout(); gems(L, [('round', 4.0, 0.8, 0, 0, 'pink'), ('tapered_baguette', (5, 2.5), 5.4, 0, 0, 'blush')], base=1.2)
        L.put(plate(sg.box(-0.6, -1.1, 0.8, 1.1), 1.2, refine=None)); return union(L.parts), L.seats
    return bypass('s43-ring-bypass', size, end_a, end_b, wire_r=1.0, overlap_deg=22, y_sep=4.6, leaves=False)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s43-cuff', 'Pink Three-Stone Cuff', 'bracelet', SET,
           'Cuff with a blush radiant (8x6) three-stone centre and a line of pink pave running out to each end.')
def build_s43_cuff(size=None):
    def lay(L):
        gems(L, [('round', 5.0, -6.9, 0, 0, 'pink'), ('radiant', (8, 6), 0, 0, 90, 'blush'),
                 ('round', 5.0, 6.9, 0, 0, 'pink')])
        pts = [(s * (10.8 + 3.0 * i), 0) for s in (-1, 1) for i in range(6)]
        pave(L, pts, 2.0, ('pink', 'blush'))
    return cuff('s43-cuff', lay, w=4.0, t=1.8)


@set_piece('s43-bangle', 'Pink Three-Stone Bangle', 'bracelet', SET,
           'Slim closed bangle (64 mm): six three-stone stations (a 4 mm blush between 2.5 mm pinks) alternating with crosswise pink baguettes.')
def build_s43_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.7 - 0.35
        for i in range(12):
            x = around(R, 12, i)
            if i % 2 == 0:
                gems(L, [('round', 2.5, x - 4.2, 0, 0, 'pink'), ('round', 4.0, x, 0, 0, 'blush'),
                         ('round', 2.5, x + 4.2, 0, 0, 'pink')], base=0.8)
            else:
                gems(L, [('baguette', (4, 2), x, 0, 90, 'pink')], base=0.8)
    return bangle('s43-bangle', lay, w=2.8, t=1.7)


@set_piece('s43-chain-bracelet', 'Pink Three-Stone Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one three-stone station: blush radiant (6x4) between two 2.5 mm pinks.',
           bom=BOM['chain_bracelet'])
def build_s43_chain_bracelet(size=None):
    return station('s43-chain-bracelet', 'bracelet', lambda L: gems(
        L, [('round', 2.5, -5.0, 0, 0, 'pink'), ('radiant', (6, 4), 0, 0, 0, 'blush'), ('round', 2.5, 5.0, 0, 0, 'pink')]))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s43-pendant', 'Pink Emerald Three-Stone Pendant', 'necklace', SET,
           'Blush octagon (8x6) upright between two pink tapered baguettes, on an 18 in chain.', bom=BOM['necklace18'])
def build_s43_pendant(size=None):
    return pendant('s43-pendant', lambda L: gems(
        L, [('tapered_baguette', (5, 2.5), -6.5, 0, 180, 'pink'), ('octagon', (8, 6), 0, 0, 90, 'blush'),
            ('tapered_baguette', (5, 2.5), 6.5, 0, 0, 'pink')]))


@set_piece('s43-station-necklace', 'Pink Baguette Line Necklace', 'necklace', SET,
           'A 30 mm line of stones end to end on a 16 in chain: tapered baguettes, baguettes and a blush radiant centre.',
           bom=BOM['necklace16'])
def build_s43_station_necklace(size=None):
    return station('s43-station-necklace', 'necklace', lambda L: gems(
        L, [('tapered_baguette', (5, 2.5), -12.4, 0, 180, 'blush'), ('baguette', (5, 2.5), -6.8, 0, 0, 'pink'),
            ('radiant', (6, 4), 0, 0, 0, 'blush'),
            ('baguette', (5, 2.5), 6.8, 0, 0, 'pink'), ('tapered_baguette', (5, 2.5), 12.4, 0, 0, 'blush')]))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s43-studs', 'Pink Radiant Studs', 'earrings', SET,
           'Upright blush radiant (6x4) studs with a pink 1.8 mm pave stone above and below (pair).', bom=BOM['stud'], qty=2)
def build_s43_studs(size=None):
    def lay(L):
        gems(L, [('round', 1.8, 0, -4.4, 0, 'pink'), ('radiant', (6, 4), 0, 0, 90, 'blush'), ('round', 1.8, 0, 4.4, 0, 'pink')], base=0.8)
    return earring('s43-studs', lay, 'stud')


@set_piece('s43-drops', 'Pink Three-Stone Drops', 'earrings', SET,
           'Three stones in a falling line on ear wires: pink round, blush tapered baguette, pink octagon (7x5) (pair).',
           bom=BOM['drop'], qty=2)
def build_s43_drops(size=None):
    def lay(L):
        gems(L, [('round', 2.5, 0, 10.6, 0, 'pink'), ('tapered_baguette', (5, 2.5), 0, 6.3, 90, 'blush'),
                 ('octagon', (7, 5), 0, 0, 90, 'pink')])
    return earring('s43-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s43-anklet', 'Pink Baguette Anklet', 'anklet', SET,
           'Anklet chain with a small line station: a 3 mm blush round between two pink 4x2 baguettes.', bom=BOM['anklet'])
def build_s43_anklet(size=None):
    return station('s43-anklet', 'anklet', lambda L: gems(
        L, [('baguette', (4, 2), -4.0, 0, 0, 'pink'), ('round', 3.0, 0, 0, 0, 'blush'), ('baguette', (4, 2), 4.0, 0, 0, 'pink')]))


@set_piece('s43-tiara', 'Pink Three-Stone Tiara', 'tiara', SET,
           'Graduated spires of upright baguettes tipped with pink rounds, rising to a blush octagon three-stone centre.',
           bom=BOM['tiara'])
def build_s43_tiara(size=None):
    def lay(L):
        # centre: octagon 8x6 upright between two 5 mm pinks, a tapered baguette and a pink round above it
        cy = 16.0
        gems(L, [('round', 5.0, -7.4, cy - 2.0, 0, 'pink'), ('octagon', (8, 6), 0, cy, 90, 'blush'),
                 ('round', 5.0, 7.4, cy - 2.0, 0, 'pink')])
        gems(L, [('octagon', (8, 6), 0, cy, 90, 'blush', 'none'), ('tapered_baguette', (5, 2.5), 0, cy + 7.3, 90, 'pink'),
                 ('round', 3.0, 0, cy + 12.0, 0, 'blush')])
        for x in (-7.4, 0.0, 7.4):
            L.put(capsule_chain([[x, 1.0, 0.5], [x, cy - (6.0 if x else 4.0), 0.5]], 0.65, 10))
        # graduated spires: an upright baguette tipped with a round, joined by scalloped arches
        tops = [(7.4, cy - 2.0)]
        for v in (14, 21, 28, 35, 42, 49, 56):
            h = 5.8 + 10.0 * max(0.0, 1 - (v - 14) / 42.0) ** 1.2
            bag = (6, 3) if v < 25 else (5, 2.5) if v < 42 else (4, 2)
            tip = 3.0 if v < 25 else 2.5 if v < 42 else 2.0
            col = 'blush' if (v // 7) % 2 else 'pink'
            for sgn in (-1, 1):
                x = sgn * v
                L.put(capsule_chain([[x, 1.0, 0.5], [x, h - 2.0, 0.5]], 0.6, 10))
                gems(L, [('baguette', bag, x, h, 90, col),
                         ('round', tip, x, h + bag[0] / 2 + tip / 2 + 0.9, 0, 'pink' if col == 'blush' else 'blush')])
            tops.append((v, h))
        for (x1, h1), (x2, h2) in zip(tops[:-1], tops[1:]):
            y1, y2 = h1 - 0.5, h2 - 0.5
            sag = min(3.0, min(y1, y2) - 8.0)
            pts = [[x1 + t * (x2 - x1), y1 + t * (y2 - y1) - sag * math.sin(math.pi * t), 0.5] for t in np.linspace(0, 1, 9)]
            xm, ym = pts[4][0], pts[4][1]
            for sgn in (-1, 1):
                L.put(capsule_chain([[sgn * p_[0], p_[1], p_[2]] for p_ in pts], 0.55, 10))
                if sag < 1.5:
                    continue
                L.put(M.cylinder(BASE, 1.45, 1.45, 24).translate([sgn * xm, ym, 0]))
                L.seat('bead', 2.0, sgn * xm, ym, BASE + 0.1, 'pink')
        # a low line of pave just above the rail
        L.put(plate(sg.box(-58, 2.0, 58, 4.4), BASE, refine=None))
        pave(L, [(x, 3.2) for x in np.arange(-56.0, 56.1, 2.8)], 1.5, ('pink', 'blush'), z=BASE + 0.1)
    return tiara('s43-tiara', lay)

