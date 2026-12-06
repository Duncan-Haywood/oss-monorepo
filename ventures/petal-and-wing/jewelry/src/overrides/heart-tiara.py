"""a10 refine: five curved points with stones on padded tips (4 mm pink heart centre), pierced hearts, lace swags."""
from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("_a10_tiara", _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a10_tiara.py"))
T = _iu.module_from_spec(_s); _s.loader.exec_module(T)


@design('heart-tiara', 'Heart Tiara', blurb='Five-point princess tiara: a 4 mm pink heart on the centre point, blush and pink rounds on the others, pierced hearts below.')
def build_heart_tiara(size=6.0):
    return T.tiara('heart-tiara', size, 16.0,
                   [(3.2, 1.5, 'pink'), (4.6, 2.0, 'blush'), (6.4, ('heart', 4), 'pink'), (4.6, 2.0, 'blush'), (3.2, 1.5, 'pink')],
                   'hearts', spread=0.5, power=2.0, swag=True)
