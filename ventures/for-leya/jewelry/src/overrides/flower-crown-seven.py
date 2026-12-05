"""a11 refine: Flower Crown (Seven) -- a wider garland of seven two-layer blossoms with prong-set pastel centres, graduated from
the middle, leaves tucked between them pointing along the finger, all riding on a fine vine wire."""
from designs import *
import math


def a11_garland(name, size, n, pitch, sizes, Ls, colors, shank='slim', sk=None, arch=0.22):
    p = new_ring(name, size, shank, **(sk or {}))
    L = Layout()
    mid = n // 2
    xs = [(i - (n - 1) / 2) * pitch for i in range(n)]
    ys = [0.35 - arch * abs(i - mid) ** 1.6 for i in range(n)]
    for i in range(n):
        k = abs(i - mid)
        d, Lp = sizes[min(k, len(sizes) - 1)], Ls[min(k, len(Ls) - 1)]
        b, bs = blossom(d, 'prong4', colors[k % len(colors)], 5, Lp, Lp * 0.95, ROUND, 12, layers2=True)
        L.put(b, bs, x=xs[i], y=ys[i], rot=i * 37)
    for i in range(n - 1):
        xm = (xs[i] + xs[i + 1]) / 2
        ym = (ys[i] + ys[i + 1]) / 2
        sgn = 1 if i % 2 == 0 else -1
        L.put(leaf(2.9, 1.9, tilt=6), x=xm, y=ym + sgn * 0.9, rot=sgn * (90 - (40 if xm > 0 else -40)), z=-0.1)
    vine = [[x, 0.35 - arch * abs(x / pitch) ** 1.6 + 0.35 * math.sin(x * 1.3), 0.45]
            for x in np.linspace(xs[0] - 1.2, xs[-1] + 1.2, 40)]
    L.put(capsule_chain(vine, 0.45, 10))
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p


@design('flower-crown-seven', 'Flower Crown (Seven)', blurb='Wider garland of seven little two-layer blossoms '
        'graduating from the centre, aqua, white and mint stones, leaves tucked between.')
def build_flower_crown_seven(size=6.0):
    return a11_garland('flower-crown-seven', size, 7, 3.9, [2.5, 2.0, 1.8, 1.5], [2.9, 2.5, 2.25, 2.0],
                       ['aqua', 'white', 'mint', 'aqua'], arch=0.12)
