"""a08 refine: Daisy Chain Eternity -- two-layer daisies with slender petals and 2 mm yellow centres."""
from designs import *
import math

A08_DAISY = dict(a=0.5, b=0.3)


def a08_daisy(d, color, n=8, L=2.85, W=1.6, rot=0.0):
    layers = [dict(n=n, L=L, W=W, t=1.05, tilt=8, cup=0.18, cross=0.2, shape=A08_DAISY, groove=False, rot=rot),
              dict(n=n, L=L * 0.78, W=W * 0.9, t=1.05, tilt=22, cup=0.2, cross=0.25, shape=A08_DAISY, groove=False,
                   rot=rot + 180.0 / n, z=0.45)]
    return flower3d(layers, dict(d=d, kind='bezel', color=color, z=0.45 + 0.45 + 0.43 * d))


@design('daisy-chain-eternity', 'Daisy Chain Eternity',
        blurb='Nine two-layer, eight-petal daisies all the way round, each with a 2 mm yellow stone heart.')
def build_daisy_chain_eternity(size=6.0):
    p = new_ring('daisy-chain-eternity', size, 'slim', w_bot=2.0, w_top=2.0, t_bot=1.5, t_top=1.5)
    R = p.Rtop - 0.35
    circ = 2 * math.pi * R
    L = Layout()
    n = 9
    for i in range(n):
        m, s = a08_daisy(2.0, 'yellow', rot=7 * i)
        L.put(m, s, x=i * circ / n if i <= n // 2 else i * circ / n - circ)
    L.apply(p, Wrap(R))
    return p
