from designs import *
import math
import numpy as np
import shapely.geometry as sg
import shapely.affinity as sa
import shapely.ops as so


@design('tiara-cuff', 'Tiara Cuff', 'bracelet',
        'Cuff whose top is a little tiara: seven graduated peaks pierced with hearts, a pink heart stone crowning '
        'the centre, round stones on every tip and along the brow band.')
def build_tiara_cuff(size=None):
    T = 1.4
    p = new_cuff('tiara-cuff', w=4.0, t=T, taper=0.2)
    width, n_peaks, height = 46.0, 7, 8.0
    pitch = width / n_peaks
    hw = pitch * 0.62
    xs = np.linspace(-width / 2 - 1.5, width / 2 + 1.5, 900)
    base_top = 2.0
    peaks = np.zeros_like(xs)
    tips = []
    mid = (n_peaks - 1) / 2
    for i in range(n_peaks):
        c = (i - mid) * pitch
        k = abs(i - mid) / mid
        hgt = height * (1.0 - 0.55 * k)
        peaks = np.maximum(peaks, hgt * np.clip(1 - np.abs(xs - c) / hw, 0, 1) ** 1.6)
        tips.append((c, hgt, i == mid))
    # brow band with soft ends, from y=-2 (lower edge) to base_top + peaks
    taper_end = np.clip((width / 2 + 1.5 - np.abs(xs)) / 3.0, 0, 1) ** 0.5
    top = base_top + peaks
    bot = -2.0 + 0 * xs
    poly = sg.Polygon(list(zip(xs, top)) + list(zip(xs[::-1], bot[::-1]))).buffer(0)
    bosses, seats = [], []
    for c, hgt, centre in tips:
        ty = base_top + hgt
        if centre:
            r = 3.1
            cy = ty - 0.3
            bosses.append(sg.Point(c, cy).buffer(r, 48))
            seats.append(dict(kind='prong', shape='heart', d=(5, 5), pos=(c, cy, T + fz(5) + 0.3), rot=-90, color='pink'))
        else:
            d = 2.0 if hgt > 5.5 else 1.8
            r = d / 2 + 0.75
            cy = ty - 0.2
            bosses.append(sg.Point(c, cy).buffer(r, 32))
            seats.append(dict(kind='cup', d=d, pos=(c, cy, T + 0.4), color='white'))
    outline = so.unary_union([poly] + bosses).buffer(0.5).buffer(-0.5)
    outline = outline.buffer(-0.3).buffer(0.3)  # soften points
    # pierced hearts in each peak (sized so the bars stay >= 0.9 mm)
    holes = []
    for c, hgt, centre in tips:
        for s in np.arange(3.2, 1.3, -0.2):
            yc = base_top + 0.8 + s * 0.45
            h = sa.translate(sa.rotate(heart(s), 180, origin=(0, 0)), c, yc)
            if outline.buffer(-0.95).contains(h) and all(h.distance(b) > 0.9 for b in bosses):
                holes.append(h)
                break
    # brow band: little round stones between the peaks, tiny piercings beside them
    for i in range(n_peaks - 1):
        c = (i - mid + 0.5) * pitch
        seats.append(dict(kind='cup', d=1.5, pos=(c, 0.2, T + 0.35), color='blush'))
    for i in range(n_peaks):
        c = (i - mid) * pitch
        holes.append(sg.Point(c, -0.6, ).buffer(0.45, 12))
    shp = outline.difference(so.unary_union(holes)).buffer(0.05).buffer(-0.05)
    L = Layout().put(plate(shp, T, refine=None), seats)
    L.apply(p, cuff_wrap(p, 0.35))
    return p
