"""Set s19, "Ocean Swallowtail": swallowtail butterflies over a running wave scroll.

Theme: swallowtail butterflies with flared tails, aqua wing jewels and sapphire bodies, flying over a
running wave scroll (a curling line of breaking waves) with aqua pear "sea drops".
Palette: aqua + sapphire, white accents. One motif family at a ladder of scales:
  XL  swallowtail span 16 mm, aqua eye-spot stones, sapphire body   (statement, pendant, tiara, cuff)
  L   swallowtail span 13 mm, stained-glass cells, aqua stone        (toi et moi, tiara)
  M   swallowtail span 10 mm, engraved veins, sapphire body           (studs, bypass, station, tiara)
  S   swallowtail span 7.5 mm, solid, sapphire body                   (stacker, drops, station necklace)
Wave scroll: one wire curl per wave (0.84 mm wire), curl radius 1.5 (L) / 1.2 (M) / 1.05 (S).
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's19'
THEME = 'Ocean Swallowtail'
WING = dict(XL=(16.0, 'spots', 2.0, 1.8), L=(13.0, 'stained', 2.0, 1.8),
            M=(10.0, 'engraved', 1.8, 1.8), S=(7.5, 'solid', 1.8, 1.5))
WAVE = dict(L=1.5, M=1.2, S=1.05)
WIRE = 0.42


def swallow(L, size='M', x=0.0, y=0.0, rot=0.0, wing='aqua', body='sapphire', hang=False):
    """Swallowtail butterfly, head toward +y. hang=True adds a stem from the head up past the antennae
    (so a bail or ear-wire loop has metal to join on the centre line)."""
    span, pat, spot, bd = WING[size]
    b, bs, info = butterfly3d(span, 'swallowtail', pat, 1.0, 1, bd, spot)
    for s in bs:
        s['color'] = body if abs(s['pos'][0]) < 0.01 else wing
    parts = [b]
    if hang:
        top = info['head_y'] + 3.2
        parts.append(capsule_chain([[0, info['head_y'], 0.6], [0, top, 0.6]], 0.5, 10))
    L.put(union(parts), bs, x=x, y=y, rot=rot)
    return info


def curl_pts(R0, sx, y0, d=1, z=WIRE):
    """One breaking wave starting on the baseline at (sx, y0): a long back rising to the crest, which
    curls forward (direction d) and down into a closing spiral."""
    pts = []
    for s in np.linspace(0, 1, 14):
        pts.append([-1.8 * R0 + 2.0 * R0 * s, 1.7 * R0 * math.sin(math.pi / 2 * s) ** 2])
    R1, cx, cy = 0.85 * R0, 0.2 * R0, 0.85 * R0
    for u in np.linspace(0, 1, 22)[1:]:
        th = math.pi / 2 - 1.6 * math.pi * u
        r = R1 * (1 - 0.55 * u)
        pts.append([cx + r * math.cos(th), cy + r * math.sin(th)])
    return [[sx + d * (px + 1.8 * R0), y0 + py, z] for px, py in pts]


def wave(L, x0, n, size='M', y0=0.0, d=1, r=WIRE, tail=0.0):
    """Running wave scroll: n breaking waves from x0 in direction d on a baseline wire."""
    R0 = WAVE[size]
    p = 3.6 * R0
    parts = [capsule_chain(curl_pts(R0, x0 + d * i * p, y0, d, r), r, 10) for i in range(n)]
    x_end = x0 + d * ((n - 1) * p + 2.9 * R0 + tail)
    parts.append(capsule_chain([[x0 - d * 0.2, y0, r], [x_end, y0, r]], r, 10))
    L.put(union(parts))
    return 1.7 * R0 + r  # height above baseline


def drop(L, x=0.0, y=0.0, d=(6, 4), color='aqua', rot=90.0, t=0.9):
    """Sea drop: a pear stone (point toward rot) on a small plate."""
    l_, w_ = d
    o = sa.rotate(sa.scale(fancy_outline('pear', l_, w_), 0.5, 0.5, origin=(0, 0)), rot, origin=(0, 0)).buffer(0.6)
    seat = dict(kind='prong', shape='pear', d=(l_, w_), pos=(0, 0, t + fz(min(l_, w_))), rot=rot, color=color)
    L.put(plate(o, t, refine=None), [seat], x=x, y=y)


def gem(L, d, x, y, color='aqua', kind='bezel', base=0.0):
    """A single round stone with a small collar under it (works flat or wrapped)."""
    z = base + 0.43 * d + 0.5
    L.put(M.cylinder(z, 0.36 * d + 0.4, 0.36 * d + 0.4, 32), [dict(kind=kind, d=d, pos=(0, 0, z), color=color)], x=x, y=y)


def stem(L, a, b, r=0.5, z=0.5):
    L.put(capsule_chain([[a[0], a[1], z], [b[0], b[1], z]], r, 10))


# ------------------------------------------------------------------ rings (6)

@set_piece('s19-ring-statement', 'Ocean Swallowtail Statement Ring', 'ring', SET,
           'A 16 mm swallowtail with aqua eye-spot stones and a sapphire body, wave scrolls breaking down each shoulder.')
def build_s19_ring_statement(size=6.0):
    def lay(L):
        swallow(L, 'XL')
        wave(L, 8.6, 2, 'S', -1.0, 1)
        wave(L, -8.6, 2, 'S', -1.0, -1)
    return ring('s19-ring-statement', lay, size, 'taper', dihedral=8, w_top=3.0)


@set_piece('s19-ring-cocktail', 'Ocean Swallowtail Cocktail Ring', 'ring', SET,
           'Jewel-wing swallowtail: sapphire pear upper wings, aqua pear lower wings, a row of white stones down the body.')
def build_s19_ring_cocktail(size=6.0):
    def lay(L):
        stone_butterfly(L, ('pear', 7, 5), ('pear', 5, 3), ('sapphire', 'aqua'), body='rounds')
    return ring('s19-ring-cocktail', lay, size, 'taper', w_top=3.2)


@set_piece('s19-ring-tide-band', 'Ocean Tide Half-Eternity', 'ring', SET,
           'Half-eternity of alternating sapphire and aqua stones on a scalloped wave-edge band.')
def build_s19_ring_tide_band(size=6.0):
    def lay(L):
        for i in range(9):
            x = (i - 4) * 3.2
            big = i % 2 == 0
            gem(L, 2.5 if big else 2.0, x, 0, 'sapphire' if big else 'aqua', 'prong4' if big else 'bezel')
    return ring('s19-ring-tide-band', lay, size, 'scallop', w=2.8, t=1.6)


@set_piece('s19-ring-stacker', 'Ocean Swallowtail Stacker', 'ring', SET,
           'Dainty band with a little swallowtail and a single wave curl breaking away on each side.')
def build_s19_ring_stacker(size=6.0):
    def lay(L):
        swallow(L, 'S')
        wave(L, 4.4, 1, 'S', -0.9, 1)
        wave(L, -4.4, 1, 'S', -0.9, -1)
    return ring('s19-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.9, t_bot=1.4, t_top=1.5)


@set_piece('s19-ring-bypass', 'Ocean Swallowtail Bypass Ring', 'ring', SET,
           'Open bypass: a swallowtail on one end, an aqua pear sea drop on the other.')
def build_s19_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); swallow(L, 'M', rot=-15); return union(L.parts), L.seats
    def end_b():
        L = Layout(); drop(L, 0, 0, (6, 4), 'aqua', 60); return union(L.parts), L.seats
    return bypass('s19-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s19-ring-toi-et-moi', 'Ocean Swallowtail Toi et Moi', 'ring', SET,
           'Two swallowtails in flight together, a large aqua stained-glass one and a small sapphire-bodied one, on a split shank.')
def build_s19_ring_toi_et_moi(size=6.0):
    def lay(L):
        swallow(L, 'L', -4.6, 1.6, 18)
        swallow(L, 'M', 6.4, -2.0, -18, wing='sapphire')
    return ring('s19-ring-toi-et-moi', lay, size, 'split', dihedral=10, gap_top=3.0)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s19-cuff-wave', 'Ocean Swallowtail Wave Cuff', 'bracelet', SET,
           'Cuff with a running wave scroll across the top and a large jewelled swallowtail at the crest.')
def build_s19_cuff_wave(size=None):
    def lay(L):
        swallow(L, 'XL')
        for d in (1, -1):
            wave(L, d * 9.0, 5, 'M', -1.25, d)
            gem(L, 2.5, d * 31.0, 0, 'sapphire')
    return cuff('s19-cuff-wave', lay, w=4.0, t=1.7)


@set_piece('s19-bangle-tide', 'Ocean Tide Bangle', 'bracelet', SET,
           'Slim closed bangle wrapped in a running wave scroll, with eight aqua and sapphire stones.')
def build_s19_bangle_tide(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        C = 2 * math.pi * R
        seg = C / 8
        for k in range(8):
            xs = -math.pi * R + (k + 0.5) * seg
            gem(L, 2.5, xs, 0, 'aqua' if k % 2 else 'sapphire')
            stem(L, (xs, -1.0), (xs + seg, -1.0), WIRE, WIRE)
            wave(L, xs + 3.95, 5, 'S', -1.0, 1)
    return bangle('s19-bangle-tide', lay, w=2.6, t=1.6)


@set_piece('s19-chain-bracelet', 'Ocean Swallowtail Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one engraved swallowtail station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s19_chain_bracelet(size=None):
    return station('s19-chain-bracelet', 'bracelet', lambda L: swallow(L, 'M'))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s19-pendant', 'Ocean Swallowtail Pendant', 'necklace', SET,
           'Jewelled swallowtail pendant with an aqua pear sea drop beneath its tails, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s19_pendant(size=None):
    def lay(L):
        info = swallow(L, 'XL', hang=True)
        yb = -info['body_len'] * 0.38
        stem(L, (0, yb + 0.5), (0, yb - 2.6), 0.55)
        drop(L, 0, yb - 4.6, (7, 5), 'aqua', 90)
    return pendant('s19-pendant', lay)


@set_piece('s19-station-necklace', 'Ocean Swallowtail Wave Bar Necklace', 'necklace', SET,
           'A little swallowtail riding a wave-scroll bar, two curls each side, on a 16 in chain.',
           bom=BOM['necklace16'])
def build_s19_station_necklace(size=None):
    def lay(L):
        swallow(L, 'S', 0, 1.2)
        for d in (1, -1):
            wave(L, d * 2.8, 2, 'S', -0.2, d, tail=1.2)
            gem(L, 2.0, d * 11.6, 0, 'sapphire')
    return station('s19-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s19-studs', 'Ocean Swallowtail Studs', 'earrings', SET,
           'Engraved swallowtail studs (pair) with sapphire bodies.', bom=BOM['stud'], qty=2)
def build_s19_studs(size=None):
    return earring('s19-studs', lambda L: swallow(L, 'M'), 'stud')


@set_piece('s19-drops', 'Ocean Swallowtail Drops', 'earrings', SET,
           'Little swallowtails trailing an aqua pear sea drop (pair), on ear wires.', bom=BOM['drop'], qty=2)
def build_s19_drops(size=None):
    def lay(L):
        info = swallow(L, 'S', hang=True)
        yb = -info['body_len'] * 0.38
        stem(L, (0, yb + 0.4), (0, yb - 2.0), 0.5)
        drop(L, 0, yb - 3.6, (6, 4), 'aqua', 90)
    return earring('s19-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s19-anklet', 'Ocean Tide Anklet', 'anklet', SET,
           'Anklet station of an aqua pear sea drop between two breaking waves (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s19_anklet(size=None):
    def lay(L):
        drop(L, 0, 0, (6, 4), 'aqua', 90)
        for d in (1, -1):
            wave(L, d * 2.2, 1, 'S', -0.2, d)
    return station('s19-anklet', 'anklet', lay)


@set_piece('s19-tiara', 'Ocean Swallowtail Tiara', 'tiara', SET,
           'Swallowtails rising over a running wave scroll, a large jewelled swallowtail at the centre and aqua sea drops between.',
           bom=BOM['tiara'])
def build_s19_tiara(size=None):
    def lay(L):
        for d in (1, -1):
            wave(L, d * 2.0, 14, 'M', 1.9, d)
        flyers = [(0, 15.5, 'XL', 0), (24, 11.0, 'L', -14), (44, 7.6, 'M', -24)]
        for x, h, s, r in flyers:
            for sg_ in ((1, -1) if x else (1,)):
                swallow(L, s, sg_ * x, h, sg_ * r, wing='aqua')
                stem(L, (sg_ * x, 2.0), (sg_ * x, h - 1.0), 0.55)
        for x, h, d, c in ((12, 9.0, (6, 4), 'aqua'), (34, 7.0, (5, 3), 'sapphire'), (54, 5.4, (5, 3), 'aqua')):
            for sg_ in (1, -1):
                drop(L, sg_ * x, h, d, c, 90)
                stem(L, (sg_ * x, 2.0), (sg_ * x, h), 0.5)
    return tiara('s19-tiara', lay)
