#!/usr/bin/env python3
"""Packs a raw relief of sheet.cpp into three small grey pictures (AVIF, full range) and an index the page can read.
Each number is a picture of its own: no colour conversion ever touches it.
  usage: pack.py <in.bin> <name> [--q=70]      writes ../../baked/<name>-0..2.avif and <name>.json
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
