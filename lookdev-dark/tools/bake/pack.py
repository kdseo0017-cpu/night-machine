#!/usr/bin/env python3
"""Packs a raw relief of sheet.cpp into three small grey pictures (AVIF, full range) and an index the page can read.
Each number is a picture of its own: no colour conversion ever touches it.
  usage: pack.py <in.bin> <name> [--q=70] [--soft=1.2]      writes ../../baked/<name>-0..2.avif and <name>.json
  0 relief  v / height * 0.5 + 0.5          1, 2 slope along, across: sign(v) sqrt(|v| / slope) * 0.5 + 0.5
"""
import io, json, os, sys
import numpy as np
from PIL import Image
src, name = [a for a in sys.argv[1:] if not a.startswith('--')]
q = int(next((a[4:] for a in sys.argv if a.startswith('--q=')), 70))
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'baked'); os.makedirs(out, exist_ok=True)
f = open(src, 'rb'); w, h = (int(v) for v in np.fromfile(f, np.int32, 2)); px = float(np.fromfile(f, np.float32, 1)[0])
a = np.fromfile(f, np.float32).reshape(h, w, 3)
soft = float(next((v[7:] for v in sys.argv if v.startswith('--soft=')), 0))
if soft: # the links of the cloth leave a fine weave in the taut parts: take it out, and work the slopes out again
    k = np.exp(-0.5 * (np.arange(-4, 5) / soft) ** 2); k /= k.sum(); r = a[..., 0]
    along = lambda m, ax, wrap: sum(c * (np.roll(m, i, ax) if wrap else np.take(m, np.clip(np.arange(m.shape[ax]) + i, 0, m.shape[ax] - 1), ax)) for i, c in zip(range(-4, 5), k))
    both = name == 'lie'; r = along(along(r, 1, True), 0, both); a[..., 0] = r
    a[..., 1] = (np.roll(r, -1, 1) - np.roll(r, 1, 1)) * px / 2
    a[..., 2] = (np.roll(r, -1, 0) - np.roll(r, 1, 0)) * px / 2 if both else np.gradient(r, 1 / px, axis=0)
height = float(np.percentile(np.abs(a[..., 0]), 99.8)); slope = float(np.percentile(np.abs(a[..., 1:]), 99.0))
total = 0
for i in range(3):
    v = np.clip(a[..., i] / (height if i == 0 else slope), -1, 1)
    if i: v = np.sign(v) * np.sqrt(np.abs(v))
    im = Image.fromarray(np.round((v * 0.5 + 0.5) * 255).astype(np.uint8), 'L'); b = io.BytesIO()
    im.save(b, 'AVIF', quality=q, range='full', subsampling='4:0:0', speed=3)
    open(os.path.join(out, f'{name}-{i}.avif'), 'wb').write(b.getvalue()); total += len(b.getvalue())
json.dump({'w': w, 'h': h, 'px': px, 'height': round(height, 4), 'slope': round(slope, 4)}, open(os.path.join(out, name + '.json'), 'w'))
print(f'{name}: {w} x {h}, height {height:.3f}, slope {slope:.2f}, {total / 1024:.0f} KB')
