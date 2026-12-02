from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("a18lib_" + _os.path.basename(__file__)[:-3], _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a18_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('aqua-marquise-starflower', 'Aqua Marquise Starflower', 'ring',
        'Six marquise petals (5x2.5) alternating aqua and white around a raised 3 mm aqua centre, six 1.8 mm white '
        'sparkles between the petals, cupped on a milgrain-edged flower plate over a rope shank.')
def build_aqua_marquise_starflower(size=6.0):
    p = new_ring('aqua-marquise-starflower', size, 'rope')
    L = Layout()
    A.star_flower(L, 6, ('marquise', 5, 2.5), ('aqua', 'white'), (3.0, 'aqua'), (1.8, 'white'))
    L.apply(p, chain(A.radial_cup(0.12), Wrap(p.Rtop - 0.35)))
    return p
