from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a18lib_" + _os.path.basename(__file__)[:-3], _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a18_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('scattered-stardust', 'Scattered Stardust', 'ring',
        'Thirteen white rounds (1.5-4 mm) packed in a loose cloud at staggered heights, every stone clear of its '
        'neighbours, on an organic milgrain-edged plate over a slim band.')
def build_scattered_stardust(size=6.0):
    p = new_ring('scattered-stardust', size, 'slim')
    L = Layout()
    A.stardust(L, blob(15, 8, 3), [4, 3, 3, 2.5, 2.5, 2, 2, 2, 1.8, 1.8, 1.5, 1.5, 1.5], ['white'], 7)
    L.apply(p, Wrap(p.Rtop - 0.35))
    return p
