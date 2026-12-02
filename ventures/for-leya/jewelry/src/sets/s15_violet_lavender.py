"""Set s15, "Violet & Lavender": sweet violets and lavender sprigs, purple and lilac.

Two motifs that always appear together:
  violet   five petals: two broad upper petals behind, two side petals, one wide lower lip,
           with a stone in the throat. Scale ladder (upper-petal length, centre stone):
             XL 4.6 mm, 3.0 mm  (statement ring, pendant, cuff and tiara centres)
             L  3.7 mm, 2.5 mm  (cluster, bypass, drops)
             M  2.9 mm, 2.0 mm  (bands, studs, stations)   flat petals (cast cleanly at this size)
             S  2.3 mm, 1.5 mm  (eternity, stackers, anklet) flat petals
  lavender a sprig: a fine stem carrying a zigzag spike of 1.5 mm lavender stones that narrows to a tip.
Palette: lavender stones throughout, white and blush accents for lilac; heart-shaped violet leaves.
"""
from pieces import *  # noqa: F401,F403

SET = 's15'
THEME = 'Violet & Lavender'

VK = dict(XL=1.0, L=0.8, M=0.63, S=0.5)          # scale of the violet relative to XL
VD = dict(XL=3.0, L=2.5, M=2.0, S=1.5)           # centre stone
VIOLET_LEAF = dict(a=0.5, b=0.5, notch=0.0)


def violet_motif(size='M', color='lavender', back=False, flat=None, pt=0.95):
    """One sweet violet, flower 'up' = +y. Returns (metal, seats) in a flat local frame.
    flat=True forces flat petals (studs: small tilted petal tips cast thin)."""
    k, d = VK[size], VD[size]
    flat = size in ('M', 'S') if flat is None else flat
    tf = 1.0 if size == 'XL' else 0.6 if size == 'L' else 0.0
    rnd = ROUND
    side = ROUND if flat else dict(a=0.55, b=0.3, ruffle=0.05, ruffle_n=3)
    low = dict(a=0.5, b=0.3) if flat else dict(a=0.5, b=0.3, ruffle=0.06, ruffle_n=3)
    spec = [(62, 4.6, 4.0, 14, 0.0, rnd), (118, 4.6, 4.0, 14, 0.0, rnd),
            (8, 4.2, 3.4, 10, 0.35, side), (172, 4.2, 3.4, 10, 0.35, side),
            (270, 4.8, 4.8, 8, 0.7, low)]
    parts = []
    for ang, Lp, Wp, tilt, z, shp in spec:
        if flat:
            ptm = petal3d(Lp * k, Wp * k, pt, shp, 0, 0.0, 0.05, False)
            z = z * 0.6
        else:
            ptm = petal3d(Lp * k, Wp * k, pt, shp, tilt * tf, 0.18 * tf, 0.28 * tf, k > 0.9)
            z = z * k
        parts.append(ptm.translate([0, 0, z]).rotate([0, 0, ang]))
    if flat:
        zc = 0.42 + 0.45 + 0.43 * d
        kind = 'bezel'
    else:
        zc = 0.7 * k + 0.43 * d + 0.25
        kind = 'prong4'
    zb = -(0.43 * d + 1.6 - zc) - 0.12 if (back and d < 2.3) else 0.0  # cover the bead post on flat pieces
    zb = min(zb, 0.0)
    parts.append(M.cylinder(zc - zb, 0.36 * d + 0.4, 0.36 * d + 0.4, 32).translate([0, 0, zb]))
    return union(parts), [dict(kind=kind, d=d, pos=(0, 0, zc), color=color)]


def violet(L, size='M', x=0.0, y=0.0, rot=0.0, color='lavender', z=0.0, back=False, flat=None, pt=0.95):
    m, s = violet_motif(size, color, back, flat, pt)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def vleaf(L, x, y, rot, length=4.0):
    L.put(leaf(length, length * 0.62), x=x, y=y, rot=rot)


SPIKE_T, SPIKE_Z, SPIKE_DY = 1.2, -0.05, 1.75


def spike_motif(n=6, stem=2.5, d=1.5, colors=('lavender',), tip=True, back=False):
    """Lavender sprig along +y from (0,0): a stem wire, then a spike of whorls, each a small stone in the
    middle with a cast bud either side, narrowing to a bud tip. n ~ spike length in 1.35 mm steps."""
    t = SPIKE_T
    levels = max(2, int(round(n * 1.35 / SPIKE_DY)))
    seats, discs, buds = [], [], []
    zs = t + SPIKE_Z
    for i in range(levels):
        frac = i / max(1, levels - 1)
        yi = stem + 0.9 + i * SPIKE_DY
        seats.append(dict(kind='bezel', d=d, pos=(0, yi, zs), color=colors[i % len(colors)]))
        discs.append(sg.Point(0, yi).buffer(d / 2 + 0.55, 24))
        bx, br = 1.2 - 0.25 * frac, 0.62 - 0.08 * frac
        for sgn in (-1, 1):
            discs.append(sg.Point(sgn * bx, yi + 0.45).buffer(br, 16))
            buds.append(M.sphere(br, 14).scale([1, 1, 0.8]).translate([sgn * bx, yi + 0.45, t]))
    top_y = stem + 0.9 + (levels - 1) * SPIKE_DY
    if tip:
        discs.append(sg.Point(0, top_y + 1.35).buffer(0.6, 16))
        buds.append(M.sphere(0.6, 14).scale([1, 1, 0.8]).translate([0, top_y + 1.35, t]))
    body = so.unary_union(discs).buffer(0.3).buffer(-0.3)
    metal = [plate(body, t, refine=None),
             capsule_chain([[0, 0, 0.45], [0, stem + 1.2, 0.45]], 0.45, 10)] + buds
    if back:  # flat pieces: a backing under the spike so the bead posts don't poke out the back as thin tubes
        zb = zs - (0.43 * d + 1.6) - 0.12
        metal.append(plate(body.buffer(-0.2), -zb + 0.1, z0=zb, refine=None))
    return union(metal), seats


def lavender(L, x=0.0, y=0.0, rot=0.0, n=6, stem=2.5, colors=('lavender',), tip=True, back=False):
    """Place a sprig; rot=0 points the spike to +y, rot=-90 to +x."""
    m, s = spike_motif(n, stem, 1.5, colors, tip, back)
    L.put(m, s, x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s15-ring-statement', 'Violet Statement Ring', 'ring', SET,
           'One large sweet violet with a 3 mm lavender stone in its throat and a lavender sprig along each shoulder.')
def build_s15_ring_statement(size=6.0):
    def lay(L):
        violet(L, 'XL', 0, 0.4)
        lavender(L, 4.4, -0.6, -90, n=5, stem=0.6)
        lavender(L, -4.4, -0.6, 90, n=5, stem=0.6)
    return ring('s15-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s15-ring-posy', 'Violet Posy Ring', 'ring', SET,
           'A posy cluster: one violet between two smaller violets, two heart-leaves tucked beneath.')
def build_s15_ring_posy(size=6.0):
    def lay(L):
        vleaf(L, -3.0, -3.0, 215, 3.6); vleaf(L, 3.0, -3.0, -35, 3.6)
        violet(L, 'M', -5.0, -0.4, 22, 'white')
        violet(L, 'M', 5.0, -0.4, -22, 'white')
        violet(L, 'L', 0, 0.5, 0, 'lavender')
    return ring('s15-ring-posy', lay, size, 'split', gap_top=4.0)


@set_piece('s15-ring-eternity', 'Violet Half-Eternity Band', 'ring', SET,
           'Seven small violets across the top of a slim band, lavender and white centres.')
def build_s15_ring_eternity(size=6.0):
    def lay(L):
        for i, x in enumerate((-12.6, -8.4, -4.2, 0, 4.2, 8.4, 12.6)):
            violet(L, 'S', x, 0, 0, 'lavender' if i % 2 == 0 else 'white')
    return ring('s15-ring-eternity', lay, size, 'slim', w_bot=1.8, w_top=2.0, t_bot=1.5, t_top=1.6)


@set_piece('s15-ring-stacker', 'Lavender Sprig Stacker', 'ring', SET,
           'Dainty band with a single lavender sprig lying across the top.')
def build_s15_ring_stacker(size=6.0):
    def lay(L):
        lavender(L, -5.2, 0, -90, n=6, stem=1.0)
    return ring('s15-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s15-ring-bypass', 'Violet & Lavender Bypass Ring', 'ring', SET,
           'Open bypass: one end a violet, the other a lavender sprig.')
def build_s15_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); violet(L, 'L'); return union(L.parts), L.seats
    def end_b():
        L = Layout(); lavender(L, 0, -3.2, 0, n=5, stem=0.4); return union(L.parts), L.seats
    return bypass('s15-ring-bypass', size, end_a, end_b, leaves=False)


@set_piece('s15-ring-garland', 'Violet & Lavender Garland Band', 'ring', SET,
           'Half band: a violet in the middle, lavender sprigs running out to small violets at each side.')
def build_s15_ring_garland(size=6.0):
    def lay(L):
        violet(L, 'M', 0, 0, 0, 'lavender')
        lavender(L, 2.2, 0, -90, n=4, stem=0.2, tip=False)
        lavender(L, -2.2, 0, 90, n=4, stem=0.2, tip=False)
        violet(L, 'S', 10.2, 0, -10, 'white'); violet(L, 'S', -10.2, 0, 10, 'white')
    return ring('s15-ring-garland', lay, size, 'slim', w_top=2.2)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s15-cuff', 'Violet & Lavender Cuff', 'bracelet', SET,
           'Cuff with a large violet at the centre, smaller violets and lavender sprigs trailing out to each end.')
def build_s15_cuff(size=None):
    def lay(L):
        violet(L, 'XL', 0, 0.3)
        for sgn in (-1, 1):
            lavender(L, sgn * 4.6, -0.4, -90 * sgn, n=5, stem=0.6)
            violet(L, 'L', sgn * 15.0, 0, -sgn * 15, 'white')
            lavender(L, sgn * 18.2, -0.2, -90 * sgn, n=4, stem=0.4)
            violet(L, 'M', sgn * 27.5, 0, sgn * 20, 'lavender')
    return cuff('s15-cuff', lay, w=4.2, t=1.7)


@set_piece('s15-bangle', 'Violet Bangle', 'bracelet', SET,
           'Slim closed bangle with eight small violets spaced round it, lavender and white centres.')
def build_s15_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        C = 2 * math.pi * R
        for i in range(6):
            x = (i * C / 6 + C / 2) % C - C / 2
            violet(L, 'L', x, 0, 0, 'lavender' if i % 2 else 'white')
            lavender(L, x + 4.0, 0, -90, n=4, stem=0.4, tip=True)
    return bangle('s15-bangle', lay, w=2.6, t=1.6)


@set_piece('s15-chain-bracelet', 'Violet & Lavender Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one station: a small violet and a lavender sprig (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s15_chain_bracelet(size=None):
    def lay(L):
        violet(L, 'M', -3.0, 0, back=True)
        lavender(L, -1.0, 0, -90, n=4, stem=0.0, back=True)
    return station('s15-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s15-pendant', 'Violet & Lavender Pendant', 'necklace', SET,
           'A large violet with two lavender sprigs falling below it in a V between heart-leaves, on an 18 in chain.', bom=BOM['necklace18'])
def build_s15_pendant(size=None):
    def lay(L):
        lavender(L, -0.9, -1.5, 162, n=5, stem=3.6, back=True)
        lavender(L, 0.9, -1.5, 198, n=5, stem=3.6, back=True)
        vleaf(L, -3.4, -4.6, 215, 3.4); vleaf(L, 3.4, -4.6, -35, 3.4)
        violet(L, 'XL', 0, 0, 0, 'lavender', z=0.3, back=True)
    return pendant('s15-pendant', lay)


@set_piece('s15-station-necklace', 'Lavender Bar Necklace', 'necklace', SET,
           'Bar of two lavender sprigs meeting at a violet, on a 16 in chain.', bom=BOM['necklace16'])
def build_s15_station_necklace(size=None):
    def lay(L):
        lavender(L, 2.2, 0, -90, n=5, stem=0.2, back=True)
        lavender(L, -2.2, 0, 90, n=5, stem=0.2, back=True)
        violet(L, 'M', 0, 0, 0, 'lavender', back=True)
    return station('s15-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s15-studs', 'Violet Studs', 'earrings', SET, 'Sweet-violet studs (pair) with lavender centres.',
           bom=BOM['stud'], qty=2)
def build_s15_studs(size=None):
    return earring('s15-studs', lambda L: violet(L, 'L', back=True, flat=True), 'stud')


@set_piece('s15-drops', 'Lavender & Violet Drops', 'earrings', SET,
           'A small violet with a lavender sprig hanging below it (pair) on ear wires.', bom=BOM['drop'], qty=2)
def build_s15_drops(size=None):
    def lay(L):
        lavender(L, 0, 0.5, 180, n=6, stem=1.0, back=True)
        violet(L, 'M', 0, 1.6, 0, 'lavender', back=True)
    return earring('s15-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s15-anklet', 'Lavender Anklet', 'anklet', SET,
           'Anklet chain with one station: a lavender sprig and a tiny violet (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s15_anklet(size=None):
    def lay(L):
        violet(L, 'S', -2.6, 0, 0, 'white', back=True)
        lavender(L, -1.2, 0, -90, n=4, stem=0.0, back=True)
    return station('s15-anklet', 'anklet', lay)


@set_piece('s15-tiara', 'Violet & Lavender Tiara', 'tiara', SET,
           'Tiara of lavender sprigs rising in an arc behind a row of violets, a large violet at the centre.',
           bom=BOM['tiara'])
def build_s15_tiara(size=None):
    def lay(L):
        xs = [x for x in range(-56, 57, 8)]
        for sx in range(-52, 53, 8):   # sprigs between the violets, symmetric about the centre
            ax = abs(sx)
            n = 8 if ax <= 8 else 7 if ax <= 24 else 6 if ax <= 40 else 4
            lavender(L, sx, 1.2, -sx * 0.35, n=n, stem=4.5 + max(0, 4 - ax / 14.0), back=True)
        for x in xs:
            ax = abs(x)
            s = 'XL' if ax == 0 else 'L' if ax <= 16 else 'M' if ax <= 40 else 'S'
            h = {'XL': 6.0, 'L': 4.4, 'M': 3.6, 'S': 3.0}[s]
            violet(L, s, x, h, 0, 'lavender' if s in ('XL', 'L') or (ax // 8) % 2 == 0 else 'white', back=True)
            L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.0, h - 1.0), 0.5]], 0.55, 10))
    return tiara('s15-tiara', lay)
