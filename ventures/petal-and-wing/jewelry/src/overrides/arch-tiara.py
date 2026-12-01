"""a10 refine: five gothic arch points stepping up to a 3 mm aqua centre, white/aqua stones on padded tips, open slots."""
from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("_a10_tiara", _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a10_tiara.py"))
T = _iu.module_from_spec(_s); _s.loader.exec_module(T)


@design('arch-tiara', 'Arched Tiara', blurb='Five open gothic-arch points graduating to a 3 mm aqua centre, white and aqua stones on every tip, beaded rail.')
def build_arch_tiara(size=6.0):
    return T.tiara('arch-tiara', size, 17.0,
                   [(4.2, 1.8, 'white'), (5.2, 2.0, 'aqua'), (6.4, 3.0, 'aqua'), (5.2, 2.0, 'aqua'), (4.2, 1.8, 'white')],
                   'arches', spread=0.47, power=0.55)
