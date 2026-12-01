from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a06lib_" + _os.path.basename(__file__)[:-3], _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a06_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('round-lace-butterfly', 'Petite Round Lace Butterfly', 'ring',
        'Small round-winged butterfly in open scrolling filigree, a blush stone ringed in metal in each wing, '
        'a pink stone on the body; low and light for everyday wear.')
def build_round_lace_butterfly(size=6.0):
    p = new_ring('round-lace-butterfly', size, 'slim')
    b, s, _ = A.a06_butterfly(13, 'round', 1.0, stones=[('up', 0.55, 1.8, 'blush'), ('lo', 0.5, 1.5, 'pink')],
                              body=[(0.95, 1.8, 'pink')], rays_up=(0.0,), rays_lo=(0.0,))
    L = Layout()
    L.put(b, s)
    L.apply(p, chain(lift(6), Wrap(p.Rtop - 0.35)))
    return p
