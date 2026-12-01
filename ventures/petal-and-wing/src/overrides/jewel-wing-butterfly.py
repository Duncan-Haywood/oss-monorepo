from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a18lib_" + _os.path.basename(__file__)[:-3], _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a18_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('jewel-wing-butterfly', 'Jewel-wing Butterfly', 'ring', 'Butterfly with pink pear upper wings (7x5), lavender pear lower wings (5x3), a white marquise body and white sparkles at the wing notches, on a milgrain-edged wing plate.')
def build_jewel_wing_butterfly(size=6.0):
    p = new_ring('jewel-wing-butterfly', size, 'slim', **(None or {}))
    L = Layout()
    A.jewel_butterfly(L, ('pear', 7, 5), ('pear', 5, 3), ('pink', 'lavender'), body=('marquise', 6, 3, 'white'), accent=(1.8, 'white'))
    L.apply(p, chain(lift(4), Wrap(p.Rtop - 0.35)))
    return p
