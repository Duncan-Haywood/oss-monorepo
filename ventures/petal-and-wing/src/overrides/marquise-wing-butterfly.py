from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a18lib_" + _os.path.basename(__file__)[:-3], _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a18_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('marquise-wing-butterfly', 'Marquise-wing Butterfly', 'ring', 'Slender marquise wings in pink (8x4) and peach (5x2.5), white marquise body, milgrain-edged wing plate on a split shank.')
def build_marquise_wing_butterfly(size=6.0):
    p = new_ring('marquise-wing-butterfly', size, 'split', **(dict(gap_top=3.5) or {}))
    L = Layout()
    A.jewel_butterfly(L, ('marquise', 8, 4), ('marquise', 5, 2.5), ('pink', 'peach'), body=('marquise', 6, 3, 'white'), accent=(1.5, 'white'))
    L.apply(p, chain(lift(4), Wrap(p.Rtop - 0.35)))
    return p
