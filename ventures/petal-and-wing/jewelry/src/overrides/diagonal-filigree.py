from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a06lib_" + _os.path.basename(__file__)[:-3], _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a06_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('diagonal-filigree', 'Diagonal Filigree Butterfly', 'ring',
        'Round-winged filigree butterfly perched on the diagonal over a twisting ribbon band; pink and lavender '
        'stones in the wings, a white stone on the body.')
def build_diagonal_filigree(size=6.0):
    p = new_ring('diagonal-filigree', size, 'ribbon', twist_turns=1.0)
    b, s, _ = A.a06_butterfly(15, 'round', 1.0, stones=[('up', 0.55, 2.0, 'pink'), ('lo', 0.5, 1.5, 'lavender')],
                              body=[(1.1, 2.0, 'white')])
    L = Layout()
    L.put(b, s, rot=-30)
    L.apply(p, chain(lift(8), Wrap(p.Rtop - 0.35)))
    return p
