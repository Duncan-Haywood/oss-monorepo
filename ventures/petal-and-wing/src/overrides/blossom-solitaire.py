from designs import *
import math

# a01: blossom solitaire refined. Petals are BENT (thickness-preserving) instead of sheared, so the
# cupped edges keep a full ~1 mm section (the library's shear-cup thins petal rims to knife edges).
# Larger, softly cupped petals with a faint centre crease; a row of graduated pink accents flush-set on each shoulder.


def bent_petal(L, W, t=1.0, shape=None, tilt=12, k_cross=0.2, k_len=0.06, crease=True):
    """flat petal plate, then bent like sheet metal: across (cup, radius 1/k_cross) and lengthwise
    (radius 1/k_len), then tilted. Bending keeps the plate thickness."""
    outline = petal_outline(L, W, **(shape or {}))
    m = plate(outline, t, 0.0, refine=None)
    if crease:
        m = m - capsule_chain([[0.25 * L, 0, t + 0.12], [0.7 * L, 0, t + 0.12]], 0.22, 10)
    m = m.refine_to_length(0.35)
    tr = math.radians(tilt)

    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        # cross bend, stronger toward the tip
        k = k_cross * (0.35 + 0.65 * np.clip(x / L, 0, 1))
        k = np.maximum(k, 1e-4)
        R = 1.0 / k
        th = y / R
        y2 = (R - z) * np.sin(th)
        z2 = R - (R - z) * np.cos(th)
        # lengthwise bend
        if k_len > 1e-4:
            R2 = 1.0 / k_len
            xc = np.clip(x, 0, None)
            ph = xc / R2
            x3 = np.where(x > 0, (R2 - z2) * np.sin(ph), x)
            z3 = np.where(x > 0, R2 - (R2 - z2) * np.cos(ph), z2)
        else:
            x3, z3 = x, z2
        X = x3 * np.cos(tr) - z3 * np.sin(tr)
        Z = x3 * np.sin(tr) + z3 * np.cos(tr)
        return np.stack([X, y2, Z], 1)
    return m.warp_batch(f)


@design('blossom-solitaire', 'Blossom Solitaire', 'ring',
        'Five softly cupped petals holding a 5 mm round in a six-prong head, graduated pink accents on the shoulders.')
def build_blossom_solitaire(size=6.0):
    p = new_ring('blossom-solitaire', size, 'taper', w_top=3.2)
    d = 5.0
    parts = []
    pet = bent_petal(5.3, 4.6, 1.0, dict(a=0.55, b=0.3), tilt=17, k_cross=0.22, k_len=0.1)
    for i in range(5):
        parts.append(pet.rotate([0, 0, 90 + 360.0 * i / 5]))
    zc = 0.43 * d + 0.8
    parts.append(M.cylinder(zc - 1.3, 0.36 * d + 0.4, 0.36 * d + 0.4, 32))
    L = Layout().put(union(parts), [dict(kind='prong6', d=d, pos=(0, 0, zc), color='white')])
    # graduated accents on each shoulder, stepping down the band
    for sgn in (-1, 1):
        prev = None
        for i, (dd, col) in enumerate([(2.0, 'pink'), (1.8, 'blush'), (1.5, 'pink')]):
            x = sgn * (6.6 + i * 2.05)
            r = dd / 2 + 0.85
            blob_ = M.sphere(r, 32).scale([1, 0.92, 0.5]).translate([x, 0, 0.25])
            # smooth lozenge bar: hull of each pad with the next, stone flush-set just below the crown
            L.put(M.batch_hull([blob_, prev]) if prev is not None else blob_)
            prev = blob_
            L.seat('flush', dd, x, 0, 0.25 + 0.5 * r - 0.12, col)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
