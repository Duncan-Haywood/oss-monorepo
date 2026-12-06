"""Set s17, "Ivy & Vine": woven two-wire vines with trailing leaves, small blossoms and mint stones.

Natural, everyday and stackable. Every piece carries the same three elements:
  vine     two fine wires woven over and under each other (the ring and bangle shanks, and a flat
           woven bar on the pendants, stations, cuff and tiara)
  leaves   ivy leaves that lie ALONG the vine (about 25-32 deg off it, trailing away from the centre),
           never sticking out sideways
  blossoms small five-petal blossoms, mint centres with white accents
Scale ladder (petal length, petal width, centre stone; leaf length x width):
  XL  blossom 5.0 / 4.4 / 4.0 mm, leaf 5.0 x 2.6   (statement ring, pendant, tiara centre)
  L   blossom 3.8 / 3.4 / 3.0 mm, leaf 4.2 x 2.2   (cluster, bypass, cuff, drops)
  M   floret  3.0 / 2.7 / 2.0 mm, leaf 3.5 x 1.9   (bands, studs, stations, bangle)
  S   floret  2.3 / 2.1 / 1.5 mm, leaf 2.8 x 1.55  (stacker, half-eternity, anklet)
Palette: mint (lead), white, aqua accents.
The woven-vine ring helper follows the one in overrides/ivy-vine-trio.py (a09_vine).
"""
from pieces import *  # noqa: F401,F403

SET = 's17'
THEME = 'Ivy & Vine'
SCALE = dict(XL=(5.0, 4.4, 4.0), L=(3.8, 3.4, 3.0), M=(3.0, 2.7, 2.0), S=(2.3, 2.1, 1.5))
LEAF = dict(XL=(5.0, 2.6), L=(4.2, 2.2), M=(3.5, 1.9), S=(2.8, 1.55))


def bloom(L, size='M', x=0.0, y=0.0, rot=0.0, color='mint', z=0.0):
    pl, pw, d = SCALE[size]
    if size in ('S', 'M'):
        b, bs = floret(d, 'bezel', color, 5, pl, pw)          # flat at small sizes: casts cleanly
    else:
        b, bs = blossom(d, 'prong4', color, 5, pl, pw, ROUND, 12, layers2=(size == 'XL'))
    L.put(b, bs, x=x, y=y, z=z, rot=rot)


def ivy(L, size, x, y, rot, z=0.0):
    l, w = LEAF[size]
    L.put(leaf(l, w, 0.0, 4), x=x, y=y, z=z, rot=rot)


def flat_vine(L, x0, x1, y0=0.0, amp=0.6, pitch=4.4, wr=0.5, curve=None, z0=None):
    """two woven wires from x0 to x1 about the line y0 (+ curve(x)). The wires cross on the centre line,
    one riding over the other (z offset), and fuse there, so the vine is one solid."""
    z0 = wr if z0 is None else z0
    n = max(8, int(abs(x1 - x0) / 0.45))
    xs = np.linspace(x0, x1, n)
    k = 2 * math.pi / pitch
    for ph in (0.0, math.pi):
        pts = [[x, y0 + (curve(x) if curve else 0.0) + amp * math.sin(k * x + ph),
                z0 + 0.4 * wr * math.cos(k * x + ph)] for x in xs]
        L.put(capsule_chain(pts, wr, 10))


def vine_leaves(L, xs, size, y0=0.0, curve=None, centre=0.0, z=0.05, ang=20):
    """leaves on a flat vine, alternate sides, each trailing away from `centre` along the vine."""
    for i, x in enumerate(xs):
        y = y0 + (curve(x) if curve else 0.0)
        slope = 0.0
        if curve:
            slope = math.degrees(math.atan2(curve(x + 0.5) - curve(x - 0.5), 1.0))
        side = 1 if i % 2 else -1
        if x >= centre:
            rot = slope + side * ang
        else:
            rot = 180 + slope - side * ang
        ivy(L, size, x, y, rot, z)


def vine_ring(name, size, top, leaf_size='M', reach=17.0, keep_top=6.0, wire_r=0.6, amp=0.9, waves=7,
              buds=True, ang=30, leaf_every=1):
    """woven vine shank with leaves lying along its shoulders; `top(L)` places the centre motif."""
    p = new_ring(name, size, 'vine', wire_r=wire_r, amp=amp, waves=waves)
    R = p.Rtop - 0.5
    circ = 2 * math.pi * R
    L = Layout()
    n = waves * 2
    for i in range(n):
        if i % leaf_every:
            continue
        th = np.pi / 2 + (i + 0.25) * 2 * np.pi / n
        x = (np.pi / 2 - th) * R
        x = (x + circ / 2) % circ - circ / 2
        if abs(x) < keep_top or abs(x) > reach:
            continue
        sgn = 1 if x > 0 else -1
        y = amp * np.sin(waves * th)
        side = 1 if y >= 0 else -1
        a = side * ang * sgn
        ivy(L, leaf_size, x, y, a if sgn > 0 else 180 + a, z=-0.25)
        if buds:
            L.put(M.sphere(0.5, 14), x=x - sgn * 0.9, y=-y * 0.9, z=0.15)
    top(L)
    L.apply(p, Wrap(R))
    return p


# ------------------------------------------------------------------ rings (6)

@set_piece('s17-ring-statement', 'Ivy Statement Ring', 'ring', SET,
           'Woven vine ring with leaves trailing down both shoulders to one big blossom with a 4 mm mint centre.')
def build_s17_ring_statement(size=6.0):
    def top(L):
        ivy(L, 'L', 2.2, 0.6, 18, z=-0.1); ivy(L, 'L', -2.2, -0.6, 198, z=-0.1)
        bloom(L, 'XL', rot=8)
    return vine_ring('s17-ring-statement', size, top, 'M', reach=18.0, keep_top=6.5, wire_r=0.65)


@set_piece('s17-ring-cluster', 'Ivy Cluster Ring', 'ring', SET,
           'A mint blossom between two white florets, cupped by leaves, on a woven vine shank.')
def build_s17_ring_cluster(size=6.0):
    def top(L):
        for sg_ in (-1, 1):
            ivy(L, 'M', sg_ * 2.6, -1.4 * sg_, (0 if sg_ > 0 else 180) - 28 * sg_, z=-0.1)
        bloom(L, 'M', -4.6, 0.9, 20, 'white'); bloom(L, 'M', 4.6, -0.9, -20, 'white')
        bloom(L, 'L', 0, 0, 5)
    return vine_ring('s17-ring-cluster', size, top, 'M', reach=18.0, keep_top=8.0, wire_r=0.62)


@set_piece('s17-ring-half-eternity', 'Ivy Half-Eternity Band', 'ring', SET,
           'Seven small florets, mint and white, strung along the top of a woven vine with leaves between them.')
def build_s17_ring_half_eternity(size=6.0):
    def top(L):
        xs = [-12.6, -8.4, -4.2, 0.0, 4.2, 8.4, 12.6]
        for i, x in enumerate(xs[:-1]):
            xm = x + 2.1
            ivy(L, 'S', xm - 1.0 * (1 if xm > 0 else -1), 0.0, (0 if xm > 0 else 180) + (22 if i % 2 else -22), z=-0.15)
        for i, x in enumerate(xs):
            bloom(L, 'S', x, 0, i * 29, 'mint' if i % 2 == 0 else 'white')
    return vine_ring('s17-ring-half-eternity', size, top, 'S', reach=20.0, keep_top=15.0, wire_r=0.55, amp=0.75,
                     waves=9, buds=False)


@set_piece('s17-ring-stacker', 'Ivy Stacker', 'ring', SET,
           'Fine woven vine with tiny leaves lying along it and one mint floret: made to stack.')
def build_s17_ring_stacker(size=6.0):
    def top(L):
        ivy(L, 'S', 1.6, 0.3, 14, z=-0.1); ivy(L, 'S', -1.6, -0.3, 194, z=-0.1)
        bloom(L, 'S')
    return vine_ring('s17-ring-stacker', size, top, 'S', reach=17.0, keep_top=4.0, wire_r=0.64, amp=0.65,
                     waves=9, buds=False, ang=24)


@set_piece('s17-ring-bypass', 'Ivy Bypass Ring', 'ring', SET,
           'Open bypass ring: one end a mint blossom, the other a white floret with a trailing leaf.')
def build_s17_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); ivy(L, 'M', 1.2, 0.8, 30, z=-0.1); bloom(L, 'L'); return union(L.parts), L.seats

    def end_b():
        L = Layout(); ivy(L, 'M', -1.0, -0.6, 205, z=-0.1); bloom(L, 'M', color='white'); return union(L.parts), L.seats
    wire_r, ov, y_sep = 0.8, 40, 2.8
    p = bypass('s17-ring-bypass', size, end_a, end_b, wire_r=wire_r, overlap_deg=ov, y_sep=y_sep, leaves=False,
               color='white')
    # ivy leaves lying along both shoulders of the open wire, so the shank reads as a vine like the others
    rc = p.Ri + wire_r
    R = rc + wire_r - 0.4
    th0, th1 = np.pi / 2 - math.radians(ov) - 2 * np.pi, np.pi / 2 + math.radians(ov)
    L = Layout()
    for i, x in enumerate([8.0, 11.2, 14.4, -8.0, -11.2, -14.4]):
        th = np.pi / 2 - x / R
        if th > th1:
            th -= 2 * np.pi
        u = (th - th0) / (th1 - th0)
        y = y_sep * (u - 0.5) * (0.35 + 0.65 * (abs(u - 0.5) * 2) ** 2)
        sgn = 1 if x > 0 else -1
        side = 1 if i % 2 else -1
        a = side * 24
        ivy(L, 'M', x, y + side * 0.5, a if sgn > 0 else 180 - a, z=-0.2)
    L.apply(p, Wrap(R))
    return p


@set_piece('s17-ring-toi-et-moi', 'Ivy Toi et Moi Ring', 'ring', SET,
           'A mint pear and a white pear (6x4) side by side, each cradled by two ivy leaves, on a woven vine.')
def build_s17_ring_toi_et_moi(size=6.0):
    def top(L):
        for sg_, col in ((-1, 'mint'), (1, 'white')):
            cx, cy = sg_ * 3.3, -sg_ * 0.7
            rot = (0 if sg_ > 0 else 180) - sg_ * 14  # points outward along the vine, leaning apart
            a = math.radians(rot)
            # a leaf tucked under each point, trailing on along the vine
            ivy(L, 'M', cx + 2.0 * math.cos(a), cy + 2.0 * math.sin(a), rot + sg_ * 12, z=-0.1)
            L.put(M.cylinder(0.9, 1.7, 1.5, 32), x=cx, y=cy)
            L.seats.append(dict(kind='prong', shape='pear', d=(6, 4), pos=(cx, cy, 0.9 + fz(4) - 0.2),
                                rot=rot, color=col))
        L.put(plate(sg.box(-3.4, -1.0, 3.4, 1.0), 0.9, refine=None))
    return vine_ring('s17-ring-toi-et-moi', size, top, 'M', reach=18.0, keep_top=8.0, wire_r=0.62)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s17-cuff-vine', 'Ivy Vine Cuff', 'bracelet', SET,
           'Slim cuff with a woven vine across the top, leaves trailing both ways from a spray of blossoms.')
def build_s17_cuff_vine(size=None):
    def lay(L):
        flat_vine(L, -40, 40, 0, amp=1.0, pitch=5.4, wr=0.66, z0=0.3)
        vine_leaves(L, [-37, -32, -27, -22, -17.5, 17.5, 22, 27, 32, 37], 'L', ang=20)
        for x, s, c in [(-13.2, 'M', 'mint'), (-7.4, 'L', 'white'), (0, 'XL', 'mint'), (7.4, 'L', 'white'),
                        (13.2, 'M', 'mint')]:
            bloom(L, s, x, 0, x * 11, c)
        for sg_ in (-1, 1):
            ivy(L, 'M', sg_ * 3.9, -sg_ * 1.9, (0 if sg_ > 0 else 180) - 32 * sg_)
            ivy(L, 'M', sg_ * 10.3, sg_ * 1.7, (0 if sg_ > 0 else 180) + 28 * sg_)
    return cuff('s17-cuff-vine', lay, w=4.0, t=1.8)


@set_piece('s17-bangle-vine', 'Ivy Vine Bangle', 'bracelet', SET,
           'Closed woven-vine bangle (64 mm inside) with leaves all the way round and six small mint and white florets.')
def build_s17_bangle_vine(size=None):
    Ri = SIZES['bangle_inner_d'] / 2
    p = Piece('s17-bangle-vine', 'bracelet', None)
    waves, amp = 16, 1.3
    p.add(shank_vine(Ri, 0.8, amp, waves, n=1440))
    R = Ri + 1.6 + 0.1
    circ = 2 * math.pi * R
    L = Layout()
    n_fl = 6
    fl_x = [(-circ / 2 + (j + 0.5) * circ / n_fl) for j in range(n_fl)]
    n = waves * 2
    for i in range(n):
        th = np.pi / 2 + (i + 0.25) * 2 * np.pi / n
        x = (np.pi / 2 - th) * R
        x = (x + circ / 2) % circ - circ / 2
        if min(abs(x - f) for f in fl_x) < 4.6:
            continue
        y = amp * np.sin(waves * th)
        side = 1 if y >= 0 else -1
        ivy(L, 'M', x, y * 0.6, side * 18, z=0.3)
    for j, x in enumerate(fl_x):
        bloom(L, 'L', x, 0, j * 40, 'mint' if j % 2 == 0 else 'white', z=0.3)
    L.apply(p, Wrap(R - 0.5))
    return p


@set_piece('s17-chain-bracelet', 'Ivy Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a woven-vine station: a mint floret with leaves trailing both ways (7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s17_chain_bracelet(size=None):
    def lay(L):
        flat_vine(L, -7.0, 7.0, 0, amp=0.5, pitch=3.6, wr=0.45)
        vine_leaves(L, [-5.6, -3.0, 3.0, 5.6], 'S', ang=24)
        bloom(L, 'M')
    return station('s17-chain-bracelet', 'bracelet', lay)


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s17-pendant', 'Ivy Pendant', 'necklace', SET,
           'A big mint blossom with a woven vine sprig and leaves trailing below it, on an 18 in chain.',
           bom=BOM['necklace18'])
def build_s17_pendant(size=None):
    def lay(L):
        # vine sprig hangs below the blossom, curving gently: built along x, then turned to hang down
        S = Layout()
        cv = lambda x: 0.05 * (x - 2.0) ** 2 * 0.25
        flat_vine(S, 0.0, 12.0, 0, amp=0.5, pitch=3.8, wr=0.48, curve=cv)
        vine_leaves(S, [3.8, 6.8, 9.8], 'L', curve=cv, centre=-1.0, ang=22)
        bloom(S, 'M', 13.4, cv(13.4), 15, 'white')
        L.put(union(S.parts), S.seats, x=0.0, y=-2.0, rot=-90)
        bloom(L, 'XL', rot=10)
    return pendant('s17-pendant', lay)


@set_piece('s17-station-necklace', 'Ivy Station Necklace', 'necklace', SET,
           'A woven-vine bar with a mint blossom between two white florets and leaves trailing out, on a 16 in chain.',
           bom=BOM['necklace16'])
def build_s17_station_necklace(size=None):
    def lay(L):
        flat_vine(L, -13.0, 13.0, 0, amp=0.55, pitch=4.0, wr=0.48)
        vine_leaves(L, [-11.6, -8.6, 8.6, 11.6], 'M', ang=22)
        bloom(L, 'M', -5.0, 0, 0, 'white'); bloom(L, 'L', 0, 0, 10); bloom(L, 'M', 5.0, 0, 30, 'white')
    return station('s17-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s17-studs', 'Ivy Studs', 'earrings', SET,
           'Mint floret studs (pair), each with two little leaves tucked along one side.', bom=BOM['stud'], qty=2)
def build_s17_studs(size=None):
    def lay(L):
        for x, y, r in ((1.5, -1.5, -45), (-0.3, -2.1, -100)):
            L.put(leaf(3.5, 2.0, 0.0, 0), x=x, y=y, rot=r)
        bloom(L, 'M')
    return earring('s17-studs', lay, 'stud')


@set_piece('s17-drops', 'Ivy Trail Drops', 'earrings', SET,
           'A woven vine falling from a mint blossom with ivy leaves trailing down it (pair, on ear wires).',
           bom=BOM['drop'], qty=2)
def build_s17_drops(size=None):
    def lay(L):
        S = Layout()
        flat_vine(S, 0.0, 13.0, 0, amp=0.45, pitch=3.6, wr=0.45)
        vine_leaves(S, [3.4, 6.2, 9.0, 11.6], 'S', centre=-1.0, ang=26)
        bloom(S, 'S', 13.4, 0, 20, 'white')
        L.put(union(S.parts), S.seats, x=0.0, y=-1.6, rot=-90)
        bloom(L, 'L')
    return earring('s17-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s17-anklet', 'Ivy Anklet', 'anklet', SET,
           'Anklet with a woven-vine station of two small florets and trailing leaves (9 in chain, 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s17_anklet(size=None):
    def lay(L):
        flat_vine(L, -8.0, 8.0, 0, amp=0.5, pitch=3.6, wr=0.45)
        vine_leaves(L, [-6.4, -4.0, 4.0, 6.4], 'S', ang=24)
        bloom(L, 'S', -1.6, 0, 0, 'mint'); bloom(L, 'S', 1.6, 0, 36, 'white')
    return station('s17-anklet', 'anklet', lay)


@set_piece('s17-tiara', 'Ivy Tiara', 'tiara', SET,
           'A woven vine arching across the brow with ivy leaves trailing along it, florets, and a big mint blossom '
           'at the peak, for a stock tiara band.', bom=BOM['tiara'])
def build_s17_tiara(size=None):
    def lay(L):
        h = lambda x: 5.0 + 13.0 * math.cos(math.pi * x / 130.0) ** 4
        flat_vine(L, -62, 62, 0, amp=0.9, pitch=5.6, wr=0.6, curve=h)
        xs = [x for x in np.arange(-58, 59, 4.6) if abs(x) > 6.5 and min(abs(abs(x) - b) for b in (16, 30, 44)) > 3.2]
        vine_leaves(L, xs, 'L', curve=h, ang=26)
        for x in range(-60, 61, 10):
            L.put(capsule_chain([[x, 1.6, 0.5], [x, h(x) - 0.4, 0.5]], 0.55, 10))
            if x and h(x) > 9.0:  # a leaf on each taller stem, pointing up and out like a climbing shoot
                sg_ = 1 if x > 0 else -1
                ivy(L, 'M', x + sg_ * 0.5, 2.4 + 0.45 * (h(x) - 4.0), 90 - sg_ * 40)
        for ax, s, c in [(16, 'L', 'white'), (30, 'M', 'mint'), (44, 'M', 'white')]:
            for sg_ in (-1, 1):
                bloom(L, s, sg_ * ax, h(ax), ax * 7 * sg_, c)
        ivy(L, 'XL', 3.0, h(0) + 3.2, 50); ivy(L, 'XL', -3.0, h(0) + 3.2, 130)
        ivy(L, 'L', 5.4, h(0) + 0.4, 18); ivy(L, 'L', -5.4, h(0) + 0.4, 162)
        L.put(capsule_chain([[0, h(0), 0.5], [0, h(0) + 3.0, 0.5]], 0.55, 10))
        bloom(L, 'XL', 0, h(0) + 3.6, 0)
    return tiara('s17-tiara', lay)
