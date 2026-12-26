"""Packs the looped root of bake-thermite.cpp (form=0) into the small grey files the page carries (src/ui/look/gl/baked.ts, FIRE).

usage: python3 pack-root.py <raw folder> NAME <first of the loop> <end of the loop> <moments of blending> <out folder> [quality]

  0  light from above on white smoke, sqrt     1  coverage     2  fire: log2(1 + 6 v) / log2(1 + 6 * 64)
  3  light of its own root on the smoke, sqrt: it stands low and upwind of all of it
  8, 9  motion right, down: sign(v) sqrt(|v| / 30) / 2 + 0.5     10  temperature / 1.25     11  height / 4
"""
import io
import json
import os
import sys

import numpy as np
from PIL import Image

src, name, a, b, blend, out = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:6]), sys.argv[6]
q = int(sys.argv[7]) if len(sys.argv) > 7 else 56
os.makedirs(out, exist_ok=True)
meta = [json.loads(line) for line in open(os.path.join(src, 'meta.jsonl'))]
W, H = meta[0]['n'] // 8 * 8, meta[0]['m'] // 8 * 8
AW, AH, COLS, SMALL = W // 2, H // 2, 4, 8
long, wide = meta[0]['size'], meta[0]['wide']
x0 = meta[0]['cx'] - long / 2
Xs = x0 + (np.arange(W) + 0.5) * long / W
Zs = ((np.arange(H) + 0.5) / H - 0.5) * wide


def raw(i):
    v = np.fromfile(os.path.join(src, 'f%03d.raw' % i), np.float32).reshape(14, meta[i]['m'], meta[i]['n'])[:, :H, :W].astype(np.float64)
    # nothing reaches the border of the picture
    k = np.clip((long + x0 - 0.35 - Xs) / 1.3, 0, 1)[None, :] * np.clip((wide / 2 - 0.06 - np.abs(Zs)) / 0.3, 0, 1)[:, None]
    v[:9] *= k * k * (3 - 2 * k)
    return v


half = lambda v: (v[0::2, 0::2] + v[1::2, 0::2] + v[0::2, 1::2] + v[1::2, 1::2]) / 4


def spread(v, w, rounds=6):
    v, w = v * w, w.copy()
    acc, aw, k = v.copy(), w.copy(), 1.0
    for r in range(rounds):
        s = 2 ** r
        for ax in (0, 1):
            v = (np.roll(v, s, ax) + 2 * v + np.roll(v, -s, ax)) / 4
            w = (np.roll(w, s, ax) + 2 * w + np.roll(w, -s, ax)) / 4
        k *= 0.05
        acc += v * k
        aw += w * k
    return acc / np.maximum(aw, 1e-12)


def moment(i):
    v = raw(i)
    # the root is a small lamp close by: light from upwind (0 or 1, whichever side that is) and from below, by its distance
    d2 = np.maximum(Xs, 0)[None, :] ** 2 + Zs[:, None] ** 2 + 0.6 * v[9] ** 2
    side = np.where(Zs[:, None] > 0, v[2 if NORTH_FIRST else 3], v[3 if NORTH_FIRST else 2])
    own = (0.45 * v[UPWIND] + 0.4 * v[5] + 0.15 * side) / (1 + d2 / 0.3)
    cover, fire = half(v[6]) + 1e-5, half(v[7]) + 1e-6
    return {0: v[4], 1: v[6], 2: v[7], 3: own, 8: (half(v[10] * (v[6] + 1e-5)), cover), 9: (half(v[11] * (v[6] + 1e-5)), cover), 10: (half(v[8] * (v[7] + 1e-6)), fire), 11: (half(v[9] * (v[6] + 1e-5)), cover)}


UPWIND, NORTH_FIRST = 1, False  # lights: 0 east, 1 west, 2 south, 3 north, 4 above, 5 below


def mixed(p, r, k):
    lerp = lambda x, y: x + (y - x) * k
    return {c: tuple(lerp(x, y) for x, y in zip(p[c], r[c])) if isinstance(p[c], tuple) else lerp(p[c], r[c]) for c in p}


def looped(i):
    k = (i - (b - blend) + 1) / (blend + 1)
    if k <= 0:
        return moment(i)
    return mixed(moment(i), moment(i - (b - a)), k * k * (3 - 2 * k))


moments = [looped(i) for i in range(a, b)]
# The whole of it must not beat: every moment gives as much light as the mean of them, the shapes stay.
sums = np.array([m[2].sum() for m in moments])
print('fire of a moment against the mean: %.2f to %.2f' % ((sums / sums.mean()).min(), (sums / sums.mean()).max()))
for m, s in zip(moments, sums):
    m[2] = m[2] * np.clip(sums.mean() / s, 0.4, 2.5) ** 0.85

enc = lambda v: np.sign(v) * np.sqrt(np.minimum(np.abs(v) / 30, 1)) * 0.5 + 0.5
low = lambda m, c: spread(m[c][0] / m[c][1], m[c][1])
cells = [{0: np.sqrt(np.maximum(m[0], 0)), 1: m[1], 2: np.log2(1 + 6 * np.clip(m[2], 0, 64)) / np.log2(1 + 6 * 64), 3: np.sqrt(np.maximum(m[3], 0)),
          8: enc(low(m, 8)), 9: enc(low(m, 9)), 10: low(m, 10) / 1.25, 11: low(m, 11) / 4} for m in moments]
total, pages = 0, []
for ch in (0, 1, 2, 3, 8, 9, 10, 11):
    cols, w, h = (COLS, W, H) if ch < 8 else (SMALL, AW, AH)
    per = cols * cols
    for page in range(-(-len(cells) // per)):
        part = cells[page * per:(page + 1) * per]
        px = np.zeros((-(-len(part) // cols) * h, cols * w), np.uint8)
        for k, c in enumerate(part):
            px[(k // cols) * h:(k // cols + 1) * h, (k % cols) * w:(k % cols + 1) * w] = np.clip(c[ch] * 255 + 0.5, 0, 255).astype(np.uint8)
        f = io.BytesIO()
        Image.fromarray(px, 'L').save(f, 'AVIF', quality=q + 8 if ch in (1, 2) else 78 if ch >= 8 else q, subsampling='4:0:0', range='full', speed=4)
        file = '%s-%02d-%d.avif' % (name, ch, page)
        open(os.path.join(out, file), 'wb').write(f.getvalue())
        total += len(f.getvalue())
        pages.append({'ch': ch, 'page': page, 'file': file})
fps = round(1 / (meta[1]['t'] - meta[0]['t']))
index = {'w': W, 'h': H, 'aw': AW, 'ah': AH, 'cols': COLS, 'frames': [{'t': round(i / fps, 4)} for i in range(len(cells))], 'pages': pages,
         'steady': {'x0': round(x0, 4), 'long': round(long, 4), 'wide': round(wide, 4), 'fps': fps, 'loop': [0, len(cells)], 'dies': 0}}
json.dump(index, open(os.path.join(out, name + '.json'), 'w'), separators=(',', ':'))
print('%s: %d moments of %d x %d, %.0f KB, %.1f MB on the card' % (name, len(cells), W, H, total / 1024, len(cells) * (W * H + AW * AH) * 4 / 1048576))
