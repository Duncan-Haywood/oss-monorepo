"""Set s40, "Blush Bouquet": vintage romantic engagement style, a white centre in a bouquet of pink stones.

Theme: a white fancy-cut centre stone (oval, pear or marquise) raised in claws over a hidden halo of tiny
pink stones, on a collar edged in milgrain beads; beside it, posies: little flowers made of stones, a white
heart ringed with pink petals, each posy edged in milgrain too; pink marquise petals as the leaves.
Shanks are engraved with a running scroll. Designed to look best in 14k vermeil or rose vermeil.
Two motifs at a ladder of scales, so every piece reads as one bouquet:
  bouquet head (white centre in claws, pink 1.5 mm hidden halo, milgrain collar)
    XL  oval 8x6       (statement ring, pendant, tiara centre)
    L   pear 7x5       (toi et moi, drops, pendant, cuff)
    M   oval 6x4       (cluster, bypass, stations)
    MQ  marquise 8x4   (tiara, cuff)
  (fancy centres stay 4 mm wide or more: smaller fancy claws read thin and cast poorly)
  posy (white centre stone, pink stone petals round it, milgrain rim)
    PL  2 mm white centre, six 1.5 mm pink petals
    PS  1.5 mm white centre, five 1.5 mm pink petals
  petal: a pink marquise 4x2 in claws, used like a leaf.
Palette: white centres, pink and blush petals (the owner's board: pink around white, vermeil gold).
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so
from pieces import *  # noqa: F401,F403

SET = 's40'
THEME = 'Blush Bouquet'
PT = 1.0          # collar / posy plate thickness
HD = 1.5          # halo and petal stone size (bead set)
BZ = 0.0          # bead-set girdle height over the plate: low, so the drilled seats keep more metal round them
HEAD = dict(XL=('oval', (8, 6)), L=('pear', (7, 5)), M=('oval', (6, 4)), MQ=('marquise', (8, 4)))
POSY = dict(PL=(2.0, 6, 2.25), PS=(1.5, 5, 1.95))   # centre d, petals, petal radius


# ------------------------------------------------------------------ milgrain + engraving

def s40_milgrain(line, z=PT, r=0.38, pitch=0.85):
    """a row of tiny beads along a line, half sunk into the plate's top edge (milgrain)."""
    n = max(6, int(line.length / pitch))
    return union([M.sphere(r, 10).translate([q.x, q.y, z])
                  for q in (line.interpolate(i / n, normalized=True) for i in range(n))])


def s40_scroll(x0, x1, amp=0.45, period=3.6, y0=0.0):
    """centre-lines of an engraved running scroll from x0 to x1: a wave and a small leaf-flick at each crest."""
    n = max(8, int(abs(x1 - x0) / 0.25))
    xs = np.linspace(x0, x1, n)
    ph = (xs - x0) * 2 * math.pi / period
    lines = [[(x, y0 + amp * math.sin(p)) for x, p in zip(xs, ph)]]
    sgn = 1 if x1 > x0 else -1
    k = 0
    while True:
        xc = x0 + sgn * (period / 4 + k * period / 2)
        if sgn * (x1 - xc) < 0.8:
            break
        yc = y0 + amp * (1 if k % 2 == 0 else -1)
        lines.append([(xc, yc), (xc + sgn * 0.55, yc * 0.15)])
        k += 1
    return lines


def s40_engrave(p, lines, surf_z=0.35, r=0.3, depth=0.24, f=None):
    """cut fine engraved grooves (about 0.55 mm wide, 0.24 mm deep) into a ring shank's top surface.
    lines are centre-lines in the ring's flat local frame (x along the band); the shank must be of even
    thickness there (its surface sits at local z = surf_z)."""
    f = f or Wrap(p.Rtop - 0.35)
    zc = surf_z + r - depth
    for l in lines:
        p.cutters.append(warped(capsule_chain([[x, y, zc] for x, y in l], r, 10), f, 0.35))


# ------------------------------------------------------------------ the motifs

def s40_head_parts(size='M', rot=90, color='white', halo='pink', lift=0.0):
    """(metal, seats, collar) of a bouquet head: fancy centre stone in claws, raised a little over a ring
    of bead-set pink stones (the hidden halo), on a milgrain-edged collar. Long axis along local y (rot 90)."""
    shape, d = HEAD[size]
    m = min(d)
    out = sa.rotate(fancy_outline(shape, d[0], d[1]), rot, origin=(0, 0))
    seats = [dict(kind='prong', shape=shape, d=d, pos=(0, 0, PT + fz(m) - 0.55 + lift), rot=rot, color=color)]
    path = out.buffer(HD / 2 + 0.95, 32).exterior   # clear of the claws
    n = int(path.length / (HD + 0.8))
    pts = [path.interpolate((i + 0.5) / n, normalized=True) for i in range(n)]
    collar = so.unary_union([out.buffer(0.9)] + [q.buffer(HD / 2 + 0.7, 32) for q in pts]).buffer(0.35).buffer(-0.35)
    for q in pts:
        seats.append(dict(kind='bezel', d=HD, pos=(q.x, q.y, PT + BZ), color=halo))
    ring_ = collar.difference(out.buffer(-0.5))   # open under the centre: light through the stone, less metal
    parts = [plate(ring_, PT, refine=None), s40_milgrain(collar.buffer(-0.05).exterior)]
    return union(parts), seats, collar


def s40_head(L, size='M', x=0.0, y=0.0, rot=90, spin=0.0, color='white', halo='pink'):
    m, s, collar = s40_head_parts(size, rot, color, halo)
    L.put(m, s, x=x, y=y, rot=spin)
    return sa.translate(sa.rotate(collar, spin, origin=(0, 0)), x, y)


def s40_posy_parts(size='PS', centre='white', petal='pink', milgrain=True):
    """(metal, seats, outline) of a posy: a white stone ringed with pink stone petals, on a scalloped plate."""
    dc, n, r = POSY[size]
    seats = [dict(kind='bezel', d=dc, pos=(0, 0, PT + BZ), color=centre)]
    discs = [sg.Point(0, 0).buffer(dc / 2 + 0.7, 32)]
    for i in range(n):
        a = 2 * math.pi * i / n + math.pi / 2
        q = (r * math.cos(a), r * math.sin(a))
        seats.append(dict(kind='bezel', d=HD, pos=(q[0], q[1], PT + BZ), color=petal))
        discs.append(sg.Point(*q).buffer(HD / 2 + 0.68, 32))
    out = so.unary_union(discs).buffer(0.25).buffer(-0.25)
    parts = [plate(out, PT, refine=None)]
    if milgrain:
        parts.append(s40_milgrain(out.buffer(-0.05).exterior, r=0.34, pitch=0.78))
    return union(parts), seats, out


def s40_posy(L, size='PS', x=0.0, y=0.0, rot=0.0, centre='white', petal='pink', milgrain=True):
    m, s, out = s40_posy_parts(size, centre, petal, milgrain)
    L.put(m, s, x=x, y=y, rot=rot)
    return sa.translate(sa.rotate(out, rot, origin=(0, 0)), x, y)


def s40_petal(L, x, y, rot, color='pink', d=(4, 2)):
    """a pink marquise petal in claws on a slim pad: the bouquet's leaves. rot = direction of its long axis."""
    pad = sa.rotate(sa.scale(fancy_outline('marquise', d[0], d[1]), 0.8, 0.8, origin=(0, 0)), rot, origin=(0, 0))
    L.put(plate(pad.buffer(0.45), PT, refine=None),
          [dict(kind='prong', shape='marquise', d=d, pos=(0, 0, PT + fz(min(d)) - 0.35), rot=rot, color=color)],
          x=x, y=y)


def s40_leaf(L, x, y, rot, length=3.6):
    L.put(leaf(length, length * 0.5), x=x, y=y, rot=rot)


def s40_dot(L, x, y, color='pink', d=HD):
    """a single bead-set accent stone in a milgrain ring."""
    disc = sg.Point(0, 0).buffer(d / 2 + 0.75, 32)
    L.put(union([plate(disc, PT, refine=None), s40_milgrain(disc.buffer(-0.05).exterior, r=0.32, pitch=0.75)]),
          [dict(kind='bezel', d=d, pos=(0, 0, PT + BZ), color=color)], x=x, y=y)


def s40_wire(L, pts, r=0.5, z=0.5):
    L.put(capsule_chain([[x, y, z] for x, y in pts], r, 10))


# ------------------------------------------------------------------ rings (6)

SHANK_E = dict(w_bot=2.4, w_top=2.4, t_bot=1.45, t_top=1.45)   # even band: room for the engraving


@set_piece('s40-ring-statement', 'Blush Bouquet Statement Ring', 'ring', SET,
           'A white 8x6 oval raised in claws over a hidden halo of pink stones, milgrain collar, a pink posy '
           'and a pink marquise petal on each shoulder, and an engraved scroll down the shank.')
def build_s40_ring_statement(size=6.0):
    def lay(L):
        s40_head(L, 'XL')
        for sgn in (1, -1):
            s40_posy(L, 'PS', sgn * 8.6, 0, sgn * 10)
            s40_leaf(L, sgn * 5.6, sgn * 4.4, 90 + sgn * 40, 3.4)
            s40_leaf(L, sgn * 5.6, -sgn * 4.4, -90 - sgn * 40, 3.4)
    p = ring('s40-ring-statement', lay, size, 'slim', **SHANK_E)
    for sgn in (1, -1):
        s40_engrave(p, s40_scroll(sgn * 12.5, sgn * 27.0))
    return p


@set_piece('s40-ring-toi-et-moi', 'Blush Bouquet Toi et Moi', 'ring', SET,
           'A white 7x5 pear in a hidden pink halo beside a pink posy (a white heart with six pink petals), '
           'both milgrain-edged, on an engraved shank.')
def build_s40_ring_toi_et_moi(size=6.0):
    def lay(L):
        s40_head(L, 'L', -2.6, 1.0, rot=90, spin=-35)
        s40_posy(L, 'PL', 5.0, -2.4, 15)
    p = ring('s40-ring-toi-et-moi', lay, size, 'slim', **SHANK_E)
    for sgn in (1, -1):
        s40_engrave(p, s40_scroll(sgn * 11.0, sgn * 27.0))
    return p


@set_piece('s40-ring-cluster', 'Blush Bouquet Cluster Ring', 'ring', SET,
           'A white 6x4 oval in a hidden pink halo, gathered with two pink posies like a hand-tied bouquet, engraved shank.')
def build_s40_ring_cluster(size=6.0):
    def lay(L):
        s40_head(L, 'M', 0, 0, rot=90)
        for sgn in (1, -1):
            s40_posy(L, 'PS', sgn * 6.2, sgn * 2.2, sgn * 20)
    p = ring('s40-ring-cluster', lay, size, 'slim', **SHANK_E)
    for sgn in (1, -1):
        s40_engrave(p, s40_scroll(sgn * 10.5, sgn * 27.0))
    return p


@set_piece('s40-ring-half-eternity', 'Blush Bouquet Pink Half Eternity', 'ring', SET,
           'Stackable half-eternity band: fifteen pink 1.5 mm stones across the top, a white one every fourth, '
           'between two rows of milgrain beads that run all the way round.')
def build_s40_ring_half_eternity(size=6.0):
    def lay(L):
        n, pitch = 15, 2.35
        for i in range(n):
            x = (i - (n - 1) / 2) * pitch
            L.seat('bezel', HD, x, 0, 0.35 + BZ, 'white' if i % 4 == 3 else 'pink')
    return ring('s40-ring-half-eternity', lay, size, 'beaded', w=2.3, t=1.5, bead_r=0.38)


@set_piece('s40-ring-stacker', 'Blush Bouquet Engraved Stacker', 'ring', SET,
           'Dainty engraved band, a running scroll all round, with one small pink posy on top.')
def build_s40_ring_stacker(size=6.0):
    def lay(L):
        s40_posy(L, 'PS')
    p = ring('s40-ring-stacker', lay, size, 'slim', w_bot=2.2, w_top=2.2, t_bot=1.4, t_top=1.4)
    R = p.Rtop - 0.35
    C = 2 * math.pi * R
    for sgn in (1, -1):
        s40_engrave(p, s40_scroll(sgn * 4.6, sgn * (C / 2 - 0.4), amp=0.4, period=3.2))
    return p


@set_piece('s40-ring-bypass', 'Blush Bouquet Bypass Ring', 'ring', SET,
           'Open bypass: a white 6x4 oval in its pink halo meets a pink posy across the finger.')
def build_s40_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); s40_head(L, 'M', rot=60); return union(L.parts), L.seats
    def end_b():
        L = Layout(); s40_posy(L, 'PL'); return union(L.parts), L.seats
    return bypass('s40-ring-bypass', size, end_a, end_b, color='white', leaves=False)
