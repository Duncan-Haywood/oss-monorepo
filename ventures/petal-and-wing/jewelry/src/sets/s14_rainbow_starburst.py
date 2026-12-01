"""Set s14, "Rainbow Starburst": marquise starbursts in rainbow pastels around round centres, milgrain plates.

Motif: a star/flower of marquise stones radiating from a round centre on a milgrain-edged plate. The big
sizes have two tiers (pastel rainbow outer marquises, white inner marquises turned half a petal and raised
on a stepped plate); the small sizes keep one tier so they cast cleanly. Scale ladder:
  XL  two tiers, 6 x 6x3 outer + 6 x 4x2 inner, 3.5 mm centre   (statement ring, pendant, cuff, tiara centre)
  L   two tiers, 5 x 5x2.5 outer + 5 x 4x2 inner, 3 mm centre   (toi et moi, bypass, drops, tiara)
  M   one tier, 5 x 4x2 marquises, 2.5 mm centre                  (bands, studs, stations)
  S   one tier, 4 x 4x2 marquises, 2 mm centre                    (stacker, eternity accents, anklet)
Rainbow order: pink, peach, yellow, mint, aqua, lavender. Centres aqua / pink / lavender.
The two-tier helper is adapted from new/b16.py (double_starburst).
"""
from pieces import *  # noqa: F401,F403
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so

SET = 's14'
THEME = 'Rainbow Starburst'
RAINBOW = ['pink', 'peach', 'yellow', 'mint', 'aqua', 'lavender']


# ------------------------------------------------------------------ motif helpers

def _outline(shape, l_, w_, x, y, rot):
    if shape == 'round':
        return sg.Point(x, y).buffer(l_ / 2, 48)
    return sa.translate(sa.rotate(fancy_outline(shape, l_, w_), rot, origin=(0, 0)), x, y)


def _slide(shape, l_, w_, ang, rot, others, gap=0.5, start=0.5):
    a = math.radians(ang)
    d = start
    while True:
        x, y = d * math.cos(a), d * math.sin(a)
        p = _outline(shape, l_, w_, x, y, rot)
        if all(p.distance(o) >= gap for o in others):
            return x, y, p
        d += 0.05


def _milgrain(poly, z, r=0.4, pitch=1.05):
    out = []
    for g in (poly.geoms if hasattr(poly, 'geoms') else [poly]):
        ring_ = g.exterior
        n = max(8, int(ring_.length / pitch))
        for i in range(n):
            q = ring_.interpolate(i * ring_.length / n)
            out.append(M.sphere(r, 10).translate([q.x, q.y, z]))
    return out


def _starburst(n, outer, outer_colors, center, inner=None, inner_colors=('white',),
               plate_t=0.95, step=0.7, rim=0.7, gap=0.45, rot0=90.0):
    """(metal, seats) of a marquise starburst at the origin. inner=None gives one tier."""
    cd, cc = center
    c_out = sg.Point(0, 0).buffer(cd / 2, 48)
    seats, inner_p, outer_p = [], [], []
    z1 = plate_t
    z2 = plate_t + (step if inner else 0.0)
    seats.append(dict(kind='prong6' if cd >= 3 else 'prong4', d=cd,
                      pos=(0, 0, z2 + fz(cd) + 0.35), color=cc))
    if inner:
        il, iw = inner
        for i in range(n):
            a = rot0 + 360.0 * (i + 0.5) / n
            x, y, p = _slide('marquise', il, iw, a, a, [c_out], gap=gap)
            inner_p.append(p)
            seats.append(dict(kind='prong', shape='marquise', d=(il, iw), pos=(x, y, z2 + fz(iw)), rot=a,
                              color=inner_colors[i % len(inner_colors)]))
    ol, ow = outer
    for i in range(n):
        a = rot0 + 360.0 * i / n
        x, y, p = _slide('marquise', ol, ow, a, a, [c_out] + inner_p, gap=gap)
        outer_p.append(p)
        seats.append(dict(kind='prong', shape='marquise', d=(ol, ow), pos=(x, y, z1 + fz(ow)), rot=a,
                          color=outer_colors[i % len(outer_colors)]))
    base = so.unary_union([o.buffer(rim) for o in [c_out] + inner_p + outer_p]).buffer(0.5).buffer(-0.5)
    metal = [plate(base, plate_t, refine=None)]
    if inner:
        top = so.unary_union([o.buffer(rim * 1.1) for o in [c_out] + inner_p]).buffer(0.4).buffer(-0.4)
        top = top.difference(so.unary_union(outer_p).buffer(0.35)).buffer(-0.2).buffer(0.2)
        metal.append(plate(top, step + 0.15, refine=None).translate([0, 0, plate_t - 0.15]))
    metal += _milgrain(base.buffer(-0.15), plate_t - 0.05)
    metal.append(M.cylinder(0.9, cd * 0.4 + 0.5, cd * 0.35, 32).translate([0, 0, z2 - 0.1]))
    return union(metal), seats


def _spin(cols, k):
    k %= len(cols)
    return list(cols[k:]) + list(cols[:k])


def star(L, size='M', x=0.0, y=0.0, rot=0.0, center=None, k=0, z=0.0):
    """Place one starburst of the scale ladder. k rotates the rainbow so neighbours differ."""
    if size == 'XL':
        m, s = _starburst(6, (6, 3), _spin(RAINBOW, k), center or (3.5, 'aqua'), inner=(4, 2))
    elif size == 'L':
        m, s = _starburst(5, (5, 2.5), _spin(RAINBOW[:5], k), center or (3.0, 'aqua'), inner=(4, 2))
    elif size == 'M':
        m, s = _starburst(5, (4, 2), _spin(RAINBOW[:5], k), center or (2.5, 'white'), rim=0.6)
    else:
        m, s = _starburst(4, (4, 2), _spin(['pink', 'yellow', 'aqua', 'lavender'], k),
                          center or (2.0, 'white'), rim=0.55, rot0=0.0)
    L.put(m, s, x=x, y=y, z=z, rot=rot)


def dot(L, x, y, d=2.0, color='white', plate_t=0.95):
    """A milgrain-ringed round accent (bead set under 2.3 mm)."""
    disc = sg.Point(0, 0).buffer(d / 2 + 0.75, 32)
    m = union([plate(disc, plate_t, refine=None)] + _milgrain(disc.buffer(-0.15), plate_t - 0.05, 0.35, 0.95))
    L.put(m, [dict(kind='bezel', d=d, pos=(0, 0, plate_t + 0.43 * d + 0.45), color=color)], x=x, y=y)


def marq(L, x, y, rot=0.0, color='pink', size=(4, 2), plate_t=0.95):
    """A single marquise on a milgrain plate (eternity / bar links)."""
    o = fancy_outline('marquise', *size).buffer(0.6)
    m = union([plate(o, plate_t, refine=None)] + _milgrain(o.buffer(-0.15), plate_t - 0.05, 0.35, 0.95))
    L.put(m, [dict(kind='prong', shape='marquise', d=size, pos=(0, 0, plate_t + fz(size[1])), rot=0, color=color)],
          x=x, y=y, rot=rot)


# ------------------------------------------------------------------ rings (6)

@set_piece('s14-ring-statement', 'Rainbow Starburst Statement Ring', 'ring', SET,
           'A two-tier starburst: six rainbow 6x3 marquises below, six white 4x2 marquises raised between them, '
           'around a 3.5 mm aqua centre, on a milgrain plate.')
def build_s14_ring_statement(size=6.0):
    return ring('s14-ring-statement', lambda L: star(L, 'XL'), size, 'taper', w_top=3.2, t_top=1.8)


@set_piece('s14-ring-toi-et-moi', 'Rainbow Starburst Toi et Moi', 'ring', SET,
           'Two starbursts side by side on a diagonal: a two-tier aqua-centred star and a smaller pink-centred one.')
def build_s14_ring_toi_et_moi(size=6.0):
    def lay(L):
        star(L, 'L', -3.6, 1.2, 0)
        star(L, 'M', 5.0, -1.8, 18, center=(2.5, 'pink'), k=2)
    return ring('s14-ring-toi-et-moi', lay, size, 'split', gap_top=4.0)


@set_piece('s14-ring-eternity', 'Rainbow Marquise Eternity', 'ring', SET,
           'Rainbow 4x2 marquises laid along the band, a white 1.8 mm round between each, all the way round.')
def build_s14_ring_eternity(size=6.0):
    def lay(L):
        R = us_size_to_inner_d(size) / 2 + 1.5 - 0.35
        C = 2 * math.pi * R
        n = int(C // 7.2)
        pitch = C / n
        for i in range(n):
            x = (i * pitch + math.pi * R) % C - math.pi * R
            marq(L, x, 0, 0, RAINBOW[i % 6])
            xd = (i * pitch + pitch / 2 + math.pi * R) % C - math.pi * R
            dot(L, xd, 0, 1.8)
    return ring('s14-ring-eternity', lay, size, 'slim', w_bot=2.0, w_top=2.0, t_bot=1.5, t_top=1.5)


@set_piece('s14-ring-stacker', 'Rainbow Starburst Stacker', 'ring', SET,
           'Dainty band with one little four-point marquise star and a white round each side.')
def build_s14_ring_stacker(size=6.0):
    def lay(L):
        star(L, 'S')
        dot(L, 5.4, 0, 1.5); dot(L, -5.4, 0, 1.5)
    return ring('s14-ring-stacker', lay, size, 'slim', w_bot=1.6, w_top=1.8, t_bot=1.4, t_top=1.5)


@set_piece('s14-ring-bypass', 'Rainbow Starburst Bypass Ring', 'ring', SET,
           'Open bypass wire ending in a two-tier starburst and a smaller lavender-centred star.')
def build_s14_ring_bypass(size=6.0):
    def end_a():
        L = Layout(); star(L, 'L', center=(3.0, 'pink')); return union(L.parts), L.seats
    def end_b():
        L = Layout(); star(L, 'M', center=(2.5, 'lavender'), k=3); return union(L.parts), L.seats
    return bypass('s14-ring-bypass', size, end_a, end_b, leaves=False, color='white', y_sep=3.6)


@set_piece('s14-ring-garland', 'Rainbow Starburst Garland Band', 'ring', SET,
           'Half band of five graduated stars, little to large to little, with white rounds between.')
def build_s14_ring_garland(size=6.0):
    def lay(L):
        for i, (s, x) in enumerate([('S', -11.6), ('M', -6.4), ('M', 0), ('M', 6.4), ('S', 11.6)]):
            c = (2.5, 'aqua') if x == 0 else None
            star(L, s, x, 0, 0, center=c, k=i)
    return ring('s14-ring-garland', lay, size, 'slim', w_top=2.2)


# ------------------------------------------------------------------ bracelets (3)

@set_piece('s14-cuff', 'Rainbow Starburst Cuff', 'bracelet', SET,
           'Cuff with a graduated row of starbursts, a two-tier star in the middle.')
def build_s14_cuff(size=None):
    def lay(L):
        for i, (s, x) in enumerate([('S', -27), ('M', -20), ('L', -10.5), ('XL', 1.0), ('L', 12.5), ('M', 22), ('S', 29)]):
            star(L, s, x, 0, 0, k=i)
    return cuff('s14-cuff', lay, w=4.0, t=1.7)


@set_piece('s14-bangle', 'Rainbow Starburst Bangle', 'bracelet', SET,
           'Slim closed bangle with eight five-point marquise stars spaced round it.')
def build_s14_bangle(size=None):
    def lay(L):
        R = SIZES['bangle_inner_d'] / 2 + 1.6 - 0.35
        for i in range(8):
            x = (i * 2 * math.pi * R / 8 + math.pi * R) % (2 * math.pi * R) - math.pi * R
            star(L, 'M', x, 0, 0, center=(2.5, ['aqua', 'pink', 'lavender', 'white'][i % 4]), k=i)
    return bangle('s14-bangle', lay, w=2.6, t=1.6)


@set_piece('s14-chain-bracelet', 'Rainbow Starburst Chain Bracelet', 'bracelet', SET,
           'Fine chain bracelet with a single starburst station (one casting on a 7 in chain).',
           bom=BOM['chain_bracelet'])
def build_s14_chain_bracelet(size=None):
    return station('s14-chain-bracelet', 'bracelet', lambda L: star(L, 'M', center=(2.5, 'aqua')))


# ------------------------------------------------------------------ necklaces (2)

@set_piece('s14-pendant', 'Rainbow Starburst Pendant', 'necklace', SET,
           'The two-tier rainbow starburst as a pendant, on an 18 in chain.', bom=BOM['necklace18'])
def build_s14_pendant(size=None):
    return pendant('s14-pendant', lambda L: star(L, 'XL'))


@set_piece('s14-station-necklace', 'Rainbow Starburst Station Necklace', 'necklace', SET,
           'A bar of three stars, two-tier in the middle, on a 16 in chain (stations at each end).',
           bom=BOM['necklace16'])
def build_s14_station_necklace(size=None):
    def lay(L):
        star(L, 'M', -9.6, 0, 0, center=(2.5, 'pink'), k=1)
        star(L, 'L', 0, 0, 0)
        star(L, 'M', 9.6, 0, 0, center=(2.5, 'lavender'), k=3)
    return station('s14-station-necklace', 'necklace', lay)


# ------------------------------------------------------------------ earrings (2 pairs)

@set_piece('s14-studs', 'Rainbow Starburst Studs', 'earrings', SET,
           'Five-point marquise star studs (pair) with aqua centres.', bom=BOM['stud'], qty=2)
def build_s14_studs(size=None):
    return earring('s14-studs', lambda L: star(L, 'M', center=(2.5, 'aqua')), 'stud')


@set_piece('s14-drops', 'Rainbow Starburst Drops', 'earrings', SET,
           'A little star over a two-tier starburst (pair), on ear wires.', bom=BOM['drop'], qty=2)
def build_s14_drops(size=None):
    def lay(L):
        star(L, 'L', 0, 0)
        star(L, 'S', 0, 9.4, 45, center=(2.0, 'aqua'))
    return earring('s14-drops', lay, 'drop')


# ------------------------------------------------------------------ anklet + tiara

@set_piece('s14-anklet', 'Rainbow Starburst Anklet', 'anklet', SET,
           'Anklet chain with a station of two little marquise stars (9 in chain for a 7.5 in ankle).',
           bom=BOM['anklet'])
def build_s14_anklet(size=None):
    return station('s14-anklet', 'anklet', lambda L: (star(L, 'S', -4.0, 0, 0, k=0), star(L, 'S', 4.0, 0, 45, k=2)))


@set_piece('s14-tiara', 'Rainbow Starburst Tiara', 'tiara', SET,
           'A rising arc of rainbow starbursts, two-tier stars at the centre, for a stock tiara band.',
           bom=BOM['tiara'])
def build_s14_tiara(size=None):
    def lay(L):
        for i, x in enumerate(range(-56, 57, 14)):
            ax = abs(x)
            s = 'XL' if ax == 0 else 'L' if ax <= 14 else 'M' if ax <= 42 else 'S'
            h = {'XL': 13.0, 'L': 10.0, 'M': 7.0, 'S': 5.2}[s] + (4 - ax / 14.0 if ax < 42 else 0)
            star(L, s, x, h, 0, k=i)
            L.put(capsule_chain([[x, 0.8, 0.5], [x, max(1.0, h - 2.5), 0.5]], 0.6, 10))
        for x in range(-49, 50, 14):
            ax = abs(x)
            h = 4.0 + (2.2 if ax < 30 else 0)
            dot(L, x, h, 2.0 if ax < 30 else 1.8, 'white')
            L.put(capsule_chain([[x, 0.8, 0.5], [x, h - 1.2, 0.5]], 0.55, 10))
    return tiara('s14-tiara', lay)
