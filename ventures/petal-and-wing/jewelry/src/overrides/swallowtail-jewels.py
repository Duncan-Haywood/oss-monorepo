from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a06lib_" + _os.path.basename(__file__)[:-3], _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a06_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('swallowtail-jewels', 'Jewelled Swallowtail', 'ring',
        'Swallowtail butterfly with teardrop tails and open filigree wings; aqua and sapphire stones in the wings, '
        'a white stone on the body, tapered band.')
def build_swallowtail_jewels(size=6.0):
    p = new_ring('swallowtail-jewels', size, 'taper', w_top=3.2)
    b, s, _ = A.a06_butterfly(16, 'swallow2', 1.0, stones=[('up', 0.6, 2.0, 'aqua'), ('lo', 0.45, 1.8, 'sapphire')],
                              body=[(1.2, 2.0, 'white'), (-1.0, 1.5, 'aqua')])
    L = Layout()
    L.put(b, s, y=1.2)
    L.apply(p, chain(lift(8), Wrap(p.Rtop - 0.35)))
    return p
