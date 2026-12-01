from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a06lib_" + _os.path.basename(__file__)[:-3], _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a06_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('butterfly-garden', 'Butterfly Garden', 'ring',
        'Small filigree butterfly with pink and lavender stones, flanked by two stone-centred blossoms, '
        'each trailed by two white dewdrop stones along a woven vine band.')
def build_butterfly_garden(size=6.0):
    p = new_ring('butterfly-garden', size, 'vine')
    b, s, _ = A.a06_butterfly(13.5, 'classic', 1.0, rays_lo=(0.0,), stones=[('up', 0.56, 1.8, 'pink'), ('lo', 0.48, 1.5, 'lavender')],
                              body=[(0.95, 1.8, 'white')])
    L = Layout()
    for sgn in (-1, 1):
        f, fs = blossom(2.0, 'bezel', 'blush', 5, 2.5, 2.3, ROUND, 12)
        L.put(f, fs, x=sgn * 8.3, y=-0.6, rot=18 if sgn > 0 else -18)
        for (dx, dy, dd) in ((2.9, 0.9, 1.5), (2.6, -1.4, 1.5)):
            L.put(M.cylinder(0.9, dd / 2 + 0.6, dd / 2 + 0.6, 24), x=sgn * (8.3 + dx), y=-0.6 + dy)
            L.seat('bezel', dd, sgn * (8.3 + dx), -0.6 + dy, 0.95, 'white')
    L.put(b, s)
    L.apply(p, chain(lift(6), Wrap(p.Rtop - 0.35)))
    return p
