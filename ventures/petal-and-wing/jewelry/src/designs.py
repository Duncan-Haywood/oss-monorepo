"""The catalogue: ~70 girly floral / butterfly pieces built from jlib."""
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so
from jlib import *

# ------------------------------------------------------------------ presets
ROUND = dict(a=0.55, b=0.3)
HEART = dict(a=0.55, b=0.3, notch=0.85)
POINT = dict(a=0.6, b=0.9)
RUFFLE = dict(a=0.55, b=0.3, ruffle=0.11, ruffle_n=5)
TULIP = dict(a=0.85, b=0.45)
DAISY = dict(a=0.45, b=0.3)
LILY = dict(a=0.7, b=1.1)
FRILL = dict(a=0.55, b=0.3, ruffle=0.07, ruffle_n=9)

REG = []


def design(slug, title, kind='ring', blurb=''):
    def deco(fn):
        REG.append(dict(slug=slug, title=title, kind=kind, fn=fn, blurb=blurb))
        return fn
    return deco


# ------------------------------------------------------------------ shanks

def make_shank(kind, Ri, **kw):
    if kind == 'taper':
        d = dict(w_bot=2.0, w_top=3.0, t_bot=1.5, t_top=1.8); d.update(kw)
        return shank_tapered(Ri, **d), Ri + d['t_top']
    if kind == 'slim':
        d = dict(w_bot=1.7, w_top=2.2, t_bot=1.4, t_top=1.6); d.update(kw)
        return shank_tapered(Ri, **d), Ri + d['t_top']
    if kind == 'split':
        d = dict(w=1.4, t=1.5, gap_top=4.2, t_top=1.7); d.update(kw)
        return shank_split(Ri, **d), Ri + d['t_top']
    if kind == 'rope':
        d = dict(wire_r=0.55, n_wires=2, twists=11, helix_r=0.5); d.update(kw)
        return shank_wires(Ri, **d), Ri + 2 * (d['helix_r'] + d['wire_r']) - 0.2
    if kind == 'vine':
        d = dict(wire_r=0.6, amp=0.9, waves=7); d.update(kw)
        return shank_vine(Ri, **d), Ri + 2 * d['wire_r'] + 0.1
    if kind == 'beaded':
        d = dict(w=2.2, t=1.5); d.update(kw)
        return shank_beaded(Ri, **d), Ri + d['t']
    if kind == 'scallop':
        d = dict(w=2.8, t=1.6); d.update(kw)
        return shank_scalloped(Ri, **d), Ri + d['t']
    if kind == 'ribbon':
        d = dict(w=2.4, t=1.4, twist_turns=1.0); d.update(kw)
        return shank_ribbon(Ri, **d), Ri + 1.4
    raise ValueError(kind)


def new_ring(name, size, shank='taper', **sk):
    Ri = us_size_to_inner_d(size) / 2
    p = Piece(name, 'ring', size)
    s, Rtop = make_shank(shank, Ri, **sk)
    p.add(s)
    p.finger_cut = finger_cylinder(Ri)
    p.Ri, p.Rtop = Ri, Rtop
    return p


class Layout:
    """collect items in the ornament's flat local frame, then wrap them on as one piece."""

    def __init__(self):
        self.parts, self.seats = [], []

    def put(self, metal, seats=(), x=0.0, y=0.0, z=0.0, rot=0.0, scale=1.0):
        m = metal
        if scale != 1.0:
            m = m.scale([scale, scale, scale])
        m = m.rotate([0, 0, rot]).translate([x, y, z])
        self.parts.append(m)
        c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        for st in seats:
            px, py, pz = st['pos']
            px, py, pz = px * scale, py * scale, pz * scale
            q = dict(st)
            q['pos'] = (x + c * px - s * py, y + s * px + c * py, z + pz)
            q['d'] = st['d']
            q['rot'] = st.get('rot', 0.0) + rot
            self.seats.append(q)
        return self

    def seat(self, kind, d, x, y, z, color='white', bead=None):
        self.seats.append(dict(kind=kind, d=d, pos=(x, y, z), color=color, bead=bead))
        return self

    def apply(self, piece, f, refine=0.5):
        piece.add_ornament(union(self.parts), self.seats, f, refine)


def lift(dihedral=0.0, y_tilt=0.0, x_lift=0.0):
    td = math.tan(math.radians(dihedral))
    def f(P):
        P = P.copy()
        P[:, 2] += td * np.abs(P[:, 0]) + y_tilt * P[:, 1] + x_lift
        return P
    return f


# ------------------------------------------------------------------ motif helpers

def blossom(d_center=None, kind='cup', color='pink', petals=5, L=3.0, W=2.6, shape=ROUND, tilt=14, t=0.95,
            stam=False, bead=None, layers2=False):
    layers = [dict(n=petals, L=L, W=W, t=t, tilt=tilt, cup=0.18, cross=0.25, shape=shape, groove=W > 2.4)]
    if layers2:
        layers.append(dict(n=petals, L=L * 0.7, W=W * 0.75, t=t, tilt=tilt + 22, rot=180 / petals, z=0.55, shape=shape,
                           cup=0.2, cross=0.3, groove=False))
    center = None
    if d_center:
        center = dict(d=d_center, kind=kind, color=color, bead=bead,
                      z=(0.55 if layers2 else 0) + 0.45 + 0.43 * d_center + (0.0 if kind == 'cup' else 0.3))
    m, seats = flower3d(layers, center)
    if stam and not d_center:
        m = union([m, stamens(7, L * 0.42, 1.2, 0.4)])
    elif not d_center:
        m = union([m, M.sphere(0.95, 18).scale([1, 1, 0.7]).translate([0, 0, 0.9])])
    return m, seats


def leaf(L=4.5, W=2.4, serrate=0.0, tilt=6):
    return leaf3d(L, W, 0.95, serrate, tilt)


# ================================================================== FLOWER SOLITAIRES

def flower_solitaire(name, size, shank, sk, layers, d, kind, color, side=None, bead=None, center_z_extra=0.0,
                     stam=False):
    p = new_ring(name, size, shank, **sk)
    zc = max(l.get('z', 0) for l in layers) + 0.43 * d - 0.2 + center_z_extra
    m, seats = flower3d(layers, dict(d=d, kind=kind, color=color, bead=bead, z=zc))
    if stam:
        m = union([m, stamens(8, d * 0.5 + 0.9, zc - 0.43 * d - 0.2, 0.38)])
    L = Layout().put(m, seats)
    if side == 'leaves':
        for sgn in (-1, 1):
            L.put(leaf(4.2, 2.2), x=sgn * 4.6, y=0.3 * sgn, rot=0 if sgn > 0 else 180)
            L.put(leaf(3.4, 1.9), x=sgn * 4.4, y=-0.4 * sgn, rot=(-25 if sgn > 0 else 155))
    elif side == 'stones':
        for sgn in (-1, 1):
            for i, dd in enumerate([1.8, 1.6, 1.5]):
                x = sgn * (d / 2 + 3.2 + i * 2.05)
                L.put(M.cylinder(0.9, 1.15, 1.0, 24), x=x)
                L.seat('cup', dd, x, 0, 0.9 + 0.1, color)
    elif side == 'buds':
        for sgn in (-1, 1):
            b, bs = blossom(1.6, 'cup', 'pink', 5, 2.2, 2.0, ROUND, 10)
            L.put(b, bs, x=sgn * (d / 2 + 4.6), rot=18)
            L.put(leaf(3.2, 1.7), x=sgn * (d / 2 + 6.4), y=0.4, rot=0 if sgn > 0 else 180)
    elif side == 'beads':
        for sgn in (-1, 1):
            for i in range(4):
                L.put(M.sphere(0.6 - i * 0.05, 14), x=sgn * (d / 2 + 3.0 + i * 1.25), z=0.2)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p


def mk_flower(slug, title, shank, sk, layers, d, kind='prong6', color='white', side=None, blurb='', **kw):
    @design(slug, title, 'ring', blurb)
    def _f(size=6.0):
        return flower_solitaire(slug, size, shank, sk, layers, d, kind, color, side, **kw)


mk_flower('blossom-solitaire', 'Blossom Solitaire', 'taper', {},
          [dict(n=5, L=4.8, W=4.0, tilt=12, cup=0.22, cross=0.3, shape=ROUND)], 5.0, 'prong6', 'white',
          blurb='Five round petals cupping a 5 mm round in a six-prong head.')
mk_flower('heart-petal-clover', 'Heart Petal Clover', 'taper', {},
          [dict(n=4, L=5.0, W=4.6, tilt=10, cup=0.15, cross=0.25, shape=HEART)], 4.0, 'prong4', 'pink',
          blurb='Four heart-shaped petals (a lucky clover) around a 4 mm pink stone.')
mk_flower('double-rose', 'Double Rose', 'taper', dict(w_top=3.4),
          [dict(n=5, L=5.0, W=4.4, tilt=8, cup=0.25, cross=0.45, shape=ROUND),
           dict(n=5, L=3.8, W=3.6, tilt=38, rot=36, z=0.7, cup=0.3, cross=0.6, shape=ROUND)], 4.0, 'bezel', 'pink',
          blurb='Two layers of deeply cupped petals, bezel-set centre.')
mk_flower('ruffled-peony', 'Ruffled Peony', 'split', {},
          [dict(n=6, L=5.4, W=4.4, tilt=8, cup=0.2, cross=0.35, shape=RUFFLE),
           dict(n=6, L=4.2, W=3.6, tilt=30, rot=30, z=0.7, cup=0.25, cross=0.5, shape=RUFFLE),
           dict(n=5, L=2.8, W=2.8, tilt=55, rot=10, z=1.4, cup=0.3, cross=0.6, shape=RUFFLE, groove=False)],
          4.0, 'prong4', 'blush', blurb='Three tiers of ruffled petals on a split shank.')
mk_flower('daisy-solitaire', 'Daisy Solitaire', 'slim', {},
          [dict(n=12, L=5.2, W=1.7, tilt=6, cup=0.12, cross=0.15, shape=DAISY, groove=False)], 3.5, 'bezel', 'yellow',
          blurb='Twelve slim daisy petals, a sunny bezel-set centre.')
mk_flower('lily-star', 'Lily Star', 'taper', {},
          [dict(n=6, L=6.0, W=2.8, tilt=18, cup=0.3, cross=0.4, shape=LILY, twist=0.25)], 4.5, 'prong6', 'white',
          side='beads', blurb='Six pointed lily petals with a gentle twist; granulation on the shoulders.')
mk_flower('tulip-cup', 'Tulip Cup', 'slim', {},
          [dict(n=3, L=4.6, W=4.4, tilt=48, cup=0.15, cross=0.5, shape=TULIP),
           dict(n=3, L=4.2, W=4.0, tilt=58, rot=60, z=0.3, cup=0.15, cross=0.5, shape=TULIP)], 3.5, 'prong4', 'pink',
          blurb='Upright tulip of six petals holding a stone like a dew drop.')
mk_flower('cherry-blossom-leaves', 'Cherry Blossom & Leaves', 'taper', {},
          [dict(n=5, L=4.6, W=4.0, tilt=10, cup=0.2, cross=0.3, shape=HEART)], 3.5, 'prong6', 'blush', side='leaves',
          stam=True, blurb='Notched sakura petals with stamens and leaves on both shoulders.')
mk_flower('frilled-camellia', 'Frilled Camellia', 'beaded', {},
          [dict(n=8, L=5.0, W=3.4, tilt=8, cup=0.2, cross=0.3, shape=FRILL),
           dict(n=8, L=3.6, W=2.8, tilt=32, rot=22.5, z=0.65, cup=0.25, cross=0.4, shape=FRILL, groove=False)],
          4.0, 'bezel', 'white', blurb='Frilled double camellia on a beaded band.')
mk_flower('starflower-pave-shoulders', 'Starflower with Stone Shoulders', 'taper', dict(w_top=3.2),
          [dict(n=6, L=4.6, W=3.0, tilt=14, cup=0.2, cross=0.3, shape=POINT)], 5.0, 'prong4', 'white', side='stones',
          blurb='Pointed star petals; three graduated stones climb each shoulder.')
mk_flower('forget-me-not-buds', 'Forget-me-not with Buds', 'vine', {},
          [dict(n=5, L=4.4, W=4.2, tilt=12, cup=0.18, cross=0.3, shape=ROUND)], 3.5, 'bezel', 'aqua', side='buds',
          blurb='Round five-petal forget-me-not, little buds and leaves on a vine shank.')
mk_flower('lotus-rope', 'Lotus on Rope', 'rope', {},
          [dict(n=8, L=4.8, W=2.6, tilt=24, cup=0.35, cross=0.5, shape=LILY),
           dict(n=8, L=4.0, W=2.4, tilt=48, rot=22.5, z=0.6, cup=0.35, cross=0.5, shape=LILY, groove=False)],
          4.5, 'prong6', 'lavender', blurb='Pointed lotus in two tiers on a twisted rope shank.')
mk_flower('sweetheart-bloom', 'Sweetheart Bloom', 'ribbon', dict(twist_turns=1.0),
          [dict(n=6, L=4.6, W=4.2, tilt=12, cup=0.18, cross=0.3, shape=HEART)], 4.0, 'bezel', 'ruby',
          blurb='Six heart petals on a softly twisting ribbon band.')
mk_flower('wild-rose-scallop', 'Wild Rose on Scallops', 'scallop', {},
          [dict(n=5, L=4.8, W=4.4, tilt=8, cup=0.25, cross=0.4, shape=HEART)], 3.0, 'prong6', 'pink', stam=True,
          blurb='Wild rose with a ring of stamens on a scalloped band.')
mk_flower('dahlia', 'Dahlia', 'split', dict(gap_top=5.0),
          [dict(n=12, L=5.4, W=2.0, tilt=6, cup=0.3, cross=0.5, shape=POINT, groove=False),
           dict(n=12, L=4.2, W=1.9, tilt=28, rot=15, z=0.6, cup=0.3, cross=0.5, shape=POINT, groove=False),
           dict(n=8, L=2.8, W=1.8, tilt=55, rot=7, z=1.2, cup=0.3, cross=0.5, shape=POINT, groove=False)],
          3.0, 'bezel', 'peach', blurb='Many-petalled pom dahlia, three tiers, split shank.')
mk_flower('princess-peony-halo', 'Princess Peony Halo', 'taper', dict(w_top=3.4, t_top=2.0),
          [dict(n=6, L=5.6, W=4.6, tilt=6, cup=0.22, cross=0.35, shape=RUFFLE),
           dict(n=6, L=4.4, W=3.8, tilt=26, rot=30, z=0.7, cup=0.25, cross=0.45, shape=RUFFLE)],
          6.0, 'prong6', 'blush', side='leaves',
          blurb='Statement piece: big 6 mm stone in ruffled double peony with leaves.')


# ================================================================== BUTTERFLY RINGS

def butterfly_ring(name, size, shank, sk, style, pattern, span=15.0, body_stones=0, dihedral=8, extras=None,
                   spot_d=1.8, color='pink', rot=0.0):
    p = new_ring(name, size, shank, **sk)
    b, bs, info = butterfly3d(span, style, pattern, 1.0, body_stones, 1.8, spot_d)
    for s in bs:
        s['color'] = color
    L = Layout()
    if extras == 'flowers':
        for sgn in (-1, 1):
            f, fs = blossom(1.5, 'cup', color, 5, 2.2, 2.0, ROUND, 10)
            L.put(f, fs, x=sgn * (span / 2 + 1.6), y=-1.5)
            L.put(leaf(3.0, 1.6), x=sgn * (span / 2 + 2.6), y=-3.0, rot=-60 if sgn > 0 else -120)
    L.put(b, bs, rot=rot)
    L.apply(p, chain(lift(dihedral), Wrap(p.Rtop - 0.35)))
    return p


def mk_bfly(slug, title, shank, sk, style, pattern, blurb='', **kw):
    @design(slug, title, 'ring', blurb)
    def _f(size=6.0):
        return butterfly_ring(slug, size, shank, sk, style, pattern, **kw)


mk_bfly('filigree-butterfly', 'Filigree Butterfly', 'slim', {}, 'classic', 'filigree', body_stones=1,
        blurb='Openwork wings with a double rim and veins; one stone on the body.')
mk_bfly('lace-butterfly', 'Lace Butterfly', 'taper', {}, 'classic', 'lace', body_stones=3,
        blurb='Pierced honeycomb lace wings, three stones down the body.')
mk_bfly('swallowtail-veins', 'Swallowtail', 'slim', {}, 'swallowtail', 'veins', span=16, body_stones=2,
        blurb='Swallowtail silhouette with open veined wings.')
mk_bfly('scalloped-butterfly', 'Scalloped Butterfly', 'beaded', {}, 'scalloped', 'filigree', body_stones=1,
        color='lavender', blurb='Scalloped wing edges, filigree, beaded band.')
mk_bfly('round-wing-engraved', 'Round-wing Engraved Butterfly', 'taper', {}, 'round', 'engraved', body_stones=3,
        color='blush', blurb='Solid rounded wings with engraved veins; stones on the body.')
mk_bfly('spotted-butterfly', 'Jewelled Spot Butterfly', 'taper', {}, 'classic', 'spots', body_stones=0,
        spot_d=2.0, color='pink', blurb='Four wing "eye spots" set with stones.')
mk_bfly('stained-glass-butterfly', 'Stained Glass Butterfly', 'split', dict(gap_top=3.0), 'classic', 'stained',
        body_stones=1, spot_d=2.2, color='aqua', blurb='Open cells like leaded glass, a stone in each upper wing.')
mk_bfly('heart-wing-butterfly', 'Heart-wing Butterfly', 'slim', {}, 'heart', 'filigree', body_stones=1, span=15,
        color='ruby', blurb='Wings made of hearts, filigree rim.')
mk_bfly('butterfly-garden', 'Butterfly Garden', 'vine', {}, 'classic', 'veins', span=13, body_stones=1,
        extras='flowers', blurb='Small veined butterfly flanked by blossoms and leaves on a vine.')
mk_bfly('fluttering-lace', 'Fluttering Lace', 'rope', {}, 'scalloped', 'lace', span=15, dihedral=16, body_stones=1,
        color='mint', blurb='Lace wings lifted mid-flutter on a rope shank.')
mk_bfly('swallowtail-jewels', 'Jewelled Swallowtail', 'taper', dict(w_top=3.2), 'swallowtail', 'spots', span=16,
        spot_d=1.8, body_stones=1, color='sapphire', blurb='Swallowtail with stone-set eye spots.')
mk_bfly('round-lace-butterfly', 'Petite Round Lace Butterfly', 'slim', {}, 'round', 'lace', span=13, body_stones=1,
        blurb='Smaller, rounder lace butterfly for everyday wear.')
mk_bfly('diagonal-filigree', 'Diagonal Filigree Butterfly', 'ribbon', dict(twist_turns=1.0), 'classic', 'filigree',
        span=15, rot=-30, body_stones=1, color='pink', blurb='Butterfly perched on the diagonal, twisting band.')
mk_bfly('veined-scallop-garden', 'Scalloped Garden Butterfly', 'beaded', {}, 'scalloped', 'veins', span=13,
        extras='flowers', body_stones=1, color='lavender', blurb='Scalloped veined wings between two blossoms.')


def double_butterfly(name, size, style1, pat1, style2, pat2, shank='split', sk=None, color='pink'):
    p = new_ring(name, size, shank, **(sk or {}))
    L = Layout()
    b1, s1, _ = butterfly3d(11.5, style1, pat1, 1.0, 1, 1.6, 1.6)
    b2, s2, _ = butterfly3d(9.5, style2, pat2, 1.0, 1, 1.5, 1.5)
    for s in s1 + s2:
        s['color'] = color
    L.put(b1, s1, x=-3.2, y=1.6, rot=25)
    L.put(b2, s2, x=4.4, y=-2.2, rot=-20)
    L.apply(p, chain(lift(10), Wrap(p.Rtop - 0.35)))
    return p


@design('toi-et-moi-butterflies', 'Toi et Moi Butterflies', blurb='Two butterflies, a big and a little, side by side.')
def build_toi_et_moi_butterflies(size=6.0):
    return double_butterfly('toi-et-moi-butterflies', size, 'classic', 'filigree', 'round', 'lace')


@design('twin-swallowtails', 'Twin Swallowtails', blurb='A pair of swallowtails crossing on a split shank.')
def build_twin_swallowtails(size=6.0):
    return double_butterfly('twin-swallowtails', size, 'swallowtail', 'veins', 'swallowtail', 'veins', color='aqua')


def butterfly_on_flower(name, size, shank, petal_shape, bstyle, bpat, color):
    p = new_ring(name, size, shank)
    L = Layout()
    f, fs = flower3d([dict(n=5, L=4.0, W=3.6, tilt=10, cup=0.2, cross=0.3, shape=petal_shape)],
                     dict(d=3.5, kind='prong4', color=color, z=0.5 + 0.43 * 3.5))
    L.put(f, fs, x=-2.8, y=-1.2)
    b, bs, _ = butterfly3d(10.5, bstyle, bpat, 1.0, 1, 1.5, 1.5)
    for s in bs:
        s['color'] = color
    L.put(b, bs, x=4.4, y=2.6, rot=-35)
    L.put(leaf(3.6, 1.9), x=-6.4, y=-2.6, rot=200)
    L.apply(p, chain(lift(6), Wrap(p.Rtop - 0.35)))
    return p


@design('butterfly-kisses-rose', 'Butterfly Kisses the Rose', blurb='A little butterfly landing beside a blossom.')
def build_butterfly_kisses_rose(size=6.0):
    return butterfly_on_flower('butterfly-kisses-rose', size, 'taper', ROUND, 'classic', 'filigree', 'pink')


@design('heart-bloom-butterfly', 'Heart Bloom & Butterfly', blurb='Heart-petal flower and a heart-wing butterfly.')
def build_heart_bloom_butterfly(size=6.0):
    return butterfly_on_flower('heart-bloom-butterfly', size, 'slim', HEART, 'heart', 'veins', 'ruby')


@design('lace-wing-and-daisy', 'Lace Wing & Daisy', blurb='Lace butterfly visiting a rounded daisy on a vine.')
def build_lace_wing_and_daisy(size=6.0):
    return butterfly_on_flower('lace-wing-and-daisy', size, 'vine', ROUND, 'round', 'lace', 'yellow')


# ================================================================== ETERNITY / BAND RINGS

def flower_band(name, size, n, motif_fn, base='slim', sk=None, alt_fn=None, full=True, arc_deg=360):
    p = new_ring(name, size, base, **(sk or {}))
    R = p.Rtop - 0.35
    circ = 2 * math.pi * R
    L = Layout()
    count = n
    span = circ * arc_deg / 360
    for i in range(count):
        x = (i / count - 0.5) * span + (span / count / 2 if arc_deg < 360 else 0) if arc_deg < 360 else i * circ / count
        if x > circ / 2:
            x -= circ
        fn = alt_fn if (alt_fn and i % 2) else motif_fn
        m, s = fn(i)
        L.put(m, s, x=x)
    L.apply(p, Wrap(R), refine=0.5)
    return p


@design('daisy-chain-eternity', 'Daisy Chain Eternity', blurb='Daisies all the way round, each with a tiny stone.')
def build_daisy_chain_eternity(size=6.0):
    return flower_band('daisy-chain-eternity', size, 11,
                       lambda i: blossom(1.5, 'cup', 'yellow', 9, 2.9, 1.15, DAISY, 6), sk=dict(w_bot=2.0, w_top=2.0))


@design('forget-me-not-eternity', 'Forget-me-not Eternity', blurb='Five-petal blooms alternating with leaves.')
def build_forget_me_not_eternity(size=6.0):
    return flower_band('forget-me-not-eternity', size, 16,
                       lambda i: blossom(1.5, 'cup', 'aqua', 5, 2.6, 2.4, ROUND, 8),
                       alt_fn=lambda i: (leaf(3.2, 1.7).rotate([0, 0, 90 if i % 4 == 1 else -90]).translate([0, 0, 0.1]), []))


@design('heart-blossom-half-eternity', 'Heart Blossom Half Eternity', blurb='Seven heart-petal blossoms across the top half.')
def build_heart_blossom_half_eternity(size=6.0):
    return flower_band('heart-blossom-half-eternity', size, 7,
                       lambda i: blossom(1.8 if i == 3 else 1.5, 'cup', 'pink', 5, 3.0 if i == 3 else 2.6,
                                         2.7 if i == 3 else 2.3, HEART, 10),
                       sk=dict(w_bot=1.8, w_top=2.4), arc_deg=150)


@design('butterfly-eternity', 'Butterfly Eternity', blurb='Little butterflies fluttering all around the band.')
def build_butterfly_eternity(size=6.0):
    def bf(i):
        b, s, _ = butterfly3d(7.2, 'classic', 'veins' if i % 2 else 'solid', 0.95, 1, 1.3, 1.3, antennae=False)
        for q in s:
            q['color'] = 'pink'
        return b.rotate([0, 0, 90]), [dict(q, pos=(-q['pos'][1], q['pos'][0], q['pos'][2])) for q in s]
    return flower_band('butterfly-eternity', size, 7, bf, sk=dict(w_bot=1.8, w_top=1.8))


@design('rosebud-eternity', 'Rosebud Eternity', blurb='Tight rosebuds (no stones needed) alternating with leaves.')
def build_rosebud_eternity(size=6.0):
    def bud(i):
        m, _ = flower3d([dict(n=5, L=2.4, W=2.4, tilt=25, cup=0.3, cross=0.6, shape=ROUND, groove=False),
                         dict(n=4, L=1.8, W=2.0, tilt=58, rot=36, z=0.5, cup=0.3, cross=0.7, shape=ROUND, groove=False)])
        return union([m, M.sphere(0.9, 16).scale([1, 1, 1.2]).translate([0, 0, 1.4])]), []
    return flower_band('rosebud-eternity', size, 18, bud,
                       alt_fn=lambda i: (leaf(2.8, 1.6, tilt=4).rotate([0, 0, 90]).translate([0, -1.3, 0]), []))


@design('sakura-half-band', 'Sakura Half Band', blurb='Cherry blossoms with stamens across the top, no stones.')
def build_sakura_half_band(size=6.0):
    def sak(i):
        m, s = blossom(None, petals=5, L=2.9 if i % 2 else 2.5, W=2.6 if i % 2 else 2.2, shape=HEART, stam=True)
        return m.rotate([0, 0, i * 17]), s
    return flower_band('sakura-half-band', size, 6, sak, arc_deg=140, sk=dict(w_bot=1.8, w_top=2.4))


# ================================================================== VINES / BYPASS

def vine_ring(name, size, blossoms, leaf_every=1, shank_kw=None, top_stone=None, color='pink', serrate=0.0):
    p = new_ring(name, size, 'vine', **(shank_kw or dict(wire_r=0.6, amp=0.9, waves=7)))
    R = p.Rtop - 0.5
    circ = 2 * math.pi * R
    L = Layout()
    waves = (shank_kw or {}).get('waves', 7)
    amp = (shank_kw or {}).get('amp', 0.9)
    n_leaves = waves * 2
    for i in range(n_leaves):
        if i % leaf_every:
            continue
        th = np.pi / 2 + (i + 0.25) * 2 * np.pi / n_leaves
        x = (np.pi / 2 - th) * R
        x = (x + circ / 2) % circ - circ / 2
        if abs(x) < 6.5:
            continue  # leave the top for blossoms
        y = amp * np.sin(waves * th)
        ang = 70 if (i % 2) else -70
        L.put(leaf(3.4, 1.9, serrate, 4), x=x, y=y, rot=ang + (180 if x < 0 else 0), z=-0.2)
    for (x, y, sz, stone) in blossoms:
        if stone:
            b, bs = blossom(stone, 'cup' if stone < 2.6 else 'prong4', color, 5, sz, sz * 0.88, ROUND, 12)
        else:
            b, bs = blossom(None, petals=5, L=sz, W=sz * 0.88, shape=HEART, stam=True)
        L.put(b, bs, x=x, y=y, rot=x * 13)
    L.apply(p, Wrap(R))
    return p


@design('ivy-vine-trio', 'Ivy Vine Trio', blurb='Woven vine with leaves all around and three blossoms on top.')
def build_ivy_vine_trio(size=6.0):
    return vine_ring('ivy-vine-trio', size, [(-3.6, 0.8, 2.6, 1.5), (0, -0.4, 3.2, 2.0), (3.6, 0.8, 2.6, 1.5)])


@design('wildflower-vine', 'Wildflower Vine', blurb='Serrated leaves and two stamen flowers, no stones.')
def build_wildflower_vine(size=6.0):
    return vine_ring('wildflower-vine', size, [(-2.4, 0.6, 3.0, None), (2.6, -0.6, 2.6, None)], serrate=0.25)


@design('single-bloom-vine', 'Single Bloom Vine', blurb='Vine of leaves leading to one bigger flower.')
def build_single_bloom_vine(size=6.0):
    return vine_ring('single-bloom-vine', size, [(0, 0, 4.2, 3.0)], color='lavender')


def bypass(name, size, end_a, end_b, wire_r=0.85, overlap_deg=40, y_sep=2.8, color='pink', leaves=True):
    Ri = us_size_to_inner_d(size) / 2
    p = Piece(name, 'ring', size)
    p.Ri = Ri
    rc = Ri + wire_r
    th0, th1 = np.pi / 2 - math.radians(overlap_deg) - 2 * np.pi, np.pi / 2 + math.radians(overlap_deg)
    # open sweep along a slight spiral: y goes from -y_sep/2 to +y_sep/2 near the ends
    n = 400
    ths = np.linspace(th0, th1, n)
    V = []
    for t in ths:
        u = (t - th0) / (th1 - th0)
        y = y_sep * (u - 0.5) * (0.35 + 0.65 * (abs(u - 0.5) * 2) ** 2)
        prof = superellipse(rc, y, wire_r, wire_r * 1.15, 2.2, 20)
        V.append(np.stack([prof[:, 0] * np.cos(t), prof[:, 1], prof[:, 0] * np.sin(t)], 1))
    K = 20
    Vv = np.concatenate(V)
    F = tri_grid(n, K, closed_n=False)
    c0 = len(Vv); c1 = c0 + 1
    Vv = np.concatenate([Vv, V[0].mean(0, keepdims=True), V[-1].mean(0, keepdims=True)])
    caps = []
    for k in range(K):
        k2 = (k + 1) % K
        caps.append([c0, k2, k])
        caps.append([c1, (n - 1) * K + k, (n - 1) * K + k2])
    p.add(mesh_to_manifold(Vv, np.concatenate([F, np.array(caps)])))
    p.finger_cut = finger_cylinder(Ri)
    R = rc + wire_r - 0.4
    # ends at angle th1 (x<0 side) and th0+2pi (x>0 side)
    L = Layout()
    ends = [(-(math.radians(overlap_deg)) * R, y_sep / 2, end_a), ((math.radians(overlap_deg)) * R, -y_sep / 2, end_b)]
    for x, y, (fn) in ends:
        m, s = fn()
        L.put(m, s, x=x * 0.92, y=y)
    if leaves:
        for x, y, r in [(-1.2, -1.8, -150), (1.6, 2.0, 30)]:
            L.put(leaf(3.6, 2.0, 0.0, 6), x=x, y=y, rot=r)
    L.apply(p, Wrap(R))
    for s in p.seats:
        s.color = color if s.color == 'white' else s.color
    return p


@design('bypass-two-blossoms', 'Bypass Two Blossoms', blurb='Open bypass wire ending in two flowers that almost touch.')
def build_bypass_two_blossoms(size=6.0):
    return bypass('bypass-two-blossoms', size, lambda: blossom(3.0, 'prong4', 'pink', 5, 3.6, 3.2, ROUND, 12),
                  lambda: blossom(2.5, 'cup', 'blush', 5, 3.2, 2.9, HEART, 12))


@design('bypass-butterfly-bloom', 'Bypass Butterfly & Bloom', blurb='One end a flower, the other a butterfly.')
def build_bypass_butterfly_bloom(size=6.0):
    def bf():
        b, s, _ = butterfly3d(10.0, 'classic', 'filigree', 1.0, 1, 1.5, 1.5)
        return b.rotate([0, 0, -20]).translate([1.5, 1.2, 0.4]), [dict(q, pos=q['pos']) for q in s]
    def bf2():
        b, s, _ = butterfly3d(10.0, 'classic', 'filigree', 1.0, 1, 1.5, 1.5)
        b = b.rotate([0, 0, -20]).translate([1.5, 1.2, 0.4])
        c, s_ = math.cos(math.radians(-20)), math.sin(math.radians(-20))
        return b, [dict(q, pos=(c * q['pos'][0] - s_ * q['pos'][1] + 1.5, s_ * q['pos'][0] + c * q['pos'][1] + 1.2,
                               q['pos'][2] + 0.4), color='pink') for q in s]
    return bypass('bypass-butterfly-bloom', size, lambda: blossom(3.0, 'bezel', 'pink', 6, 3.4, 3.0, RUFFLE, 12),
                  bf2, y_sep=3.6, leaves=False)


@design('bypass-rosebuds', 'Bypass Rosebuds', blurb='Two closed rosebuds on a bypass, no stones.')
def build_bypass_rosebuds(size=6.0):
    def bud():
        m, _ = flower3d([dict(n=5, L=3.0, W=3.0, tilt=28, cup=0.3, cross=0.6, shape=ROUND, groove=False),
                         dict(n=4, L=2.4, W=2.6, tilt=60, rot=36, z=0.6, cup=0.3, cross=0.7, shape=ROUND, groove=False)])
        return union([m, M.sphere(1.15, 18).scale([1, 1, 1.25]).translate([0, 0, 1.7])]), []
    return bypass('bypass-rosebuds', size, bud, bud)


# ================================================================== TIARAS

def tiara_ring(name, size, n_peaks=5, style='hearts', stones=True, color='white', height=6.0, width=15.0):
    p = new_ring(name, size, 'slim', w_top=2.4)
    # outline: base strip along x, peaks toward +y
    xs = np.linspace(-width / 2, width / 2, 400)
    peaks = np.zeros_like(xs)
    for i in range(n_peaks):
        c = (i - (n_peaks - 1) / 2) * width / n_peaks
        hgt = height * (1.0 - 0.38 * abs(i - (n_peaks - 1) / 2) / ((n_peaks - 1) / 2 + 1e-9))
        peaks = np.maximum(peaks, hgt * np.clip(1 - np.abs(xs - c) / (width / n_peaks * 0.62), 0, 1) ** 1.25)
    top = 1.6 + peaks
    outline = sg.Polygon(list(zip(xs, top)) + [(width / 2, 0), (-width / 2, 0)]).buffer(0.4).buffer(-0.4)
    outline = outline.intersection(sg.box(-width / 2 - 1, -0.2, width / 2 + 1, height + 3))
    holes = []
    seats = []
    for i in range(n_peaks):
        c = (i - (n_peaks - 1) / 2) * width / n_peaks
        hgt = height * (1.0 - 0.38 * abs(i - (n_peaks - 1) / 2) / ((n_peaks - 1) / 2 + 1e-9))
        if style == 'hearts':
            h = sa.rotate(heart(min(2.3, hgt * 0.42)), 180, origin=(0, 0))
            holes.append(sa.translate(h, c, 1.6 + hgt * 0.34))
        elif style == 'arches':
            holes.append(sg.Point(c, 1.6 + hgt * 0.32).buffer(min(1.05, hgt * 0.2), 24))
            holes.append(sg.Point(c + width / n_peaks / 2, 1.5).buffer(0.55, 16))
        elif style == 'fleur':
            for sgn in (-1, 1):
                holes.append(sa.rotate(petal_outline(hgt * 0.42, 1.2, **LILY), 90 + sgn * 28, origin=(0, 0)).buffer(0)
                             .intersection(sg.box(-9, 0.2, 9, 9)).buffer(0) if False else
                             sa.translate(sa.rotate(petal_outline(hgt * 0.34, 1.15, a=0.6, b=0.9, base=0), 90 + sgn * 30, origin=(0, 0)),
                                          c, 1.4))
        tip = (c, 1.6 + hgt - 1.0)
        seats.append(dict(kind='cup', d=1.8 if i == n_peaks // 2 else 1.5, pos=(tip[0], tip[1], 1.0), color=color))
    plate2d = outline.difference(so.unary_union(holes)).buffer(0.05).buffer(-0.05) if holes else outline
    # base rail of beads under the tiara
    m = plate(plate2d, 1.0, refine=None)
    beads = [M.sphere(0.5, 12).translate([x, 0.55, 1.0]) for x in np.arange(-width / 2 + 0.6, width / 2 - 0.3, 1.15)]
    m = union([m] + beads)
    L = Layout().put(m.translate([0, -1.4, 0]), [dict(s, pos=(s['pos'][0], s['pos'][1] - 1.4, s['pos'][2])) for s in seats])
    L.apply(p, chain(lift(y_tilt=0.28), Wrap(p.Rtop - 0.3)))
    return p


@design('heart-tiara', 'Heart Tiara', blurb='Five-point princess tiara with pierced hearts and stones on every point.')
def build_heart_tiara(size=6.0):
    return tiara_ring('heart-tiara', size, 5, 'hearts', color='pink')


@design('arch-tiara', 'Arched Tiara', blurb='Seven-point tiara with round piercings, white stones.')
def build_arch_tiara(size=6.0):
    return tiara_ring('arch-tiara', size, 7, 'arches', height=5.0, width=16)


@design('fleur-tiara', 'Fleur Tiara', blurb='Petal-pierced crown points, lavender stones.')
def build_fleur_tiara(size=6.0):
    return tiara_ring('fleur-tiara', size, 5, 'fleur', color='lavender', height=6.4)


def flower_crown(name, size, n=5, color='pink'):
    p = new_ring(name, size, 'slim')
    L = Layout()
    for i in range(n):
        x = (i - (n - 1) / 2) * 3.6
        big = i == n // 2
        b, bs = blossom(2.0 if big else 1.5, 'cup', color, 5, 3.0 if big else 2.4, 2.7 if big else 2.1, HEART, 14)
        L.put(b, bs, x=x, y=1.2 - 0.25 * abs(i - n // 2) ** 2, rot=i * 23)
        if i < n - 1:
            L.put(leaf(2.8, 1.5), x=x + 1.8, y=-1.4, rot=-90 + (i % 2) * 20)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p


@design('flower-crown', 'Flower Crown', blurb='A garland of heart-petal blossoms like a flower crown.')
def build_flower_crown(size=6.0):
    return flower_crown('flower-crown', size)


@design('flower-crown-seven', 'Flower Crown (Seven)', blurb='Wider garland of seven blossoms, aqua stones.')
def build_flower_crown_seven(size=6.0):
    return flower_crown('flower-crown-seven', size, 7, 'aqua')


# ================================================================== CLUSTERS

def cluster(name, size, spec, shank='taper', sk=None, color='pink', leaves=()):
    p = new_ring(name, size, shank, **(sk or {}))
    L = Layout()
    for (x, y, d, Lp, shape, kind, n) in spec:
        b, bs = blossom(d, kind, color, n, Lp, Lp * 0.9, shape, 12)
        L.put(b, bs, x=x, y=y, rot=x * 17 + y * 11)
    for (x, y, r, l) in leaves:
        L.put(leaf(l, l * 0.52), x=x, y=y, rot=r)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p


@design('trio-cluster', 'Blossom Trio', blurb='Three blossoms, big and small, nestled together with leaves.')
def build_trio_cluster(size=6.0):
    return cluster('trio-cluster', size, [(0, 0.8, 3.0, 3.6, ROUND, 'prong4', 5), (-4.6, -1.4, 2.0, 2.8, ROUND, 'cup', 5),
                                         (4.2, -1.8, 1.8, 2.6, ROUND, 'cup', 5)], leaves=[(-1.6, -3.2, -110, 3.4), (2.6, 2.8, 50, 3.0)])


@design('bouquet', 'Little Bouquet', blurb='Five-flower bouquet of mixed petals.')
def build_bouquet(size=6.0):
    return cluster('bouquet', size, [(0, 0, 3.0, 3.6, RUFFLE, 'bezel', 6), (-4.2, 1.6, 1.8, 2.6, HEART, 'cup', 5),
                                    (4.0, 1.8, 1.8, 2.6, HEART, 'cup', 5), (-3.6, -2.8, 1.5, 2.2, ROUND, 'cup', 5),
                                    (3.8, -2.6, 1.5, 2.2, ROUND, 'cup', 5)], shank='split', color='blush')


@design('trailing-blossoms', 'Trailing Blossoms', blurb='Diagonal trail of five shrinking blossoms.')
def build_trailing_blossoms(size=6.0):
    spec = [(-5.4 + i * 2.7, 2.4 - i * 1.2, 2.6 - i * 0.25, 3.3 - i * 0.28, ROUND, 'cup', 5) for i in range(5)]
    return cluster('trailing-blossoms', size, spec, shank='slim', color='lavender',
                   leaves=[(-3.0, -1.6, -160, 3.0), (3.4, 3.2, 20, 2.8)])


@design('forget-me-not-cluster', 'Forget-me-not Cluster', blurb='Seven tiny forget-me-nots in a round cluster.')
def build_forget_me_not_cluster(size=6.0):
    spec = [(0, 0, 1.8, 2.5, ROUND, 'cup', 5)] + [
        (3.7 * math.cos(a), 3.7 * math.sin(a), 1.5, 2.1, ROUND, 'cup', 5) for a in np.linspace(0, 2 * np.pi, 7)[:-1] + 0.3]
    return cluster('forget-me-not-cluster', size, spec, color='aqua')


@design('heart-clover-trio', 'Heart Clover Trio', blurb='Three heart-petal clovers, the middle one largest.')
def build_heart_clover_trio(size=6.0):
    return cluster('heart-clover-trio', size, [(0, 0, 2.5, 3.4, HEART, 'cup', 4), (-4.8, 0.6, 1.5, 2.4, HEART, 'cup', 4),
                                              (4.8, -0.6, 1.5, 2.4, HEART, 'cup', 4)], shank='rope', color='mint')


# ================================================================== BOWS & MISC GIRLY

def bow_ring(name, size, style='plain', color='pink', stone=3.0):
    p = new_ring(name, size, 'slim')
    loop = petal_outline(6.2, 5.0, a=0.5, b=0.3, base=0.0)
    inner = petal_outline(4.6, 2.6, a=0.5, b=0.35, base=1.0)
    parts = []
    for sgn in (-1, 1):
        lp = sa.scale(loop, sgn, 1, origin=(0, 0))
        hole = sa.scale(inner, sgn, 1, origin=(0, 0))
        shp = lp.difference(hole) if style != 'lace' else openwork(lp, 0.9, holes=hex_holes(lp.buffer(-0.9), 0.5, 1.9))
        m = plate(shp, 0.95, refine=None)
        parts.append(m)
        tail = petal_outline(5.0, 1.9, a=0.4, b=0.15, base=0.0, notch=0.6)
        tail = sa.rotate(tail, -90 - sgn * 22, origin=(0, 0))
        parts.append(plate(tail, 0.95, refine=None))
    loops = union(parts).refine_to_length(0.4)

    def puff(P):
        P = P.copy()
        r = np.hypot(P[:, 0], P[:, 1])
        P[:, 2] += 1.3 * np.sin(np.clip(r / 6.2, 0, 1) * np.pi) * (P[:, 1] > -1.0) + 0.2 * np.abs(P[:, 1]) * (P[:, 1] < -1.0)
        return P
    loops = loops.warp_batch(puff)
    knot = M.sphere(1.9, 32).scale([1.0, 1.15, 0.75]).translate([0, 0, 0.7])
    L = Layout().put(union([loops, knot]))
    if stone:
        L.seat('bezel', stone, 0, 0, 1.6 + 0.43 * stone * 0.4, color)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p


@design('sweet-bow', 'Sweet Bow', blurb='Puffed ribbon bow with a bezel-set knot.')
def build_sweet_bow(size=6.0):
    return bow_ring('sweet-bow', size)


@design('lace-bow', 'Lace Bow', blurb='Bow with pierced lace loops.')
def build_lace_bow(size=6.0):
    return bow_ring('lace-bow', size, 'lace', 'white', 2.5)


def heart_ring(name, size, color='ruby', openw=False):
    p = new_ring(name, size, 'split', gap_top=3.6)
    h = heart(9.0)
    h = sa.translate(h, 0, 0.3)
    shp = openwork(h, 0.9, holes=hex_holes(h.buffer(-0.9), 0.5, 1.9)) if openw else h.difference(h.buffer(-1.2)).union(
        h.buffer(-2.0))
    m = plate(shp, 1.0, refine=None).refine_to_length(0.4)
    m = m.warp_batch(lambda P: np.stack([P[:, 0], P[:, 1], P[:, 2] + 0.5 * (1 - (P[:, 0] ** 2 + P[:, 1] ** 2) / 25).clip(0)], 1))
    L = Layout().put(m.rotate([0, 0, 0]))
    if not openw:
        L.seat('bezel', 3.0, 0, 0.6, 1.0 + 0.5 + 0.43 * 3.0 * 0.3, color)
    for sgn in (-1, 1):
        b, bs = blossom(1.5, 'cup', 'pink', 5, 2.2, 2.0, ROUND, 10)
        L.put(b, bs, x=sgn * 6.4, y=-1.8)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p


@design('sweetheart-halo', 'Sweetheart Halo', blurb='Domed heart with a rim, centre stone and blossoms either side.')
def build_sweetheart_halo(size=6.0):
    return heart_ring('sweetheart-halo', size)


@design('lace-heart', 'Lace Heart', blurb='Pierced honeycomb heart with blossoms.')
def build_lace_heart(size=6.0):
    return heart_ring('lace-heart', size, openw=True)


# extra variety: flower solitaires with alternative setting styles / sizes
mk_flower('blush-bezel-blossom', 'Blush Bezel Blossom', 'rope', {},
          [dict(n=6, L=4.4, W=3.6, tilt=10, cup=0.2, cross=0.3, shape=ROUND)], 4.0, 'bezel', 'blush', side='beads',
          blurb='Simple six-petal flower, bezel stone, rope shank.')
mk_flower('violet', 'Violet', 'slim', {},
          [dict(n=5, L=4.2, W=3.8, tilt=8, cup=0.15, cross=0.35, shape=FRILL)], 3.0, 'prong4', 'lavender', side='leaves',
          blurb='Small frilled violet with leaves, lavender stone.')
mk_flower('magnolia', 'Magnolia', 'taper', dict(w_top=3.2),
          [dict(n=6, L=5.8, W=3.2, tilt=30, cup=0.3, cross=0.5, shape=TULIP),
           dict(n=3, L=4.6, W=3.0, tilt=55, rot=30, z=0.5, cup=0.3, cross=0.5, shape=TULIP, groove=False)],
          4.0, 'prong6', 'white', blurb='Open magnolia cup with long petals.')
mk_flower('poppy', 'Poppy', 'beaded', {},
          [dict(n=4, L=5.4, W=5.6, tilt=14, cup=0.25, cross=0.3, shape=RUFFLE)], 3.5, 'bezel', 'ruby', stam=True,
          blurb='Four wide crinkled petals, stamens, deep red stone.')
mk_flower('snowdrop-star', 'Starburst Bloom', 'split', {},
          [dict(n=10, L=5.0, W=1.8, tilt=8, cup=0.2, cross=0.3, shape=LILY, groove=False),
           dict(n=5, L=3.4, W=2.6, tilt=30, rot=18, z=0.6, cup=0.2, cross=0.35, shape=ROUND)], 4.5, 'prong6', 'white',
          blurb='Starburst of pointed petals with an inner bloom, split shank.')


# ================================================================== BRACELETS

class Ellipse:
    def __init__(self, ax, az):
        self.ax, self.az = ax, az
        t = np.linspace(-np.pi / 2, 3 * np.pi / 2, 20001)  # start at bottom, go round
        pts = np.stack([ax * np.cos(t), az * np.sin(t)], 1)
        ds = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
        self.t, self.s = t, ds
        self.total = ds[-1]
        self.s_top = np.interp(np.pi / 2, t, ds)

    def t_of_x(self, x):  # x = arc-length from top, + toward +X (decreasing t)
        return np.interp(self.s_top - x, self.s, self.t)

    def point(self, t, off):
        c = np.stack([self.ax * np.cos(t), self.az * np.sin(t)], -1)
        n = np.stack([self.az * np.cos(t), self.ax * np.sin(t)], -1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        return c + off[..., None] * n


class EllipseWrap:
    def __init__(self, ell, off):
        self.e, self.off = ell, off

    def __call__(self, P):
        P = np.asarray(P, float)
        t = self.e.t_of_x(P[:, 0])
        q = self.e.point(t, self.off + P[:, 2])
        return np.stack([q[:, 0], P[:, 1], q[:, 1]], 1)


def ellipse_sweep(ell, profile_fn, x0, x1, n=600, closed=False):
    """profile_fn(x)->(K,2) of (normal offset, y). x is arc-length from top."""
    xs = np.linspace(x0, x1, n, endpoint=not closed)
    V = []
    for x in xs:
        pr = np.asarray(profile_fn(x), float)
        t = ell.t_of_x(np.full(len(pr), x))
        q = ell.point(t, pr[:, 0])
        V.append(np.stack([q[:, 0], pr[:, 1], q[:, 1]], 1))
    K = len(V[0])
    Vv = np.concatenate(V)
    F = tri_grid(n, K, closed_n=closed)
    if not closed:
        c0 = len(Vv); c1 = c0 + 1
        Vv = np.concatenate([Vv, V[0].mean(0, keepdims=True), V[-1].mean(0, keepdims=True)])
        caps = []
        for k in range(K):
            k2 = (k + 1) % K
            caps.append([c0, k2, k]); caps.append([c1, (n - 1) * K + k, (n - 1) * K + k2])
        F = np.concatenate([F, np.array(caps)])
    return mesh_to_manifold(Vv, F)


def new_cuff(name, ax=29.0, az=24.0, gap=26.0, w=6.0, t=1.8, rails=False, closed=False, taper=0.0):
    p = Piece(name, 'bracelet', None)
    ell = Ellipse(ax, az)
    half = ell.total / 2 - (0 if closed else gap / 2)
    p.ell, p.half, p.t, p.w = ell, half, t, w
    # nothing may poke inside the wrist opening (seat posts, light holes)
    p.finger_cut = M.cylinder(90, 1.0, 1.0, 256, center=True).rotate([90, 0, 0]).scale([ax, 1, az])

    def prof(x, yc=0.0, ww=w, tt=t):
        u = abs(x) / half
        wcur = ww * (1 - taper * u ** 2)
        return np.stack([np.zeros(1), np.zeros(1)], 1) if False else \
            superellipse(tt / 2, yc, tt / 2, wcur / 2, 2.6, 36)
    if rails:
        p.add(ellipse_sweep(ell, lambda x: superellipse(0.7, 0, 0.7, 0.7, 2, 16), -half, half, 900, closed))
        for sgn in (-1, 1):
            p.add(ellipse_sweep(ell, lambda x, s=sgn: superellipse(0.8, s * (w / 2 - 0.8), 0.8, 0.8, 2, 16),
                                -half, half, 900, closed))
    else:
        p.add(ellipse_sweep(ell, prof, -half, half, 900, closed))
    return p


def cuff_wrap(p, z_off=None):
    return EllipseWrap(p.ell, (p.t if z_off is None else z_off) - 0.35)


@design('blossom-garland-cuff', 'Blossom Garland Cuff', 'bracelet', 'Openwork cuff: two rails holding a garland of blossoms and leaves.')
def build_blossom_garland_cuff(size=None):
    p = new_cuff('blossom-garland-cuff', w=10.0, rails=True, t=1.6)
    L = Layout()
    n = 15
    for i in range(n):
        x = (i - (n - 1) / 2) * (2 * p.half - 6) / (n - 1)
        if i % 2 == 0:
            big = abs(i - (n - 1) / 2) < 1
            b, bs = blossom(2.5 if big else 1.8, 'cup', 'pink', 5, 4.0 if big else 3.6, 3.6 if big else 3.2, ROUND, 10)
            L.put(b, bs, x=x, rot=i * 19)
        else:
            L.put(leaf(4.6, 2.4), x=x - 1.6, y=1.4, rot=20)
            L.put(leaf(4.0, 2.2), x=x + 1.4, y=-1.6, rot=200)
    L.apply(p, cuff_wrap(p, 1.4))
    return p


@design('butterfly-trio-cuff', 'Butterfly Trio Cuff', 'bracelet', 'Tapered cuff with three filigree butterflies on top.')
def build_butterfly_trio_cuff(size=None):
    p = new_cuff('butterfly-trio-cuff', w=7.0, t=1.8, taper=0.45)
    L = Layout()
    for x, sp, r, pat in [(-15, 13, 15, 'lace'), (0, 17, -8, 'filigree'), (15, 13, -20, 'lace')]:
        b, bs, _ = butterfly3d(sp, 'classic', pat, 0.95, 1, 1.8, 1.8)
        for s in bs:
            s['color'] = 'pink'
        c, s_ = math.cos(math.radians(r)), math.sin(math.radians(r))
        L.put(b, bs, x=x, rot=r)
    L.apply(p, chain(lift(6), cuff_wrap(p)))
    return p


@design('daisy-chain-bangle', 'Daisy Chain Bangle', 'bracelet', 'Closed round bangle covered in daisies.')
def build_daisy_chain_bangle(size=None):
    Ri = 32.0
    p = Piece('daisy-chain-bangle', 'bracelet', None)
    p.add(shank_tapered(Ri, 3.0, 3.0, 1.6, 1.6, n=720))
    R = Ri + 1.6 - 0.35
    L = Layout()
    n = 30
    circ = 2 * math.pi * R
    for i in range(n):
        x = i * circ / n
        x = (x + circ / 2) % circ - circ / 2
        b, bs = blossom(1.8, 'cup', 'yellow', 10, 3.6, 1.35, DAISY, 6)
        L.put(b, bs, x=x, rot=i * 11)
    L.apply(p, Wrap(R))
    return p


@design('lace-butterfly-cuff', 'Lace Butterfly Cuff', 'bracelet', 'Wide pierced-lace cuff with a butterfly centrepiece.')
def build_lace_butterfly_cuff(size=None):
    p = new_cuff('lace-butterfly-cuff', w=2.0, t=1.2)
    W = 14.0
    half = p.half
    xs = np.linspace(-half + 1, half - 1, 200)
    wid = W / 2 * (1 - 0.35 * (xs / half) ** 2)
    outline = sg.Polygon(list(zip(xs, wid)) + list(zip(xs[::-1], -wid[::-1]))).buffer(0)
    lace = openwork(outline, 1.0, holes=hex_holes(outline.buffer(-1.0), 0.6, 2.15))
    lace = lace.difference(sg.Point(0, 0).buffer(6.5)).union(sg.Point(0, 0).buffer(7.5).intersection(outline).difference(sg.Point(0, 0).buffer(6.5)))
    L = Layout().put(plate(lace, 1.2, refine=None))
    b, bs, _ = butterfly3d(16, 'classic', 'filigree', 0.95, 3, 1.8, 1.8)
    for s in bs:
        s['color'] = 'lavender'
    L.put(b.translate([0, 0, 1.0]), [dict(s, pos=(s['pos'][0], s['pos'][1], s['pos'][2] + 1.0)) for s in bs])
    L.apply(p, cuff_wrap(p, 0.35))
    return p


@design('ivy-vine-bangle', 'Ivy Vine Bangle', 'bracelet', 'Woven vine bangle with leaves all round and three blossoms.')
def build_ivy_vine_bangle(size=None):
    Ri = 32.0
    p = Piece('ivy-vine-bangle', 'bracelet', None)
    p.add(shank_vine(Ri, 0.85, 1.6, 15, n=1440))
    R = Ri + 1.7 + 0.1
    circ = 2 * math.pi * R
    L = Layout()
    for i in range(30):
        th = np.pi / 2 + (i + 0.25) * 2 * np.pi / 30
        x = (np.pi / 2 - th) * R
        x = (x + circ / 2) % circ - circ / 2
        if abs(x) < 9:
            continue
        y = 1.6 * np.sin(15 * th)
        L.put(leaf(5.0, 2.6, 0.0, 4), x=x, y=y, rot=(70 if i % 2 else -70) + (180 if x < 0 else 0), z=-0.2)
    for x, y, sz, st in [(-5.5, 1.0, 3.6, 2.0), (0, -0.6, 4.4, 3.0), (5.5, 1.0, 3.6, 2.0)]:
        b, bs = blossom(st, 'cup' if st < 2.6 else 'prong4', 'pink', 5, sz, sz * 0.88, ROUND, 12)
        L.put(b, bs, x=x, y=y, rot=x * 13)
    L.apply(p, Wrap(R - 0.5))
    return p


@design('tiara-cuff', 'Tiara Cuff', 'bracelet', 'Cuff with a heart-pierced crown silhouette across the top.')
def build_tiara_cuff(size=None):
    p = new_cuff('tiara-cuff', w=4.0, t=1.6)
    width, n_peaks, height = 50.0, 9, 9.0
    xs = np.linspace(-width / 2, width / 2, 800)
    peaks = np.zeros_like(xs)
    holes, seats = [], []
    for i in range(n_peaks):
        c = (i - (n_peaks - 1) / 2) * width / n_peaks
        hgt = height * (1.0 - 0.5 * abs(i - (n_peaks - 1) / 2) / ((n_peaks - 1) / 2))
        peaks = np.maximum(peaks, hgt * np.clip(1 - np.abs(xs - c) / (width / n_peaks * 0.62), 0, 1) ** 1.25)
        h = sa.rotate(heart(min(3.2, hgt * 0.42)), 180, origin=(0, 0))
        holes.append(sa.translate(h, c, 2.0 + hgt * 0.34))
        seats.append(dict(kind='cup', d=2.0 if i == n_peaks // 2 else 1.6, pos=(c, 2.0 + hgt - 1.1, 1.1), color='pink'))
    outline = sg.Polygon(list(zip(xs, 2.0 + peaks)) + [(width / 2, 0), (-width / 2, 0)]).buffer(0.4).buffer(-0.4)
    shp = outline.difference(so.unary_union(holes)).buffer(0.05).buffer(-0.05)
    L = Layout().put(plate(shp, 1.1, refine=None).translate([0, -1.2, 0]),
                     [dict(s, pos=(s['pos'][0], s['pos'][1] - 1.2, s['pos'][2])) for s in seats])
    L.apply(p, chain(lift(y_tilt=0.2), cuff_wrap(p)))
    return p


@design('flower-ends-cuff', 'Flower Ends Cuff', 'bracelet', 'Slim open cuff, each end finished with a jewelled blossom.')
def build_flower_ends_cuff(size=None):
    p = new_cuff('flower-ends-cuff', w=3.2, t=1.8, gap=34)
    L = Layout()
    for sgn in (-1, 1):
        b, bs = blossom(4.0, 'prong6', 'pink', 6, 5.0, 4.4, HEART, 12)
        L.put(b, bs, x=sgn * (p.half - 3.0))
        L.put(leaf(5.0, 2.6), x=sgn * (p.half - 8.5), y=1.2, rot=(160 if sgn > 0 else 20))
    L.apply(p, cuff_wrap(p))
    return p


@design('butterfly-ends-cuff', 'Butterfly Ends Cuff', 'bracelet', 'Open cuff with a butterfly fluttering at each end.')
def build_butterfly_ends_cuff(size=None):
    p = new_cuff('butterfly-ends-cuff', w=3.2, t=1.8, gap=40)
    L = Layout()
    for sgn in (-1, 1):
        b, bs, _ = butterfly3d(15, 'swallowtail', 'filigree', 0.95, 1, 1.8, 1.8)
        for s in bs:
            s['color'] = 'aqua'
        L.put(b, bs, x=sgn * (p.half - 6.0), rot=sgn * 70)
    L.apply(p, chain(lift(8), cuff_wrap(p)))
    return p


@design('rope-flower-bangle', 'Rope Bangle with Flower', 'bracelet', 'Twisted rope bangle with one ruffled double flower.')
def build_rope_flower_bangle(size=None):
    Ri = 32.0
    p = Piece('rope-flower-bangle', 'bracelet', None)
    p.add(shank_wires(Ri, 0.9, 2, 34, 0.8, n=2880))
    m, seats = flower3d([dict(n=6, L=6.0, W=4.8, tilt=8, cup=0.22, cross=0.35, shape=RUFFLE),
                         dict(n=6, L=4.6, W=3.8, tilt=28, rot=30, z=0.7, cup=0.25, cross=0.45, shape=RUFFLE)],
                        dict(d=6.0, kind='prong6', color='blush', z=0.7 + 0.5 + 0.43 * 6))
    L = Layout().put(m, seats)
    L.apply(p, Wrap(Ri + 2 * 1.7 - 0.6))
    return p


@design('forget-me-not-bangle', 'Forget-me-not Bangle', 'bracelet', 'Closed bangle with forget-me-nots and leaves all round.')
def build_forget_me_not_bangle(size=None):
    Ri = 32.0
    p = Piece('forget-me-not-bangle', 'bracelet', None)
    p.add(shank_tapered(Ri, 2.6, 2.6, 1.6, 1.6, n=720))
    R = Ri + 1.6 - 0.35
    circ = 2 * math.pi * R
    L = Layout()
    n = 36
    for i in range(n):
        x = (i * circ / n + circ / 2) % circ - circ / 2
        if i % 2 == 0:
            b, bs = blossom(1.5, 'cup', 'aqua', 5, 2.9, 2.7, ROUND, 8)
            L.put(b, bs, x=x, rot=i * 7)
        else:
            L.put(leaf(3.6, 1.9, tilt=4).rotate([0, 0, 90 if i % 4 == 1 else -90]), x=x, y=0.0)
    L.apply(p, Wrap(R))
    return p


@design('petal-fringe-cuff', 'Petal Fringe Cuff', 'bracelet', 'Cuff edged both sides with overlapping heart petals.')
def build_petal_fringe_cuff(size=None):
    p = new_cuff('petal-fringe-cuff', w=5.0, t=1.6)
    L = Layout()
    n = 28
    for i in range(n):
        x = (i - (n - 1) / 2) * (2 * p.half - 6) / (n - 1)
        for sgn in (-1, 1):
            pt = petal3d(4.0, 3.4, 0.85, HEART, tilt=6, cup=0.15, cross=0.25, groove=True)
            L.put(pt, x=x, y=sgn * 1.2, rot=sgn * 90 + (i % 2) * 8)
    for i in range(0, n, 2):
        x = (i - (n - 1) / 2) * (2 * p.half - 6) / (n - 1)
        L.seat('cup', 1.5, x, 0, 1.2, 'blush', None)
        L.put(M.cylinder(1.0, 1.0, 0.9, 20), x=x)
    L.apply(p, cuff_wrap(p))
    return p


@design('heart-clover-cuff', 'Heart Clover Cuff', 'bracelet', 'Slim cuff with five lucky heart-petal clovers.')
def build_heart_clover_cuff(size=None):
    p = new_cuff('heart-clover-cuff', w=3.4, t=1.8, taper=0.3)
    L = Layout()
    for i, x in enumerate([-22, -11, 0, 11, 22]):
        big = i == 2
        b, bs = blossom(3.0 if big else 2.0, 'bezel' if big else 'cup', 'mint', 4, 5.0 if big else 4.0, 4.6 if big else 3.6,
                        HEART, 10)
        L.put(b, bs, x=x, rot=45)
        if i < 4:
            L.put(leaf(3.6, 1.9), x=x + 5.5, y=0.0, rot=90 * (1 if i % 2 else -1))
    L.apply(p, cuff_wrap(p))
    return p


# ================================================================== STONE-FORWARD (mixed fancy cuts)
# Petals / wings / clusters made of calibrated fancy-cut stones in prong heads.

PASTELS = ['pink', 'lavender', 'aqua', 'yellow', 'mint', 'peach']


def fz(m):  # girdle height above a base plate (z=0 top of plate)
    return 0.43 * m + 0.75


def stone_flower(L, petal_shape, n, pl, pw, r, colors, center_d=3.0, center_color='white', plate_t=0.9, tilt_ring=0.0):
    """stone petals radiating from a centre. returns (metal, seats) in local frame."""
    m = min(pl, pw)
    seats = []
    discs = [sg.Point(0, 0).buffer(center_d * 0.4 + 0.6)]
    for i in range(n):
        a = 360.0 * i / n
        ca, sa_ = math.cos(math.radians(a)), math.sin(math.radians(a))
        x, y = r * ca, r * sa_
        rot = a + 180 if petal_shape in ('pear', 'heart') else a
        seats.append(dict(kind='prong', shape=petal_shape, d=(pl, pw), pos=(x, y, plate_t + fz(m) + tilt_ring), rot=rot,
                          color=colors[i % len(colors)]))
        discs.append(sa.rotate(sa.scale(fancy_outline(petal_shape, pl, pw), 0.55, 0.55, origin=(0, 0)), rot,
                               origin=(0, 0)).buffer(0.5).pipe if False else
                     sa.translate(sa.rotate(sa.scale(fancy_outline(petal_shape, pl, pw), 0.5, 0.5, origin=(0, 0)), rot,
                                            origin=(0, 0)), x, y).buffer(0.6))
    if center_d:
        seats.append(dict(kind='prong4', d=center_d, pos=(0, 0, plate_t + fz(center_d) + 0.5), color=center_color))
    base = so.unary_union(discs).buffer(0.3).buffer(-0.3)
    metal = plate(base, plate_t, refine=None)
    if center_d:
        metal = union([metal, M.cylinder(0.8, center_d * 0.4 + 0.5, center_d * 0.35, 32).translate([0, 0, plate_t - 0.1])])
    L.put(metal, seats)
    return L


def fancy_ring(name, size, shank, build, sk=None):
    p = new_ring(name, size, shank, **(sk or {}))
    L = Layout()
    build(L)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p


def mk_fancy(slug, title, shank, build, sk=None, blurb='', kind='ring'):
    @design(slug, title, kind, blurb)
    def _f(size=6.0):
        return fancy_ring(slug, size, shank, build, sk)


mk_fancy('rainbow-pear-blossom', 'Rainbow Pear Blossom', 'taper',
         lambda L: stone_flower(L, 'pear', 5, 6, 4, 3.75, PASTELS[:5], 3.0),
         dict(w_top=3.2, t_top=1.9), 'Five pastel pear-cut petals (6x4) around a 3 mm round, all prong set.')
mk_fancy('pink-pear-blossom', 'Pink Pear Blossom', 'split',
         lambda L: stone_flower(L, 'pear', 6, 5, 3, 3.1, ['pink', 'blush'], 2.5, 'white'),
         dict(gap_top=4.5), 'Six alternating pink/blush pear petals (5x3) on a split shank.')
mk_fancy('marquise-daisy', 'Marquise Daisy', 'slim',
         lambda L: stone_flower(L, 'marquise', 8, 5, 2.5, 3.2, ['white'], 3.0, 'yellow'),
         None, 'Eight white marquise petals (5x2.5) around a yellow centre, like a daisy.')
mk_fancy('lavender-oval-clover', 'Oval Clover', 'taper',
         lambda L: stone_flower(L, 'oval', 4, 6, 4, 3.6, ['lavender', 'pink'], 2.5, 'white'),
         None, 'Four oval petals (6x4) in lavender and pink, a little clover.')
mk_fancy('heart-petal-stone-clover', 'Heart Stone Clover', 'beaded',
         lambda L: stone_flower(L, 'heart', 4, 5, 5, 3.3, ['pink'], 0),
         None, 'Four 5 mm pink heart stones meeting point-to-point: a four-leaf clover of hearts.')
mk_fancy('aqua-marquise-starflower', 'Aqua Marquise Starflower', 'rope',
         lambda L: stone_flower(L, 'marquise', 6, 6, 3, 3.9, ['aqua', 'white'], 3.0, 'aqua'),
         None, 'Six marquise petals alternating aqua and white on a rope shank.')


def stone_butterfly(L, upper=('pear', 7, 5), lower=('pear', 5, 3.2), colors=('pink', 'lavender'), body='marquise',
                    x=0.0, y=0.0, rot=0.0, scale=1.0, plate_t=0.9):
    """wings of four fancy stones, marquise or round-row body, metal antennae."""
    seats = []
    discs = []
    ush, ul, uw = upper; lsh, ll, lw = lower
    for side in (1, -1):
        for (sh, l_, w_, ang, dist, col) in ((ush, ul * scale, uw * scale, 30, ul * scale * 0.55 + 0.9, colors[0]),
                                            (lsh, ll * scale, lw * scale, -40, ll * scale * 0.55 + 0.7, colors[1])):
            a = math.radians(ang)
            px, py = side * dist * math.cos(a), dist * math.sin(a)
            rot_s = math.degrees(math.atan2(py, px)) + (180 if sh in ('pear', 'heart') else 0)
            seats.append(dict(kind='prong', shape=sh, d=(round(l_, 1), round(w_, 1)), pos=(px, py, plate_t + fz(min(l_, w_))),
                              rot=rot_s, color=col))
            discs.append(sa.translate(sa.rotate(sa.scale(fancy_outline(sh, l_, w_), 0.5, 0.5, origin=(0, 0)), rot_s,
                                                origin=(0, 0)), px, py).buffer(0.6))
    discs.append(sg.box(-1.0, -4.0 * scale, 1.0, 3.0 * scale))
    metal = [plate(so.unary_union(discs).buffer(0.4).buffer(-0.4), plate_t, refine=None)]
    if body == 'marquise':
        seats.append(dict(kind='prong', shape='marquise', d=(round(6 * scale, 1), round(2.5 * scale, 1)),
                          pos=(0, -0.4, plate_t + fz(2.5 * scale) - 0.3), rot=90, color='white'))
    else:
        for i, yy in enumerate(np.linspace(1.6, -3.0, 3) * scale):
            seats.append(dict(kind='prong4', d=[2.0, 1.8, 1.5][i], pos=(0, yy, plate_t + fz(2.0) - 0.2), color='white'))
    head_y = 3.2 * scale
    metal.append(M.sphere(0.9, 18).translate([0, head_y, plate_t + 0.3]))
    for sgn in (-1, 1):
        pts = [[sgn * (0.3 + 3.2 * u * math.cos(math.radians(70 - 30 * u))) * scale,
                head_y + 3.2 * u * math.sin(math.radians(70 - 30 * u)) * scale, plate_t + 0.4] for u in np.linspace(0, 1, 10)]
        metal.append(capsule_chain(pts, 0.42, 10))
        metal.append(M.sphere(0.65, 14).translate(pts[-1]))
    L.put(union(metal), seats, x=x, y=y, rot=rot)
    return L


mk_fancy('jewel-wing-butterfly', 'Jewel-wing Butterfly', 'slim',
         lambda L: stone_butterfly(L), None, 'Butterfly whose wings are pear stones (pink upper, lavender lower), marquise body.')
mk_fancy('pastel-wing-butterfly', 'Pastel Wing Butterfly', 'taper',
         lambda L: stone_butterfly(L, ('pear', 7, 5), ('oval', 5, 3), ('aqua', 'mint'), body='rounds'),
         None, 'Aqua pear upper wings, mint oval lower wings, a row of round stones down the body.')
mk_fancy('marquise-wing-butterfly', 'Marquise-wing Butterfly', 'split',
         lambda L: stone_butterfly(L, ('marquise', 7, 3.5), ('marquise', 5, 2.5), ('pink', 'peach')),
         dict(gap_top=3.5), 'Slender marquise wings in pink and peach, split shank.')


def packed_cluster(L, region, sizes, colors, seed=1, gap=1.3, plate_t=0.9, kinds='round', fancy_mix=None):
    """greedy random packing of stones into a shapely region (scattered cluster)."""
    rng = np.random.default_rng(seed)
    placed = []
    for d in sorted(sizes, reverse=True):
        for _ in range(4000):
            minx, miny, maxx, maxy = region.bounds
            x, y = rng.uniform(minx, maxx), rng.uniform(miny, maxy)
            c = sg.Point(x, y).buffer(d / 2)
            if not region.contains(sg.Point(x, y)):
                continue
            if all(np.hypot(x - px, y - py) >= (d + pd) / 2 + gap for px, py, pd in placed):
                placed.append((x, y, d))
                break
    discs = []
    for i, (x, y, d) in enumerate(placed):
        L.seat('prong4' if d < 4 else 'prong6', d, x, y, plate_t + fz(d) + (0.25 * d - 0.5), colors[i % len(colors)])
        discs.append(sg.Point(x, y).buffer(0.33 * d + 0.7))
    base = so.unary_union(discs).buffer(0.6).buffer(-0.6)
    L.put(plate(base, plate_t, refine=None))
    return L


def blob(w, h, seed=0, wob=0.12):
    t = np.linspace(0, 2 * np.pi, 120, endpoint=False)
    rng = np.random.default_rng(seed)
    r = 1 + wob * (np.sin(2 * t + rng.uniform(0, 6)) + 0.6 * np.sin(3 * t + rng.uniform(0, 6)))
    return sg.Polygon(np.stack([w / 2 * r * np.cos(t), h / 2 * r * np.sin(t)], 1)).buffer(0)


mk_fancy('scattered-stardust', 'Scattered Stardust', 'slim',
         lambda L: packed_cluster(L, blob(15, 8, 3), [4, 3, 3, 2.5, 2.5, 2, 2, 2, 1.8, 1.8, 1.5, 1.5, 1.5], ['white'], 7),
         None, 'Irregular scatter of white rounds (1.5-4 mm) at different heights, like spilled stars.')
mk_fancy('confetti-cluster', 'Confetti Cluster', 'taper',
         lambda L: packed_cluster(L, blob(14, 9, 5), [3.5, 3, 3, 2.5, 2.5, 2, 2, 2, 1.8, 1.8, 1.5, 1.5], PASTELS, 11),
         None, 'Pastel scattered cluster: pink, lavender, aqua, yellow, mint, peach.')
mk_fancy('dewdrop-scatter-band', 'Dewdrop Scatter Band', 'slim',
         lambda L: packed_cluster(L, blob(22, 5, 2, 0.05), [2.5, 2, 2, 2, 1.8, 1.8, 1.8, 1.5, 1.5, 1.5, 1.5, 1.5], ['white', 'blush'], 4),
         dict(w_top=2.2), 'Low scatter of small stones across the top of a slim band.')


def mixed_cocktail(L, center=('octagon', 8, 6), colors=('pink', 'lavender', 'aqua', 'yellow', 'mint'), plate_t=0.9):
    sh, cl, cw = center
    seats = [dict(kind='prong', shape=sh, d=(cl, cw), pos=(0, 0, plate_t + fz(cw) + 0.6), rot=0, color=colors[0])]
    ring = [('pear', 5, 3, 0), ('oval', 4, 3, 50), ('round', 3, 3, 105), ('marquise', 5, 2.5, 150),
            ('pear', 5, 3, 200), ('round', 2.5, 2.5, 245), ('oval', 4, 3, 290), ('round', 2.5, 2.5, 330)]
    discs = [sg.Point(0, 0).buffer(cw * 0.42 + 0.6)]
    for i, (s, l_, w_, ang) in enumerate(ring):
        a = math.radians(ang)
        rr = (cl / 2 + l_ / 2 + 0.9) * abs(math.cos(a)) + (cw / 2 + w_ / 2 + 0.9) * abs(math.sin(a))
        x, y = rr * math.cos(a), rr * math.sin(a)
        col = colors[(i + 1) % len(colors)]
        if s == 'round':
            seats.append(dict(kind='prong4', d=l_, pos=(x, y, plate_t + fz(l_)), color=col))
        else:
            seats.append(dict(kind='prong', shape=s, d=(l_, w_), pos=(x, y, plate_t + fz(w_)), rot=ang + (180 if s == 'pear' else 0), color=col))
        discs.append(sg.Point(x, y).buffer(w_ * 0.35 + 0.6))
        discs.append(sg.LineString([(0, 0), (x, y)]).buffer(0.9))
    base = so.unary_union(discs).buffer(0.5).buffer(-0.5)
    L.put(union([plate(base, plate_t, refine=None)]), seats)
    return L


mk_fancy('mixed-cut-cocktail', 'Mixed-cut Cocktail', 'taper',
         lambda L: mixed_cocktail(L), dict(w_top=3.6, t_top=2.0),
         'Octagon centre (8x6) in a ring of pear, oval, marquise and round stones in pastels.')
mk_fancy('blush-oval-cocktail', 'Blush Oval Cocktail', 'split',
         lambda L: mixed_cocktail(L, ('oval', 8, 6), ('blush', 'white', 'pink', 'white')), dict(gap_top=5.0),
         'Blush oval centre with a white-and-pink mixed-cut halo.')


def heart_solitaire(L, size=6.0, color='pink', side='stones'):
    L.put(M.cylinder(0.9, 2.4, 2.2, 32))
    L.seat('prong', 0, 0, 0, 0.9 + fz(size) - 0.2, color)
    L.seats[-1].update(shape='heart', d=(size, size), rot=-90)
    if side == 'stones':
        for sgn in (-1, 1):
            for i, dd in enumerate([1.8, 1.6, 1.5]):
                x = sgn * (size / 2 + 2.4 + i * 2.0)
                L.put(M.cylinder(0.9, 1.15, 1.0, 24), x=x)
                L.seat('cup', dd, x, 0, 1.0, 'white')
    return L


mk_fancy('pink-heart-solitaire', 'Pink Heart Solitaire', 'taper',
         lambda L: heart_solitaire(L), None, '6 mm pink heart in three prongs, graduated stones up the shoulders.')


def heart_trio(L):
    for x, s, c in [(-5.6, 4.0, 'blush'), (0, 5.0, 'pink'), (5.6, 4.0, 'blush')]:
        L.put(M.cylinder(0.9, 1.8, 1.6, 32), x=x)
        L.seat('prong', 0, x, 0, 0.9 + fz(s) - 0.2, c)
        L.seats[-1].update(shape='heart', d=(s, s), rot=-90)
    L.put(plate(sg.box(-6, -0.9, 6, 0.9), 0.9, refine=None))
    return L


mk_fancy('three-hearts', 'Three Hearts', 'slim', heart_trio, None, 'Three heart stones in a row, the middle one largest.')


def octagon_floral(L, color='lavender'):
    L.put(M.cylinder(0.9, 2.8, 2.6, 32))
    L.seats.append(dict(kind='prong', shape='octagon', d=(8, 6), pos=(0, 0, 0.9 + fz(6) - 0.2), rot=90, color=color))
    for sgn in (-1, 1):
        b, bs = blossom(1.5, 'cup', 'pink', 5, 2.4, 2.2, ROUND, 10)
        L.put(b, bs, x=sgn * 5.4, y=1.2)
        L.put(leaf(3.2, 1.7), x=sgn * 5.4, y=-1.4, rot=-90 + sgn * 25)
    return L


mk_fancy('octagon-garden', 'Octagon Garden', 'taper', octagon_floral, dict(w_top=3.2),
         'Lavender octagon (8x6) solitaire with a blossom and leaf on each shoulder.')


# ---- stone-forward bracelets

@design('jewel-wing-butterfly-cuff', 'Jewel-wing Butterfly Cuff', 'bracelet',
        'Slim cuff with three stone-wing butterflies in graduated sizes.')
def build_jewel_wing_butterfly_cuff(size=None):
    p = new_cuff('jewel-wing-butterfly-cuff', w=3.6, t=1.8, taper=0.3)
    L = Layout()
    stone_butterfly(L, x=-17, rot=12, scale=0.8, colors=('lavender', 'pink'))
    stone_butterfly(L, x=0, colors=('pink', 'peach'))
    stone_butterfly(L, x=17, rot=-12, scale=0.8, colors=('aqua', 'mint'))
    L.apply(p, cuff_wrap(p))
    return p


@design('pear-blossom-bangle', 'Pear Blossom Cuff', 'bracelet',
        'Cuff with three pear-petal blossoms in rainbow pastels, leaves between.')
def build_pear_blossom_bangle(size=None):
    p = new_cuff('pear-blossom-bangle', w=3.4, t=1.8)
    L = Layout()
    for i, x in enumerate([-16, 0, 16]):
        sub = Layout()
        stone_flower(sub, 'pear', 5, 5 if i != 1 else 6, 3 if i != 1 else 4, 3.2 if i != 1 else 3.75,
                     PASTELS[i:] + PASTELS[:i], 2.5 if i != 1 else 3.0)
        L.put(union(sub.parts), sub.seats, x=x, rot=i * 20)
        if i < 2:
            L.put(leaf(4.4, 2.3), x=x + 8.0, y=0.6, rot=20)
    L.apply(p, cuff_wrap(p))
    return p


@design('mixed-cut-line-cuff', 'Mixed-cut Line Cuff', 'bracelet',
        'A line of alternating pear, oval, octagon and round stones in pastels across the top.')
def build_mixed_cut_line_cuff(size=None):
    p = new_cuff('mixed-cut-line-cuff', w=3.6, t=1.8)
    L = Layout()
    seq = [('round', 3, 3), ('pear', 6, 4), ('oval', 6, 4), ('octagon', 6, 4), ('round', 4, 4), ('octagon', 8, 6),
           ('round', 4, 4), ('octagon', 6, 4), ('oval', 6, 4), ('pear', 6, 4), ('round', 3, 3)]
    total = sum(s[1] for s in seq) + 1.1 * (len(seq) - 1)
    x = -total / 2
    for i, (s, l_, w_) in enumerate(seq):
        cx = x + l_ / 2
        col = PASTELS[i % len(PASTELS)]
        if s == 'round':
            L.seat('prong4', l_, cx, 0, 0.9 + fz(l_), col)
        else:
            rot = 0 if s != 'pear' else (180 if cx < 0 else 0)
            L.seats.append(dict(kind='prong', shape=s, d=(l_, w_), pos=(cx, 0, 0.9 + fz(w_)), rot=rot, color=col))
        x += l_ + 1.1
    L.put(plate(sg.box(-total / 2, -1.6, total / 2, 1.6).buffer(0.5), 0.9, refine=None))
    L.apply(p, cuff_wrap(p))
    return p
