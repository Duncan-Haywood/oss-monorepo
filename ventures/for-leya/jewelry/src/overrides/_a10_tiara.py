"""a10 helper (registers nothing): princess tiara plate with stone pads on every point."""
from designs import *
import math
import numpy as np


def _spire(c, hw, y0, y1, power, convex=False):
    v = np.linspace(0, 1, 60)
    if convex:
        half = hw * (1 - v ** 2.2) ** 0.6
    else:
        half = hw * (1 - v) ** power
    right = [(c + h, y0 + vv * (y1 - y0)) for vv, h in zip(v, half)]
    left = [(c - h, y0 + vv * (y1 - y0)) for vv, h in zip(v[::-1], half[::-1])]
    return sg.Polygon(right + left).buffer(0)


def tiara_2d(width, peaks, style='hearts', base_h=1.6, spread=0.55, valley=None, power=2.0, swag=False):
    n = len(peaks)
    sp = width / n
    shapes = [sg.box(-width / 2, 0, width / 2, base_h)]
    holes, seats, pads, swags = [], [], [], []
    tips = []
    for i, (h, st, col) in enumerate(peaks):
        c = (i - (n - 1) / 2) * sp
        tip_y = base_h + h
        if style == 'heartframes':
            pr_ = (st[1] / 2 + 0.7) if isinstance(st, tuple) else st / 2 + 0.6
            tip_y = base_h - 0.5 + 0.53 * h + 0.24 * h + pr_ * 0.75
        if isinstance(st, tuple):
            sh, sz = st
            outline = sa.translate(sa.rotate(fancy_outline(sh, sz, sz), -90, origin=(0, 0)), c, tip_y)
            pad = outline.buffer(0.7)
            zg = 1.0 + 0.43 * sz - 0.65
            seats.append(dict(kind='bezel', shape=sh, d=(sz, sz), pos=(c, tip_y, zg), rot=-90, color=col))
            pad_r = sz / 2 + 0.7
        else:
            sz = st
            kind = 'bezel'  # 0.6 mm wall (library 'cup' is 0.5)
            pad_r = sz / 2 + 0.75
            pad = sg.Point(c, tip_y).buffer(pad_r, 40)
            zg = 1.0 + 0.43 * sz - 0.55
            seats.append(dict(kind=kind, d=sz, pos=(c, tip_y, zg), color=col, bead='dome_gran' if sz >= 2 else None))
        pads.append(pad)
        tips.append((c, tip_y, pad_r))
        if style == 'heartframes':
            # open heart frame standing point-down on the rail; the stone sits in the notch of its lobes
            hs = h  # here h = heart frame width
            cy = base_h - 0.5 + 0.53 * hs
            hf = sa.translate(heart(hs), c, cy)
            win = hf.buffer(-0.9)
            shapes.append(hf)
            holes.append(win.difference(pad.buffer(0.85)) if False else win)
        elif style == 'hearts':
            hw = sp * spread
            pk = _spire(c, hw, base_h - 0.3, tip_y, power)
            shapes.append(pk)
            # heart piercing low in the point, sized to keep >= 0.85 mm rim
            best = None
            for hs in np.arange(3.2, 0.9, -0.1):
                for yc in np.arange(base_h + 0.2, tip_y - pad_r - 0.5, 0.1):
                    hh = sa.translate(heart(hs), c, yc)
                    if (pk.union(sg.box(-99, 0, 99, base_h))).buffer(-0.85).contains(hh) and \
                            hh.distance(pad) >= 0.85:
                        best = hh
                        break
                if best is not None:
                    break
            if best is not None:
                holes.append(best)
        else:  # open arch windows
            hw = sp * spread
            outer = _spire(c, hw, base_h - 0.3, tip_y - 0.2, power)
            shapes.append(outer)
            win = outer.buffer(-0.85).difference(pad.buffer(0.85)).intersection(sg.box(-99, base_h + 0.4, 99, 99))
            if not win.is_empty:
                holes.append(win)
    if valley:  # small stones sitting in the V between points
        vd, vcol, vy = valley
        for i in range(n - 1):
            c = (i + 0.5 - (n - 1) / 2) * sp
            pads.append(sg.Point(c, base_h + vy).buffer(vd / 2 + 0.6, 32))
            seats.append(dict(kind='cup', d=vd, pos=(c, base_h + vy, 1.0 + 0.43 * vd - 0.55), color=vcol))
    if swag:
        # swag wires between neighbouring pads (lace + strength)
        for (x0, y0, r0), (x1, y1, r1) in zip(tips[:-1], tips[1:]):
            pa = (x0 + r0 * 0.75, y0 - r0 * 0.66)
            pb = (x1 - r1 * 0.75, y1 - r1 * 0.66)
            mid = ((pa[0] + pb[0]) / 2, min(pa[1], pb[1]) - 0.9)
            pts = [((1 - t) ** 2 * pa[0] + 2 * (1 - t) * t * mid[0] + t * t * pb[0],
                    (1 - t) ** 2 * pa[1] + 2 * (1 - t) * t * mid[1] + t * t * pb[1]) for t in np.linspace(0, 1, 20)]
            swags.append(sg.LineString(pts).buffer(0.45))
    outline = so.unary_union(shapes + pads + swags)
    if holes:
        outline = outline.difference(so.unary_union(holes))
    # close sub-0.8 mm slots, then open away sub-0.8 mm bars
    plate2d = outline.buffer(0.4).buffer(-0.4).buffer(-0.4).buffer(0.4)
    return plate2d, seats


def tiara(name, size, width, peaks, style='hearts', y_tilt=0.3, shank_kw=None, base_h=1.6, spread=0.55, dy=-1.3,
          valley=None, power=2.0, swag=False):
    p = new_ring(name, size, 'slim', **(shank_kw or dict(w_top=2.6, t_top=1.7)))
    plate2d, seats = tiara_2d(width, peaks, style, base_h, spread, valley, power, swag)
    m = plate(plate2d, 1.0, refine=None)
    beads = [M.sphere(0.5, 14).translate([x, 0.6, 1.0]) for x in np.arange(-width / 2 + 0.7, width / 2 - 0.4, 1.2)]
    m = union([m] + beads)
    L = Layout().put(m.translate([0, dy, 0]), [dict(s, pos=(s['pos'][0], s['pos'][1] + dy, s['pos'][2])) for s in seats])
    L.apply(p, chain(lift(y_tilt=y_tilt), Wrap(p.Rtop - 0.3)))
    return p
