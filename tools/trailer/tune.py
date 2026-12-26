"""Develop a computed frame again with other air or exposure, without computing it: python tune.py folder/0000 air.so out.png exposure=2 haze=.1 par0=.03"""
import re
import sys

import numpy as np

import picture

folder, _, number = sys.argv[1].rpartition('/')
L = picture.gather(folder, int(number))
for a in sys.argv[4:]:
    k, v = a.split('=')
    m = re.match(r'(par|fog)(\d)$', k)
    if m:
        L[m[1]] = L[m[1]].copy()
        L[m[1]][int(m[2])] = float(v)
    elif k == 'glow':
        L['glows'] = L['glows'].copy()
        L['glows'][:, 3:6] *= float(v)
    else:
        L[k] = np.float32(v)
x = picture.compose(L, sys.argv[2], 0, linear=True)
g = x.mean(-1)
print('light at 10, 50, 90, 99 %:', np.percentile(g, [10, 50, 90, 99]).round(4), 'surfaces', np.percentile(L['back'][..., :3].astype(float).mean(-1), [10, 50, 90, 99]).round(4))
picture.save(sys.argv[3], picture.develop(x, float(L['exposure'])))
