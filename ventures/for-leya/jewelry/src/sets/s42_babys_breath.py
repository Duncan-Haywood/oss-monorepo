"""Set s42, "Baby's Breath": white centre stones in airy sprays of tiny blush and pink florets.

Theme: a bridal posy. Fine branching stems (0.9 mm wire) end in tiny five-lobed florets, each
holding a bead-set 1.5 mm blush or pink stone, with closed metal buds along the stems, the way
baby's breath foams around a bouquet. The sprays frame white oval and round centre stones in prongs.
Palette: white centres, blush and pink florets, rose vermeil.
One motif family at a ladder of scales, so every piece reads as the same bouquet:
  XL  8x6 white oval with sprays (statement ring, pendant, tiara centre)
  L   6x4 / 7x5 white oval with sprays or a floret halo (cluster, toi et moi, cuff, drops)
  M   posy: a 3 mm white round in prongs ringed by six florets (studs, stations, bangle)
  S   a single spray of three to five florets (stacker, eternity, anklet, tiara sides)
"""
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so
from pieces import *  # noqa: F401,F403

SET = 's42'
THEME = "Baby's Breath"
PT = 0.95          # plate thickness under florets and centres
SR = 0.45          # stem radius (0.9 mm wire)
FD = 1.5           # floret stone
BLUSH = ('blush', 'pink')


# ------------------------------------------------------------------ the floret and the spray

def s42_floret_poly(x, y, d=FD, rot=0.0):
    """five-lobed floret outline around a tiny stone."""
    r = d / 2 + 0.62     # leaves a 0.25 mm+ rim around the bead-setting post (d/2 + 0.35)
    discs = [sg.Point(x, y).buffer(r, 24)]
    for i in range(5):
        a = math.radians(rot + 72 * i + 90)
        discs.append(sg.Point(x + (r - 0.1) * math.cos(a), y + (r - 0.1) * math.sin(a)).buffer(0.5, 16))
    return so.unary_union(discs)


def s42_floret_seat(x, y, color='blush', d=FD):
    return dict(kind='bezel', d=d, pos=(x, y, PT + 0.12), color=color)


def s42_backs(L, depth=1.35):
    """flat pieces only: a small boss behind every bead-set floret. The bead-setting post reaches about
    1.2 mm below a 0.95 mm plate and its light hole would leave a thin-walled tube sticking out of the back;
    the boss buries it (wall >= 0.5 mm) and reads as a neat round gallery from behind."""
    for st in list(L.seats):
        if not isinstance(st['d'], tuple) and st['d'] < 2.3:
            x, y, _ = st['pos']
            L.put(M.cylinder(depth + 0.25, 0.9, 1.05, 24).translate([x, y, -depth]))


def s42_bezier(p0, p1, p2, n=10):
    return [((1 - u) ** 2 * p0[0] + 2 * (1 - u) * u * p1[0] + u ** 2 * p2[0],
             (1 - u) ** 2 * p0[1] + 2 * (1 - u) * u * p1[1] + u ** 2 * p2[1]) for u in np.linspace(0, 1, n)]


def s42_spray_parts(length=6.0, tips=3, spread=80.0, buds=2, colors=BLUSH, stem=True, bow=0.18, sub=0.0):
    """A spray pointing +y from the origin: a stem forks into `tips` pedicels, each ending in a floret;
    `buds` metal buds on short side twigs. Returns (metal, seats)."""
    lines, pads, seats, balls = [], [], [], []
    f = (0.0, length * 0.42) if stem else (0.0, 0.0)
    if stem:
        lines.append([(0.0, 0.0), f])
    r = length - f[1]
    for i in range(tips):
        th = math.radians(-spread / 2 + spread * i / max(1, tips - 1)) if tips > 1 else 0.0
        c = abs(i - (tips - 1) / 2) / max(1.0, (tips - 1) / 2)     # 0 middle .. 1 outer
        rr = r * (1.0 - 0.24 * c)                                       # domed head: middle reaches furthest
        t = (f[0] + rr * math.sin(th), f[1] + rr * math.cos(th))
        mid = ((f[0] + t[0]) / 2 - bow * (t[1] - f[1]) * math.sin(th), (f[1] + t[1]) / 2 + bow * abs(t[0] - f[0]) * 0.3)
        lines.append(s42_bezier(f, mid, t))
        if sub:   # the pedicel forks again into two florets: the airy, two-level baby's-breath head
            for k, dth in enumerate((-0.62, 0.62)):
                tt = (t[0] + sub * math.sin(th + dth), t[1] + sub * math.cos(th + dth))
                lines.append([t, tt])
                pads.append(s42_floret_poly(tt[0], tt[1], rot=29 * (i + k)))
                seats.append(s42_floret_seat(tt[0], tt[1], colors[(i + k) % len(colors)]))
            balls.append(t)
        else:
            pads.append(s42_floret_poly(t[0], t[1], rot=math.degrees(th) * 1.3 + 17 * i))
            seats.append(s42_floret_seat(t[0], t[1], colors[i % len(colors)]))
    for j in range(buds):
        s = 1 if j % 2 == 0 else -1
        y0 = f[1] * (0.45 + 0.3 * (j // 2)) if stem else 0.0
        b = (s * length * 0.32, y0 + length * 0.3)
        lines.append(s42_bezier((0.0, y0), (s * length * 0.12, y0 + length * 0.18), b))
        balls.append(b)
    parts = [plate(so.unary_union(pads), PT, refine=None)]
    parts += [capsule_chain([(x, y, SR) for x, y in l], SR, 10) for l in lines]
    parts += [M.sphere(0.62, 14).scale([1, 1, 0.85]).translate([x, y, 0.55]) for x, y in balls]
    return union(parts), seats


def s42_spray(L, x, y, ang=90.0, **kw):
    """place a spray whose tip direction is `ang` degrees (90 = +y)."""
    m, s = s42_spray_parts(**kw)
    L.put(m, s, x=x, y=y, rot=ang - 90)


def s42_posy_parts(d=3.0, n=6, color='white', colors=BLUSH, ring_r=None):
    """M: a white round in prongs on a little dome, ringed by florets (a baby's-breath halo)."""
    ring_r = ring_r or d / 2 + 1.35
    pads, seats = [sg.Point(0, 0).buffer(d * 0.42 + 0.5, 32)], []
    for i in range(n):
        a = math.radians(90 + 360 * i / n)
        x, y = ring_r * math.cos(a), ring_r * math.sin(a)
        pads.append(s42_floret_poly(x, y, rot=math.degrees(a)))
        seats.append(s42_floret_seat(x, y, colors[i % len(colors)]))
    seats.append(dict(kind='prong4', d=d, pos=(0, 0, PT + fz(d)), color=color, rot=45))
    return plate(so.unary_union(pads).buffer(0.2).buffer(-0.2), PT, refine=None), seats


def s42_posy(L, x=0.0, y=0.0, rot=0.0, **kw):
    m, s = s42_posy_parts(**kw)
    L.put(m, s, x=x, y=y, rot=rot)


def s42_oval_parts(d=(8, 6), rot=90.0, color='white', halo=False, colors=BLUSH):
    """L/XL: a white oval in prongs (long axis along local y by default) on a low gallery plate,
    optionally ringed by a halo of florets."""
    out = sa.rotate(fancy_outline('oval', d[0], d[1]), rot, origin=(0, 0))
    pads = [sa.scale(out, 0.62, 0.62, origin=(0, 0)).buffer(0.5)]
    seats = [dict(kind='prong', shape='oval', d=d, pos=(0, 0, PT + fz(min(d)) - 0.75), rot=rot, color=color)]
    if halo:
        ring_ = out.buffer(FD / 2 + 0.55, 32).exterior
        n = int(ring_.length / (FD + 1.1))
        for i in range(n):
            q = ring_.interpolate(i / n, normalized=True)
            pads.append(s42_floret_poly(q.x, q.y, rot=31 * i))
            seats.append(s42_floret_seat(q.x, q.y, colors[i % len(colors)]))
        pads.append(out.buffer(0.3))
    return plate(so.unary_union(pads).buffer(0.2).buffer(-0.2), PT, refine=None), seats


def s42_oval(L, x=0.0, y=0.0, rot=0.0, **kw):
    m, s = s42_oval_parts(**kw)
    L.put(m, s, x=x, y=y, rot=rot)


def s42_round(L, x, y, d=4.0, color='white'):
    L.put(plate(sg.Point(0, 0).buffer(d * 0.42 + 0.4, 32), PT, refine=None), x=x, y=y)
    L.seats.append(dict(kind='prong4', d=d, pos=(x, y, PT + fz(d)), color=color, rot=45))


def s42_stem(L, pts, z=SR):
    L.put(capsule_chain([(x, y, z) for x, y in pts], SR, 10))


# ------------------------------------------------------------------ rings (6)

@set_piece('s42-ring-statement', "Baby's Breath Statement Ring", 'ring', SET,
           'An 8x6 white oval in prongs with a spray of blush florets spilling down each shoulder.')
def build_s42_ring_statement(size=6.0):
    def lay(L):
        s42_oval(L, d=(8, 6))
        s42_spray(L, 3.0, 0.2, 4, length=5.0, tips=3, spread=84, buds=2, sub=1.55)
        s42_spray(L, -3.0, -0.2, 184, length=5.0, tips=3, spread=84, buds=2, sub=1.55, colors=('pink', 'blush'))
    return ring('s42-ring-statement', lay, size, 'taper', w_top=3.0)


@set_piece('s42-ring-halo', "Baby's Breath Halo Ring", 'ring', SET,
           'A 6x4 white oval ringed by a halo of tiny blush and pink florets, with a bud on each shoulder.')
def build_s42_ring_halo(size=6.0):
    def lay(L):
        s42_oval(L, d=(6, 4), halo=True)
        for sgn in (1, -1):
            s42_spray(L, sgn * 4.6, 0, 90 - sgn * 90, length=3.6, tips=1, buds=2, stem=True)
    return ring('s42-ring-halo', lay, size, 'split', gap_top=4.2)


@set_piece('s42-ring-eternity', "Baby's Breath Half Eternity", 'ring', SET,
           'A fine stem runs over the top of the band, set with nine blush and pink florets between metal buds.')
def build_s42_ring_eternity(size=6.0):
    def lay(L):
        n, pitch = 9, 3.0
        xs = [(i - (n - 1) / 2) * pitch for i in range(n)]
        pads, pts = [], []
        for i, x in enumerate(xs):
            y = 0.2 if i % 2 else -0.2
            pads.append(s42_floret_poly(x, y, rot=23 * i))
            L.seats.append(s42_floret_seat(x, y, BLUSH[i % 2]))
            pts.append((x, y))
        L.put(plate(so.unary_union(pads), PT, refine=None))
        s42_stem(L, [(xs[0] - 2.2, 0)] + pts + [(xs[-1] + 2.2, 0)])
        for sgn in (1, -1):
            L.put(M.sphere(0.62, 14).scale([1, 1, 0.85]), x=sgn * (xs[-1] + 2.4), z=0.55)
    return ring('s42-ring-eternity', lay, size, 'slim', w_bot=1.7, w_top=2.0, t_bot=1.4, t_top=1.5)


@set_piece('s42-ring-stacker', "Baby's Breath Stacker", 'ring', SET,
           'A dainty band with one little spray of three florets lying along the top.')
def build_s42_ring_stacker(size=6.0):
    def lay(L):
        s42_spray(L, -3.4, 0, 0, length=6.0, tips=3, spread=70, buds=2)
        s42_stem(L, [(-6.5, 0), (-3.4, 0)])
    return ring('s42-ring-stacker', lay, size, 'slim', w_bot=1.7, w_top=1.9, t_bot=1.45, t_top=1.55)


@set_piece('s42-ring-bypass', "Baby's Breath Bypass Ring", 'ring', SET,
           'An open bypass: a 4 mm white round at one end, a spray of florets at the other.')
def build_s42_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); s42_round(L, 0, 0, 4.0)
        for i, a in enumerate((200, 250, 300)):
            x, y = 3.3 * math.cos(math.radians(a)), 3.3 * math.sin(math.radians(a))
            L.put(plate(s42_floret_poly(x, y, rot=20 * i), PT, refine=None))
            L.seats.append(s42_floret_seat(x, y, BLUSH[i % 2]))
        return union(L.parts), L.seats
    def end_b():
        L = Layout(); s42_spray(L, -1.5, 0, 20, length=5.0, tips=3, spread=80, buds=1, colors=('pink', 'blush'))
        return union(L.parts), L.seats
    return bypass('s42-ring-bypass', size, end_a, end_b, leaves=False, color='white')


@set_piece('s42-ring-toi-et-moi', "Baby's Breath Toi et Moi", 'ring', SET,
           'A 6x4 white oval and a 5 mm white round side by side, tied with a spray of florets between them.')
def build_s42_ring_toi_et_moi(size=6.0):
    def lay(L):
        s42_oval(L, -3.4, 0.5, 20, d=(6, 4))
        s42_round(L, 3.6, -0.6, 5.0)
        s42_spray(L, 0.2, -1.6, -60, length=4.4, tips=3, spread=80, buds=0, stem=True)
        s42_spray(L, -0.2, 1.4, 120, length=3.6, tips=2, spread=60, buds=0, stem=True, colors=('pink', 'blush'))
    return ring('s42-ring-toi-et-moi', lay, size, 'taper', w_top=3.0)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s42-cuff', "Baby's Breath Cuff", 'bracelet', SET,
           'A cuff with a 7x5 white oval at the centre and sprays of florets trailing away along the wrist.')
def build_s42_cuff(size=None):
    def lay(L):
        s42_oval(L, d=(7, 5))
        for sgn in (1, -1):
            s42_spray(L, sgn * 3.6, 0, 90 - sgn * 90, length=6.0, tips=3, spread=80, buds=2, sub=1.55,
                      colors=BLUSH if sgn > 0 else ('pink', 'blush'))
            s42_spray(L, sgn * 15.5, 0, 90 - sgn * 90, length=5.0, tips=3, spread=80, buds=2)
            s42_stem(L, [(sgn * 9.6, 0), (sgn * 15.5, 0)])
            s42_spray(L, sgn * 23.5, 0, 90 - sgn * 90, length=3.2, tips=1, buds=2)
            s42_stem(L, [(sgn * 19.5, 0), (sgn * 23.5, 0)])
    return cuff('s42-cuff', lay, w=4.0, t=1.7)


@set_piece('s42-bangle', "Baby's Breath Bangle", 'bracelet', SET,
           'A slim closed bangle with eight little posies of florets round it, each around a white stone.')
def build_s42_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            s42_posy(L, x, 0, i * 30, d=2.0, n=5, ring_r=2.15, colors=BLUSH if i % 2 else ('pink', 'blush'))
        s42_backs(L, 1.2)
    return bangle('s42-bangle', lay, w=2.6, t=1.6)


@set_piece('s42-chain-bracelet', "Baby's Breath Chain Bracelet", 'bracelet', SET,
           'A fine chain bracelet with one posy station: a 3 mm white round ringed by six florets (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s42_chain_bracelet(size=None):
    return station('s42-chain-bracelet', 'bracelet', lambda L: (s42_posy(L), s42_backs(L)))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s42-pendant', "Baby's Breath Pendant", 'necklace', SET,
           'A bridal posy pendant: an 8x6 white oval cradled in sprays of florets, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s42_pendant(size=None):
    def lay(L):
        s42_oval(L, 0, 0, 0, d=(8, 6))
        s42_spray(L, 1.9, 2.2, 50, length=5.6, tips=3, spread=80, buds=1, sub=1.5)
        s42_spray(L, -1.9, 2.2, 130, length=5.6, tips=3, spread=80, buds=1, sub=1.5, colors=('pink', 'blush'))
        s42_spray(L, 0, -2.6, -90, length=5.2, tips=3, spread=90, buds=2)
        s42_stem(L, [(0, 2.6), (0, 5.8)])
        L.put(plate(s42_floret_poly(0, 5.8), PT, refine=None)); L.seats.append(s42_floret_seat(0, 5.8, 'pink'))
        s42_backs(L)
    return pendant('s42-pendant', lay)


@set_piece('s42-station-necklace', "Baby's Breath Station Necklace", 'necklace', SET,
           'A bar of two florets sprays meeting at a 4 mm white round, on a 16 in chain.', bom=BOM['necklace16'])
def build_s42_station_necklace(size=None):
    def lay(L):
        s42_round(L, 0, 0, 4.0)
        s42_spray(L, 2.2, 0, 0, length=6.0, tips=3, spread=80, buds=2)
        s42_spray(L, -2.2, 0, 180, length=6.0, tips=3, spread=80, buds=2, colors=('pink', 'blush'))
        s42_backs(L)
    return station('s42-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s42-studs', "Baby's Breath Studs", 'earrings', SET,
           'Posy studs (pair): a 3 mm white round ringed by six blush and pink florets.', bom=BOM['stud'], qty=2)
def build_s42_studs(size=None):
    return earring('s42-studs', lambda L: (s42_posy(L), s42_backs(L)), 'stud')


@set_piece('s42-drops', "Baby's Breath Drops", 'earrings', SET,
           'A 6x4 white oval hanging below a small spray of florets (pair) on ear wires.', bom=BOM['drop'], qty=2)
def build_s42_drops(size=None):
    def lay(L):
        s42_oval(L, 0, -4.6, 0, d=(6, 4))
        s42_spray(L, 0, -2.6, 90, length=5.4, tips=3, spread=90, buds=2)
        s42_backs(L)
    return earring('s42-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s42-anklet', "Baby's Breath Anklet", 'anklet', SET,
           'An anklet chain with one station: a single spray of florets lying along the chain (9 in chain).',
           bom=BOM['anklet'])
def build_s42_anklet(size=None):
    def lay(L):
        s42_spray(L, -3.6, 0, 0, length=6.6, tips=3, spread=80, buds=2)
        s42_backs(L)
    return station('s42-anklet', 'anklet', lay)


@set_piece('s42-tiara', "Baby's Breath Tiara", 'tiara', SET,
           'A bridal tiara of rising baby\'s-breath sprays around an 8x6 white oval, with 6x4 ovals and white rounds '
           'among them, for a stock tiara band.', bom=BOM['tiara'])
def build_s42_tiara(size=None):
    def lay(L):
        cy = 14.0
        s42_oval(L, 0, cy, 0, d=(8, 6))
        s42_stem(L, [(0, 1.2), (0, cy - 3.0)])
        for sgn in (1, -1):
            cols = BLUSH if sgn > 0 else ('pink', 'blush')
            s42_spray(L, sgn * 2.6, cy + 2.6, 90 - sgn * 40, length=5.0, tips=3, spread=80, buds=1, sub=1.5, colors=cols)
            s42_spray(L, sgn * 3.0, cy - 2.6, 90 - sgn * 125, length=4.2, tips=3, spread=80, buds=0, colors=cols)
            # side ovals on their own stems
            ox, oy = sgn * 16.0, 10.0
            s42_stem(L, [(sgn * 10.0, 1.2), (sgn * 13.5, 4.0), (ox, oy - 3.5)])
            s42_oval(L, ox, oy, 0, d=(6, 4))
            s42_spray(L, ox, oy + 2.4, 90 - sgn * 15, length=4.6, tips=3, spread=80, buds=1, colors=cols)
            # rising sprays across the band, shorter toward the ends
            for k, x in enumerate((7.0, 24.0, 31.0, 38.0, 46.0, 53.0)):
                h = max(4.2, 11.5 - 0.15 * x)
                s42_spray(L, sgn * x, 1.2, 90 - sgn * (8 + 2 * k), length=h, tips=3, spread=70, buds=2,
                          sub=1.4 if x < 40 else 0.0, colors=cols)
            for x, h in ((27.5, 8.0), (42.0, 5.6)):
                s42_stem(L, [(sgn * x, 1.2), (sgn * x, h - 2.6)])
                s42_round(L, sgn * x, h, 3.0)
        s42_backs(L)
    return tiara('s42-tiara', lay)
