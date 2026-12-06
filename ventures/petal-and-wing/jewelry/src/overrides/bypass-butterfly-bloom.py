"""a10 refine: ruffled blossom with a 3 mm pink stone at one end, a stone-wing butterfly (pear 5x3 + marquise 4x2) at the other."""
from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("_a10_lib", _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a10_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('bypass-butterfly-bloom', 'Bypass Butterfly & Bloom', blurb='Bypass ring: a ruffled pink blossom at one end, a butterfly with lavender pear and pink marquise wings at the other.')
def build_bypass_butterfly_bloom(size=6.0):
    p, R, ends = A.bypass_wire('bypass-butterfly-bloom', size, overlap_deg=26, y_sep=4.6)
    L = Layout()
    mf, sf = blossom(3.0, 'prong4', 'pink', 6, 3.5, 3.0, RUFFLE, 12, layers2=True)
    L.put(mf, sf, x=ends[0][0], y=ends[0][1])
    mb, sb = A.mini_stone_butterfly(body=(), gap=1.35)
    L.put(mb, sb, x=ends[1][0] + 1.6, y=ends[1][1] + 0.9, rot=0)
    L.apply(p, Wrap(R))
    return p
