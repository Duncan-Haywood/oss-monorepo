"""Set s04, "Marquise Daisy": fresh, sunny daisies.

Theme: daisies whose petals are white marquise-cut stones radiating round a sunny yellow centre,
echoed at small sizes by slim metal-petal daisies (narrow petals, yellow centre), lone white marquise
"fallen petals" and slender daisy leaves. One motif family at a ladder of scales:
  XL  stone daisy: 8 white marquise 6x3 round a 4 mm yellow centre    (statement ring, pendant, tiara centre)
  L   stone daisy: 8 white marquise 5x2.5 round a 3.5 mm yellow centre (cuff centre, tiara)
  M   stone daisy: 6 white marquise 4x2 round a 2.5 mm yellow centre  (cluster, toi et moi, studs, stations)
  S   metal daisy: 10 slim metal petals (2.5 mm) round a 1.5 mm yellow centre (bands, chains, accents)
Palette: white and sunny yellow on bright metal, a champagne heart for contrast. Original design.

Stone daisies use shared prongs: one prong in each gap between two petals grips both girdles, each petal
has a V-prong at its outer tip, and the yellow centre sits flush in a solid hub held by the petals' inner
tip prongs. jlib's stock fancy head scales its prongs to a marquise's width, so on 4x2 to 6x3 stones it
measured 10-25 % thin metal; the shared-prong head below (after the a17 marquise-daisy override) keeps
prongs at 0.5-0.6 mm radius and measures 2-6 %.
Pieces: 6 rings, 3 bracelets, 2 necklaces, 2 pairs of earrings, 1 anklet, 1 tiara.
"""
import types
import shapely.ops as so
import jlib as _J
from pieces import *  # noqa: F401,F403

SET = 's04'
THEME = 'Marquise Daisy'
PT = 0.95  # plate thickness under the stone daisies
# stone daisies: (petals, marquise length, width, ring radius, flush centre round, prong radius)
STONE = dict(XL=(8, 6.0, 3.0, 5.35, 4.0, 0.6), L=(8, 5.0, 2.5, 4.6, 3.5, 0.56), M=(6, 4.0, 2.0, 3.4, 2.5, 0.48))
# metal daisies: (petals, petal length, petal width, centre round)
METAL = dict(S=(10, 2.5, 1.05, 1.5))
DAISY_PETAL = dict(a=0.45, b=0.3)


# ------------------------------------------------------------------ shared-prong marquise heads

class MarqD(tuple):
    """(length, width) of a marquise seat that also carries its prong plan through Layout/Seat."""

    def __new__(cls, L, W, angs, pr, floor=None):
        t = super().__new__(cls, (L, W))
        t.angs, t.pr, t.floor = angs, pr, floor  # floor: seat height above the piece's base (z=0)
        return t


def _prong_xy(L, W, angs, pr):
    poly = fancy_outline('marquise', L, W, 64)
    out = []
    for a in angs:
        a = math.radians(a)
        q = poly.exterior.intersection(sg.LineString([(0, 0), (3 * L * math.cos(a), 3 * L * math.sin(a))]))
        if q.geom_type == 'MultiPoint':
            q = max(q.geoms, key=lambda g: g.distance(sg.Point(0, 0)))
        q = np.array([q.x, q.y])
        out.append(q + q / (np.linalg.norm(q) + 1e-9) * (pr - 0.22))
    return out


def _head(L, W, angs, pr, floor=None):
    poly = fancy_outline('marquise', L, W, 64)
    m = min(L, W)
    base_z, top_z = -(0.43 * m + 0.6), 0.12 * m + 0.3
    parts = []
    for top in _prong_xy(L, W, angs, pr):
        bot = top * 0.42
        knee = M.sphere(pr, 14).translate([top[0], top[1], -0.25 * m])
        parts.append(M.batch_hull([M.sphere(pr, 14).translate([bot[0], bot[1], base_z]), knee]))
        parts.append(M.batch_hull([knee, M.sphere(pr, 14).translate([top[0], top[1], top_z])]))
    parts.append(plate(sa.scale(poly, 0.9, 0.9, origin=(0, 0)), 0.7, -0.27 * m - 0.8, refine=None))  # solid gallery
    ped_lo = base_z - 1.8 if floor is None else max(base_z - 1.8, -floor)  # no pedestal below the base
    parts.append(plate(sa.scale(poly, 0.45, 0.45, origin=(0, 0)).buffer(pr), base_z + 0.6 - ped_lo, ped_lo, refine=None))
    return union(parts)


def _cutter(L, W):
    poly = fancy_outline('marquise', L, W, 64)
    m = min(L, W)
    big, hole = poly.buffer(0.03), sa.scale(poly, 0.42, 0.42, origin=(0, 0))
    return union([M.hull_points(np.concatenate([_J._poly_pts(big, -0.01 * m), _J._poly_pts(big, 0.7 * m),
                                                _J._poly_pts(hole, -0.27 * m)])),
                  M.hull_points(np.concatenate([_J._poly_pts(hole, -0.26 * m), _J._poly_pts(hole, -(m + 1.6))]))])


def _dome(L, W, angs, pr, floor=None):
    """no-gem version: a smooth domed metal cabochon of the marquise outline in the same head."""
    poly = fancy_outline('marquise', L, W, 64)
    m = min(L, W)
    layers = [_J._poly_pts(sa.scale(poly, 0.6, 0.6, origin=(0, 0)), -(0.43 * m)), _J._poly_pts(poly, -0.02 * m)]
    for ph in np.linspace(0.15, 1.45, 9):
        layers.append(_J._poly_pts(sa.scale(poly, math.cos(ph), math.cos(ph), origin=(0, 0)), 0.3 * m * math.sin(ph)))
    return union([M.hull_points(np.concatenate(layers)), _head(L, W, angs, pr, floor)])


def finish(piece):
    """Swap the stock fancy head for the shared-prong head on every MarqD seat of a built piece."""
    def build(self, gems=True):
        metal = union(self.metal)
        cuts, stones, adds = list(self.cutters), [], []
        for s in self.seats:
            T = s.frame
            if isinstance(s.d, MarqD):
                L, W = s.d
                if gems:
                    adds.append(_head(L, W, s.d.angs, s.d.pr, s.d.floor).transform(T))
                    cuts.append(_cutter(L, W).transform(T))
                    stones.append((_J.fancy_stone('marquise', L, W).transform(T), s))
                else:
                    adds.append(_dome(L, W, s.d.angs, s.d.pr, s.d.floor).transform(T))
            elif gems:
                add, cut, stone = _J.seat_parts(s)
                if add is not None:
                    adds.append(add)
                cuts.append(cut)
                stones.append((stone, s))
            else:
                adds.append(_J.bead_parts(s))
        metal = union([metal] + adds)
        if cuts:
            metal = metal - union(cuts)
        if self.finger_cut is not None:
            metal = metal - self.finger_cut
        metal, self.bridges = _J.bridge_components(metal)
        return metal, stones
    piece.build = types.MethodType(build, piece)
    return piece


# ------------------------------------------------------------------ motifs

def stone_daisy_part(size='L', centre='yellow', petal='white'):
    """Marquise petals round a flush yellow centre, shared prongs between petals, V-prongs at the tips."""
    n, pl, pw, r, cd, pr = STONE[size]
    m = min(pl, pw)
    zg = PT + fz(m)
    seats, discs, metal = [], [], []
    polys = []
    for i in range(n):
        a = 90 + 360.0 * i / n
        x, y = r * math.cos(math.radians(a)), r * math.sin(math.radians(a))
        seats.append(dict(kind='prong', shape='marquise', d=MarqD(pl, pw, (0, 180), pr, zg), pos=(x, y, zg), rot=a,
                          color=petal))
        out = sa.translate(sa.rotate(fancy_outline('marquise', pl, pw), a, origin=(0, 0)), x, y)
        polys.append(out)
        discs.append(sa.translate(sa.rotate(sa.scale(fancy_outline('marquise', pl, pw), 0.5, 0.5, origin=(0, 0)), a,
                                            origin=(0, 0)), x, y).buffer(0.6))
    for i in range(n):  # one prong in each gap, where the two girdles come within ~0.6 mm
        ab = math.radians(90 + 360.0 * (i + 0.5) / n)
        best, dmin = None, 9.0
        for rr in np.linspace(r * 1.3, r * 0.4, 200):
            pt = sg.Point(rr * math.cos(ab), rr * math.sin(ab))
            dd = min(pt.distance(polys[i]), pt.distance(polys[(i + 1) % n]))
            if dd <= 0.3:
                best = rr
                break
            if dd < dmin:
                best, dmin = rr, dd
        cx, cy = best * math.cos(ab), best * math.sin(ab)
        metal.append(capsule_chain([[cx * 0.93, cy * 0.93, PT - 0.2], [cx, cy, zg - 0.25 * m],
                                    [cx, cy, zg + 0.12 * m + 0.3]], pr, 14))
        discs.append(sg.Point(cx, cy).buffer(pr + 0.4))
    discs.append(sg.Point(0, 0).buffer(max(cd * 0.5, r - pl * 0.25 - 0.2), 64))  # solid hub
    seats.append(dict(kind='flush', d=cd, pos=(0, 0, zg), color=centre))
    ztop = zg - (0.03 * cd + 0.6) / 1.29  # 0.5 mm ledge under the girdle
    metal.append(M.cylinder(ztop - (PT - 0.2), cd * 0.5 - 0.1, cd * 0.5 - 0.1, 40).translate([0, 0, PT - 0.2]))
    metal.insert(0, plate(so.unary_union(discs).buffer(0.35).buffer(-0.35), PT, refine=None))
    return union(metal), seats


def metal_daisy_part(size='S', centre='yellow'):
    n, pl, pw, d = METAL[size]
    return floret(d, 'bezel', centre, n, pl, pw, shape=DAISY_PETAL)


def daisy(L, size='L', x=0.0, y=0.0, rot=0.0, centre='yellow', z=0.0):
    """Place a daisy of the ladder: marquise-stone petals at M and up, slim metal petals at S."""
    m, s = stone_daisy_part(size, centre) if size in STONE else metal_daisy_part(size, centre)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def blade(L, x, y, rot, length=3.8):
    """Slim daisy leaf."""
    L.put(leaf(length, max(1.5, length * 0.42)), x=x, y=y, rot=rot)


def petal_stone(L, x, y, rot, size=(4.0, 2.0), color='white'):
    """A lone white marquise 'fallen petal' in a six-prong head on a small plate."""
    pl, pw = size
    base = plate(sa.scale(fancy_outline('marquise', pl, pw), 0.6, 0.6, origin=(0, 0)).buffer(0.55), PT, refine=None)
    zs = PT + 0.43 * min(pl, pw) + 0.35
    seat = dict(kind='prong', shape='marquise', d=MarqD(pl, pw, (0, 180, 62, -62, 118, -118), 0.48, zs),
                pos=(0, 0, zs), rot=0, color=color)
    L.put(base, [seat], x=x, y=y, rot=rot)


def _sub(fn):
    L = Layout(); fn(L); return union(L.parts), L.seats


# ------------------------------------------------------------------ rings (6)

@set_piece('s04-ring-statement', 'Marquise Daisy Statement Ring', 'ring', SET,
           'One big daisy of eight white 6x3 marquise petals round a 4 mm yellow centre, a slim leaf on each shoulder.')
def build_s04_ring_statement(size=6.0):
    def lay(L):
        daisy(L, 'XL')
        blade(L, 9.6, 0.4, 6, 4.0); blade(L, -9.6, -0.4, 186, 4.0)
    return finish(ring('s04-ring-statement', lay, size, 'taper', w_bot=1.8, w_top=2.8, t_bot=1.4, t_top=1.7))


@set_piece('s04-ring-bouquet', 'Marquise Daisy Bouquet Ring', 'ring', SET,
           'Cluster: a marquise-petal daisy with a slim metal daisy and a leaf tucked at either side.')
def build_s04_ring_bouquet(size=6.0):
    def lay(L):
        daisy(L, 'M', 0, 0.6)
        daisy(L, 'S', -6.6, -2.2, 18); daisy(L, 'S', 6.6, -2.2, -14)
        blade(L, 6.0, 2.6, 30, 3.4); blade(L, -6.0, 2.6, 150, 3.4)
    return finish(ring('s04-ring-bouquet', lay, size, 'split', gap_top=4.0))


@set_piece('s04-ring-half-eternity', 'Daisy Chain Half Eternity', 'ring', SET,
           'Half band of seven slim metal daisies with yellow centres, petal tip to petal tip.')
def build_s04_ring_half_eternity(size=6.0):
    def lay(L):
        for i in range(7):
            daisy(L, 'S', (i - 3) * 5.0, 0, i * 17)
    return ring('s04-ring-half-eternity', lay, size, 'slim', w_top=2.2)


@set_piece('s04-ring-stacker', 'Marquise Daisy Stacker', 'ring', SET,
           'Dainty band: one slim metal daisy between two white 4x2 marquise petals.')
def build_s04_ring_stacker(size=6.0):
    def lay(L):
        daisy(L, 'S')
        petal_stone(L, 4.9, 0, 0); petal_stone(L, -4.9, 0, 0)
    return finish(ring('s04-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5))


@set_piece('s04-ring-bypass', 'Marquise Daisy Bypass Ring', 'ring', SET,
           'Open bypass ring: a marquise daisy on one end, a slim metal daisy and leaf on the other.')
def build_s04_ring_bypass(size=6.0):
    return finish(bypass('s04-ring-bypass', size, lambda: _sub(lambda L: daisy(L, 'M')),
                         lambda: _sub(lambda L: (daisy(L, 'S'), blade(L, -1.8, 1.2, 150, 3.4))), leaves=False,
                         color='white'))


@set_piece('s04-ring-toi-et-moi', 'Marquise Daisy Toi et Moi', 'ring', SET,
           'Two marquise daisies nestled on the diagonal, one yellow-hearted and one champagne-hearted, on a split shank.')
def build_s04_ring_toi_et_moi(size=6.0):
    def lay(L):
        daisy(L, 'M', -3.9, -3.0, 0)
        daisy(L, 'M', 3.9, 3.0, 30, centre='champagne')
    return finish(ring('s04-ring-toi-et-moi', lay, size, 'split', gap_top=3.6))


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s04-cuff-meadow', 'Marquise Daisy Meadow Cuff', 'bracelet', SET,
           'Cuff with a graduated daisy garland: a large marquise daisy, smaller ones either side, metal daisies outward.')
def build_s04_cuff_meadow(size=None):
    def lay(L):
        daisy(L, 'L', 0, 0)
        daisy(L, 'M', -14.0, 0.3, 20); daisy(L, 'M', 14.0, -0.3, -20)
        daisy(L, 'S', -22.6, 0, 9); daisy(L, 'S', 22.6, 0, -9)
        for x, sgn in ((-27.6, 1), (27.6, -1)):
            blade(L, x, 0, 180 if x < 0 else 0, 3.4)
    return finish(cuff('s04-cuff-meadow', lay, w=4.0, t=1.7))


@set_piece('s04-bangle', 'Daisy Chain Bangle', 'bracelet', SET,
           'Slim closed bangle: eight slim metal daisies spaced round it, a white marquise petal between each.')
def build_s04_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        n, C = 8, 2 * math.pi * R
        for i in range(n):
            daisy(L, 'S', (i * C / n + math.pi * R) % C - math.pi * R, 0, i * 23)
            petal_stone(L, ((i + 0.5) * C / n + math.pi * R) % C - math.pi * R, 0, 0)
    return finish(bangle('s04-bangle', lay, w=2.6, t=1.6))


@set_piece('s04-chain-bracelet', 'Marquise Daisy Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a single marquise-daisy station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s04_chain_bracelet(size=None):
    return finish(station('s04-chain-bracelet', 'bracelet', lambda L: daisy(L, 'M')))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s04-pendant', 'Marquise Daisy Pendant', 'necklace', SET,
           'Big marquise daisy with a slim leaf, on an 18 in chain.', bom=BOM['necklace18'])
def build_s04_pendant(size=None):
    return finish(pendant('s04-pendant', lambda L: (daisy(L, 'XL'), blade(L, 2.3, -5.5, -67.5, 5.2))))


@set_piece('s04-station-necklace', 'Marquise Daisy Station Necklace', 'necklace', SET,
           'Daisy bar: a marquise daisy between two slim metal daisies, on a 16 in chain.', bom=BOM['necklace16'])
def build_s04_station_necklace(size=None):
    return finish(station('s04-station-necklace', 'necklace',
                          lambda L: (daisy(L, 'S', -7.6, 0, 0), daisy(L, 'M'), daisy(L, 'S', 7.6, 0, 18))))


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s04-studs', 'Marquise Daisy Studs', 'earrings', SET,
           'Marquise daisy studs (pair): six white petals round a yellow centre.', bom=BOM['stud'], qty=2)
def build_s04_studs(size=None):
    return finish(earring('s04-studs', lambda L: daisy(L, 'M'), 'stud'))


@set_piece('s04-drops', 'Marquise Daisy Drops', 'earrings', SET,
           'Drops (pair) on ear wires: a slim metal daisy above a marquise daisy.', bom=BOM['drop'], qty=2)
def build_s04_drops(size=None):
    return finish(earring('s04-drops', lambda L: (daisy(L, 'S', 0, 0, 0), daisy(L, 'M', 0, -7.6, 0)), 'drop'))


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s04-anklet', 'Daisy Chain Anklet', 'anklet', SET,
           'Anklet station: two slim metal daisies with a white marquise petal between (9 in chain, 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s04_anklet(size=None):
    return finish(station('s04-anklet', 'anklet',
                          lambda L: (daisy(L, 'S', -5.0, 0, 0), petal_stone(L, 0, 0, 0), daisy(L, 'S', 5.0, 0, 18))))


@set_piece('s04-tiara', 'Marquise Daisy Tiara', 'tiara', SET,
           'Daisy meadow tiara rising to a big marquise daisy, slim metal daisies at the sides, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s04_tiara(size=None):
    def lay(L):
        spots = [(0, 'XL', 13.0), (17.5, 'L', 10.0), (31.5, 'M', 7.4), (41.5, 'S', 5.2), (49.0, 'S', 4.4), (56.5, 'S', 3.6)]
        for ax, s, h in spots:
            for x in ((ax,) if ax == 0 else (-ax, ax)):
                daisy(L, s, x, h, 0 if s != 'S' else x * 7)
                L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.0, h - 1.5), 0.5]], 0.55, 10))
        for x in (-9.0, 9.0, -24.5, 24.5):
            blade(L, x, 3.2, 90 + (12 if x < 0 else -12), 4.2)
    return finish(tiara('s04-tiara', lay))
