"""a11 refine: Fleur Tiara -- five crown points pierced with lily petals; the centre point carries a
lavender pear (6x4) pointing up, the side points prong-set rounds in graduated pink/lavender, a beaded
rail along the base and a small heart piercing under the centre stone."""
from designs import *
import math


def a11_fleur_tiara(name, size, color_c='lavender', side_cols=('pink', 'lavender'), height=6.0, width=15.0, n=5):
    p = new_ring(name, size, 'slim', w_top=2.4)
    xs = np.linspace(-width / 2, width / 2, 400)
    peaks = np.zeros_like(xs)
    hs, cs = [], []
    for i in range(n):
        c = (i - (n - 1) / 2) * width / n
        k = abs(i - (n - 1) / 2) / ((n - 1) / 2)
        hgt = height * (1.0 - 0.42 * k)
        hs.append(hgt); cs.append(c)
        peaks = np.maximum(peaks, hgt * np.clip(1 - np.abs(xs - c) / (width / n * 0.64), 0, 1) ** 1.3)
    top = 1.6 + peaks
    outline = sg.Polygon(list(zip(xs, top)) + [(width / 2, 0), (-width / 2, 0)]).buffer(0.45).buffer(-0.45)
    outline = outline.intersection(sg.box(-width / 2 - 1, -0.2, width / 2 + 1, height + 3))
    holes, seats, pads = [], [], []
    pt = 1.0
    for i, (c, hgt) in enumerate(zip(cs, hs)):
        centre = i == n // 2
        # pierced lily petals splaying from the base of each point
        if not centre:
            # one upright lily-petal piercing under each side stone
            holes.append(sa.translate(sa.rotate(petal_outline(hgt * 0.36, 1.2, a=0.6, b=0.9, base=0),
                                                90, origin=(0, 0)), c, 1.45))
        else:
            for sgn in (-1, 1):
                holes.append(sa.translate(sa.rotate(petal_outline(1.9, 1.1, a=0.6, b=0.9, base=0),
                                                    90 + sgn * 38, origin=(0, 0)), c, 1.35))
        if i < n - 1:
            holes.append(sg.Point(c + width / n / 2, 1.45).buffer(0.5, 16))
        if centre:
            d = (6, 4)
            ty = 1.6 + hgt - 2.6
            seats.append(dict(kind='prong', shape='pear', d=d, pos=(c, ty, pt + fz(4)), rot=90, color=color_c))
            pads.append(sa.translate(sa.rotate(sa.scale(fancy_outline('pear', 6, 4), 0.55, 0.55, origin=(0, 0)), 90,
                                               origin=(0, 0)), c, ty).buffer(0.5))
        else:
            k = abs(i - n // 2)
            d = 2.5 if k == 1 else 2.0
            ty = 1.6 + hgt - 1.25
            seats.append(dict(kind='prong4', d=d, pos=(c, ty, pt + fz(d)), color=side_cols[(k - 1) % len(side_cols)]))
            pads.append(sg.Point(c, ty).buffer(0.33 * d + 0.7))
    shape = so.unary_union([outline] + pads).buffer(0.3).buffer(-0.3)
    plate2d = shape.difference(so.unary_union(holes)).buffer(0.05).buffer(-0.05)
    m = plate(plate2d, pt, refine=None)
    beads = [M.sphere(0.5, 12).translate([x, 0.55, pt]) for x in np.arange(-width / 2 + 0.6, width / 2 - 0.3, 1.15)]
    m = union([m] + beads)
    L = Layout().put(m.translate([0, -1.6, 0]), [dict(s, pos=(s['pos'][0], s['pos'][1] - 1.6, s['pos'][2])) for s in seats])
    L.apply(p, chain(lift(y_tilt=0.14), Wrap(p.Rtop - 0.3)))
    return p


@design('fleur-tiara', 'Fleur Tiara', blurb='Five lily-pierced crown points: a lavender pear (6x4) on the centre '
        'point, prong-set pink and lavender rounds on the others, beaded base rail.')
def build_fleur_tiara(size=6.0):
    return a11_fleur_tiara('fleur-tiara', size)
