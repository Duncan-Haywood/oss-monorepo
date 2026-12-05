"""Set s37, "Hearts & Lockets": puffed locket-look hearts with engraved scrolls, padlock hearts and little keys.

Three motifs, one family, at a ladder of scales:
  locket   a solid puffed heart with a raised lip round the edge (the look of a closed locket, not a
           hinged one), an engraved inner seam line, engraved scroll curls on the lobes and a jewel in
           the middle.
  padlock  a puffed heart with a wire shackle on top, a jewel for the keyhole and a pierced key slot.
  key      a slim skeleton key whose bow is a little puffed heart holding a bead-set stone.
Scale ladder (heart width mm, centre stone mm):
  XL 13.0 / 3.5   (statement ring, pendant, tiara centre)
  L  10.0 / 3.0   (cuff centre, cluster, tiara)
  M   7.5 / 2.0   (bypass, studs, stations, cuff)
  S   5.4 / 1.5   (half eternity, bangle, anklet, accents)
Palette: ruby and pink, with blush and white accents.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
from pieces import *  # noqa: F401,F403

SET = 's37'
THEME = 'Hearts & Lockets'
# width, base plate, puff, centre stone, groove radius (0 = no engraving)
SCALE = dict(XL=(13.0, 1.0, 1.0, 3.5, 0.33), L=(10.0, 1.0, 0.85, 3.0, 0.3),
             M=(7.5, 1.0, 0.7, 2.0, 0.0), S=(5.4, 1.0, 0.55, 1.5, 0.0))


# ------------------------------------------------------------------ motif geometry

def heart_shape(w):
    """2D heart, point down (-y), centred on its bounding box; width w."""
    h = heart(w)
    b = h.bounds
    return sa.translate(h, -(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2)


def puff_fn(w, t, puff):
    """height of the domed top surface at (x, y)."""
    a, b = w / 2, w * 0.46

    def surf(x, y):
        r2 = (np.asarray(x) / a) ** 2 + (np.asarray(y) / b) ** 2
        return t + puff * np.clip(1 - r2, 0, 1) ** 0.6
    return surf


def puffed(shape, w, t, puff):
    """flat-bottomed plate of `shape`, its top domed like a puffed heart."""
    m = plate(shape, t, refine=None).refine_to_length(0.35)
    a, b = w / 2, w * 0.46

    def warp(P):
        P = np.asarray(P, float)
        r2 = (P[:, 0] / a) ** 2 + (P[:, 1] / b) ** 2
        k = np.clip(P[:, 2] / t, 0, 1)
        return np.stack([P[:, 0], P[:, 1], P[:, 2] + puff * np.clip(1 - r2, 0, 1) ** 0.6 * k], 1)
    return m.warp_batch(warp)


def groove(pts2d, surf, r, closed=False):
    """an engraved line: a capsule chain sunk into the domed surface (subtract it)."""
    pts = [[x, y, float(surf(x, y)) + 0.1] for x, y in pts2d]
    return capsule_chain(pts, r, 8, closed=closed)


def spiral(cx, cy, r0, r1, turns, a0, sense=1, n=None):
    n = n or int(28 * turns)
    out = []
    for i in range(n + 1):
        u = i / n
        a = a0 + sense * 2 * math.pi * turns * u
        r = r0 + (r1 - r0) * u
        out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return out


def scroll(cx, cy, r0, r1, turns, a0, sense=1, z=0.5, r=0.45):
    """a raised wire scroll curl (wire 0.9 mm across), for filigree between motifs."""
    return capsule_chain([[x, y, z] for x, y in spiral(cx, cy, r0, r1, turns, a0, sense)], r, 8)


def locket_parts(size='XL', color='ruby', engrave=True, stone=True):
    """(metal, seats) for a locket-look heart, centred on the origin, point down."""
    w, t, puff, d, gr = SCALE[size]
    shp = heart_shape(w)
    surf = puff_fn(w, t, puff)
    body = puffed(shp, w, t, puff)
    lip = plate(shp.difference(shp.buffer(-0.7, join_style=1)), t + 0.45, refine=None)
    metal = union([body, lip])
    cuts = []
    if engrave and gr:
        seam = shp.buffer(-1.45, join_style=1).exterior
        n = int(seam.length / 0.45)
        cuts.append(groove([(seam.interpolate(i * seam.length / n).x, seam.interpolate(i * seam.length / n).y)
                            for i in range(n)], surf, gr * 0.85, closed=True))
        cy = w * 0.13
        for sgn in (-1, 1):
            cuts.append(groove(spiral(sgn * w * 0.22, cy, w * 0.035, w * 0.13, 1.25, math.pi / 2 if sgn > 0 else math.pi / 2,
                                      -sgn), surf, gr))
            # flourish: a tail curving down from the curl toward the point
            tail = [(sgn * (w * 0.22 + w * 0.13 * math.cos(a)), cy + w * 0.13 * math.sin(a) * 1.6 - w * 0.0)
                    for a in np.linspace(-0.2, -1.25, 9)]
            cuts.append(groove(tail, surf, gr * 0.9))
    if cuts:
        metal = metal - union(cuts)
    seats = []
    if stone:
        sy = -w * 0.1 if engrave and gr else 0.0
        seats.append(dict(kind='bezel', d=d, pos=(0, sy, float(surf(0, sy)) + 0.05), color=color))
    return metal, seats


def padlock_parts(size='M', color='ruby'):
    """(metal, seats): puffed heart with a shackle, jewel keyhole and pierced slot."""
    w, t, puff, d, gr = SCALE[size]
    shp = heart_shape(w)
    surf = puff_fn(w, t, puff)
    body = puffed(shp, w, t, puff)
    top = shp.bounds[3]
    wr = max(0.5, 0.045 * w)
    rs = 0.24 * w
    cy = top - 0.12 * w
    arc = [[rs * math.cos(a), cy + rs * math.sin(a) * 1.15, t * 0.55] for a in np.linspace(-0.25, math.pi + 0.25, 24)]
    shackle = capsule_chain(arc, wr, 10)
    ky = 0.02 * w
    slot_w = max(0.8, 0.1 * w)
    slot = plate(sg.Polygon([(-slot_w / 2, ky - 0.2 * w), (slot_w / 2, ky - 0.2 * w),
                             (slot_w * 0.35, ky - d * 0.4), (-slot_w * 0.35, ky - d * 0.4)]), 6, -2, refine=None)
    metal = union([body, shackle]) - slot
    seats = [dict(kind='bezel' if d >= 2.3 else 'cup', d=d, pos=(0, ky + 0.06 * w, float(surf(0, ky + 0.06 * w)) + 0.05),
                  color=color)]
    return metal, seats


def key_parts(length=14.0, bow='S', color='pink'):
    """(metal, seats): a skeleton key along +x, its bow a puffed heart (point toward the shaft) at x=0."""
    w, t, puff, d, gr = SCALE[bow]
    shp = sa.rotate(heart_shape(w), 90, origin=(0, 0))
    surf0 = puff_fn(w, t, puff)
    b = puffed(heart_shape(w), w, t, puff).rotate([0, 0, 90])
    x0 = shp.bounds[2] - 0.6
    sr = 0.6
    shaft = capsule_chain([[x0, 0, sr], [length - sr, 0, sr]], sr, 12)
    collar = capsule_chain([[x0 + 1.2, -1.0, sr], [x0 + 1.2, 1.0, sr]], 0.55, 10)
    bw = min(2.4, 0.2 * length + 0.4)
    bh = min(2.6, 0.17 * length + 0.4)
    bit = sg.box(length - bw, -bh, length, -0.3)
    notch = sg.box(length - bw * 0.62, -bh - 0.1, length - bw * 0.62 + 0.8, -bh + 0.9)
    bit = bit.difference(notch).buffer(0.25, join_style=1).buffer(-0.25, join_style=1)
    metal = union([b, shaft, collar, plate(bit, 1.0, 0.1, refine=None)])
    # bow stone: the heart rotated 90 deg, so its centre (0, 0) stays put
    seats = [dict(kind='cup', d=d, pos=(0, 0, float(surf0(0, 0)) + 0.05), color=color)]
    return metal, seats


def locket(L, size='XL', x=0.0, y=0.0, rot=0.0, color='ruby', engrave=True, stone=True):
    m, s = locket_parts(size, color, engrave, stone)
    L.put(m, s, x=x, y=y, rot=rot)


def padlock(L, size='M', x=0.0, y=0.0, rot=0.0, color='ruby'):
    m, s = padlock_parts(size, color)
    L.put(m, s, x=x, y=y, rot=rot)


def key(L, length=14.0, x=0.0, y=0.0, rot=0.0, bow='S', color='pink'):
    m, s = key_parts(length, bow, color)
    L.put(m, s, x=x, y=y, rot=rot)


def heart_stone(L, s, x, y, rot=-90, color='ruby', pt=1.0):
    """a heart-cut stone in prongs on a small round pad (rot -90 = point down)."""
    L.put(M.cylinder(pt, s * 0.36, s * 0.32, 32), x=x, y=y)
    L.seats.append(dict(kind='prong', shape='heart', d=(s, s), pos=(x, y, pt + 0.43 * s + 0.15), rot=rot, color=color))


# ------------------------------------------------------------------ rings (6)

@set_piece('s37-ring-locket', 'Locket Heart Statement Ring', 'ring', SET,
           'A big puffed locket-look heart with a raised lip, engraved scroll curls and a 3.5 mm ruby in a bezel.')
def build_s37_ring_locket(size=6.0):
    return ring('s37-ring-locket', lambda L: locket(L, 'XL'), size, 'taper', w_top=3.2, t_top=1.8)


@set_piece('s37-ring-lock-and-key', 'Lock and Key Toi et Moi', 'ring', SET,
           'Toi et moi on a split shank: a padlock heart with a ruby keyhole meets the little heart key that opens it.')
def build_s37_ring_lock_and_key(size=6.0):
    def lay(L):
        padlock(L, 'M', -3.4, 0.2, 0)
        key(L, 10.0, 2.0, 0.6, 0, 'S', 'pink')
    return ring('s37-ring-lock-and-key', lay, size, 'split', gap_top=4.2)


@set_piece('s37-ring-cluster', 'Sweetheart Scroll Cluster', 'ring', SET,
           'A 6 mm ruby heart between two 4 mm pink hearts on an engraved scroll plate, with white accents.')
def build_s37_ring_cluster(size=6.0):
    def lay(L):
        base = so.unary_union([sg.Point(0, 0.2).buffer(3.4), sg.Point(-5.0, -0.4).buffer(2.4),
                               sg.Point(5.0, -0.4).buffer(2.4)]).buffer(0.6).buffer(-0.6)
        L.put(plate(base, 1.0, refine=None))
        for sgn in (-1, 1):
            L.put(scroll(sgn * 3.6, 2.6, 0.5, 1.6, 0.8, -math.pi / 2, sgn, 1.2))
            L.put(scroll(sgn * 3.6, -2.4, 0.5, 1.6, 0.8, math.pi / 2, -sgn, 1.2))
        heart_stone(L, 6, 0, 0.2, -90, 'ruby')
        heart_stone(L, 4, -5.4, -0.4, -90 - 18, 'pink')
        heart_stone(L, 4, 5.4, -0.4, -90 + 18, 'pink')
        for sgn in (-1, 1):
            for yy in (2.4, -2.6):
                L.put(M.cylinder(0.9, 1.2, 1.1, 24), x=sgn * 2.9, y=yy)
                L.seat('cup', 1.5, sgn * 2.9, yy, 1.05, 'white')
    return ring('s37-ring-cluster', lay, size, 'taper', w_top=3.0, t_top=1.8)


@set_piece('s37-ring-half-eternity', 'Little Lockets Half Eternity', 'ring', SET,
           'Half band of seven small puffed hearts, each with a bead-set stone, ruby and pink in turn.')
def build_s37_ring_half_eternity(size=6.0):
    def lay(L):
        for i in range(7):
            x = (i - 3) * 4.9
            locket(L, 'S', x, 0, 0, 'ruby' if i % 2 == 0 else 'pink', engrave=False)
    return ring('s37-ring-half-eternity', lay, size, 'slim', w_bot=1.7, w_top=2.0, t_bot=1.4, t_top=1.5)


@set_piece('s37-ring-key-stacker', 'Little Key Stacker', 'ring', SET,
           'Dainty band with a tiny heart key lying across the top, a pink stone in its bow.')
def build_s37_ring_key_stacker(size=6.0):
    def lay(L):
        key(L, 11.0, -5.2, 0.4, 0, 'S', 'pink')
    return ring('s37-ring-key-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s37-ring-bypass', 'Two Hearts Bypass Ring', 'ring', SET,
           'Open bypass ending in two little lockets, one ruby and one pink.')
def build_s37_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); locket(L, 'M', color='ruby', engrave=False); return union(L.parts), L.seats
    def end_b():
        L = Layout(); padlock(L, 'S', color='pink'); return union(L.parts), L.seats
    return bypass('s37-ring-bypass', size, end_a, end_b, leaves=False)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s37-cuff-lockets', 'Hearts and Lockets Cuff', 'bracelet', SET,
           'Cuff with an engraved locket heart at the centre, padlock hearts either side and little hearts to the ends.')
def build_s37_cuff_lockets(size=None):
    def lay(L):
        locket(L, 'L', 0, 0, 0, 'ruby')
        for sgn in (-1, 1):
            padlock(L, 'M', sgn * 9.6, -0.6, 0, 'pink')
            locket(L, 'S', sgn * 17.0, 0, 0, 'ruby', engrave=False)
            locket(L, 'S', sgn * 23.2, 0, 0, 'pink', engrave=False)
    return cuff('s37-cuff-lockets', lay, w=4.0, t=1.7)


@set_piece('s37-bangle-padlocks', 'Padlock Hearts Bangle', 'bracelet', SET,
           'Slim closed bangle with eight tiny padlock hearts round it, ruby and pink keyholes.')
def build_s37_bangle_padlocks(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            padlock(L, 'S', x, -0.4, 0, 'ruby' if i % 2 else 'pink')
    return bangle('s37-bangle-padlocks', lay, w=2.6, t=1.6)


@set_piece('s37-chain-bracelet', 'Padlock Heart Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with one padlock heart station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s37_chain_bracelet(size=None):
    return station('s37-chain-bracelet', 'bracelet', lambda L: padlock(L, 'M', 0, -0.5, 0, 'ruby'))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s37-pendant', 'Locket Heart Pendant', 'necklace', SET,
           'Engraved locket-look heart with a 3.5 mm ruby, on an 18 in chain.', bom=BOM['necklace18'])
def build_s37_pendant(size=None):
    return pendant('s37-pendant', lambda L: locket(L, 'XL'))


@set_piece('s37-station-necklace', 'Lock and Key Bar Necklace', 'necklace', SET,
           'A heart key between two little lockets, a bar on a 16 in chain (stations at each end).', bom=BOM['necklace16'])
def build_s37_station_necklace(size=None):
    def lay(L):
        key(L, 12.0, -6.0, 0, 0, 'S', 'ruby')
        locket(L, 'S', -11.2, 0, 0, 'pink', engrave=False)
        locket(L, 'S', 8.9, 0, 0, 'pink', engrave=False)
    return station('s37-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s37-studs', 'Little Locket Studs', 'earrings', SET, 'Puffed locket heart studs (pair) with a lipped edge and pink stones.',
           bom=BOM['stud'], qty=2)
def build_s37_studs(size=None):
    return earring('s37-studs', lambda L: locket(L, 'M', color='pink', engrave=False), 'stud')


@set_piece('s37-drops', 'Heart Key Drops', 'earrings', SET, 'Little heart keys hanging bow-up from ear wires (pair), ruby in the bow.',
           bom=BOM['drop'], qty=2)
def build_s37_drops(size=None):
    return earring('s37-drops', lambda L: key(L, 15.0, 0, 0, -90, 'M', 'ruby'), 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s37-anklet', 'Little Key Anklet', 'anklet', SET,
           'Anklet chain with one tiny heart key station (9 in chain for a 7.5 in ankle).', bom=BOM['anklet'])
def build_s37_anklet(size=None):
    return station('s37-anklet', 'anklet', lambda L: key(L, 10.0, -4.4, 0, 0, 'S', 'pink'))


@set_piece('s37-tiara', 'Hearts and Lockets Tiara', 'tiara', SET,
           'An engraved locket heart crowns a row of graduated hearts and padlocks joined by scroll curls, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s37_tiara(size=None):
    def lay(L):
        spots = [(0, 'XL', 13.0, 'locket'), (14, 'L', 9.0, 'padlock'), (27, 'M', 6.6, 'locket'),
                 (38, 'M', 5.2, 'padlock'), (48, 'S', 4.2, 'locket'), (57, 'S', 3.4, 'locket')]
        for x0, s, h, kind in spots:
            for sgn in ((1,) if x0 == 0 else (-1, 1)):
                x = sgn * x0
                c = 'ruby' if s in ('XL', 'M') else 'pink'
                if kind == 'locket':
                    locket(L, s, x, h, 0, c, engrave=(s == 'XL'))
                else:
                    padlock(L, s, x, h - 1.0, 0, c)
                L.put(capsule_chain([[x, 1.0, 0.5], [x, h - SCALE[s][0] * 0.3, 0.5]], 0.55, 10))
        # wire swags joining neighbouring hearts, with scroll curls resting on the rail beneath them
        cen = [(x0, SCALE[sz][0], h - (1.0 if kind == 'padlock' else 0.0)) for x0, sz, h, kind in spots]
        for (xa, wa, ha), (xb, wb, hb) in zip(cen, cen[1:]):
            for sgn in (-1, 1):
                p0 = np.array([xa + wa * 0.28, ha - wa * 0.08])
                p2 = np.array([xb - wb * 0.28, hb - wb * 0.08])
                p1 = (p0 + p2) / 2 + [0, -2.2]
                pts = [list((1 - u) ** 2 * p0 + 2 * u * (1 - u) * p1 + u * u * p2) for u in np.linspace(0, 1, 14)]
                L.put(capsule_chain([[sgn * x, y, 0.55] for x, y in pts], 0.48, 8))
                xm = sgn * (xa + xb) / 2
                L.put(scroll(xm - 1.4, 3.9, 0.45, 1.75, 0.75, math.pi * 1.5, 1, 0.55))
                L.put(scroll(xm + 1.4, 3.9, 0.45, 1.75, 0.75, math.pi * 1.5, -1, 0.55))
    return tiara('s37-tiara', lay)
