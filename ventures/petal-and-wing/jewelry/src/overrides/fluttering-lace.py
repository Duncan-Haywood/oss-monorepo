from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a06lib_" + _os.path.basename(__file__)[:-3], _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a06_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('fluttering-lace', 'Fluttering Lace', 'ring',
        'Open filigree wings with a beaded (milgrain) edge, lifted mid-flutter; mint and aqua stones in the wings, '
        'three graduated white stones down the body, on a twisted rope shank.')
def build_fluttering_lace(size=6.0):
    p = new_ring('fluttering-lace', size, 'rope')
    b, s, _ = A.a06_butterfly(15, 'classic', 1.0, stones=[('up', 0.58, 2.0, 'mint'), ('lo', 0.48, 1.5, 'aqua')],
                              body=[(1.1, 2.0, 'white'), (-0.9, 1.8, 'white'), (-2.6, 1.5, 'white')],
                              rim=0.9, milgrain=True)
    L = Layout()
    L.put(b, s)
    L.apply(p, chain(lift(16), Wrap(p.Rtop - 0.35)))
    return p
