from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a18lib_" + _os.path.basename(__file__)[:-3], _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a18_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('pastel-wing-butterfly', 'Pastel Wing Butterfly', 'ring', 'Aqua pear upper wings (7x5), mint oval lower wings (5x3), a tapering row of white rounds down the body, milgrain-edged wing plate.')
def build_pastel_wing_butterfly(size=6.0):
    p = new_ring('pastel-wing-butterfly', size, 'taper', **(None or {}))
    L = Layout()
    A.jewel_butterfly(L, ('pear', 7, 5), ('oval', 5, 3), ('aqua', 'mint'), body=('rounds', [2.0, 1.8, 1.5], 'white'), accent=(1.8, 'white'))
    L.apply(p, chain(lift(4), Wrap(p.Rtop - 0.35)))
    return p
