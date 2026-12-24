"""Packs the raw pictures of bake-fire.cpp into the small grey files that the page carries (src/ui/look/gl/baked.ts).

A fire that burns on is a run of moments that repeats. Its last moments are blended into those just before the first one,
so that it has no seam. Motion between two moments is kept, and the page carries every pixel along with it.

usage: python3 pack-fire.py <raw folder> NAME <first of the loop> <end of the loop> <moments of blending> [first of the end] [quality]
         (without a first of the end only the loop is kept)

What the numbers in the files mean:
  0  light from above on white smoke, sqrt     1  coverage     2  fire: log2(1 + 6 v) / log2(1 + 6 * 64)
  8, 9  motion right, down: sign(v) sqrt(|v| / 30) / 2 + 0.5     10  temperature / 1.25     11  height / 4
"""
import io
import json
import os
import sys

import numpy as np
from PIL import Image

src, name, a, b, blend = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:6])
dies = int(sys.argv[6]) if len(sys.argv) > 6 else -1
q = int(sys.argv[7]) if len(sys.argv) > 7 else 60
out = os.environ.get('OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'ui', 'look', 'baked')
meta = [json.loads(line) for line in open(os.path.join(src, 'meta.jsonl'))]
W, H = meta[0]['w'] // 8 * 8, meta[0]['h'] // 8 * 8
AW, AH = W // 2, H // 2
COLS, SMALL = 4, 8


def raw(i):
    m = meta[i]
    v = np.fromfile(os.path.join(src, 'f%03d.raw' % i), np.float32).reshape(7, m['h'], m['w']).astype(np.float64)
    y, x = (m['h'] - H) // 2, (m['w'] - W) // 2
    v = v[:, y:y + H, x:x + W]
    if m['x0'] > -m['sx'] / 2:
        # The thin stream at a nozzle is only a few cells thick and shows their rows: there it is smoothed across.
        tiles = m['x0'] + (np.arange(W) + x + 0.5) * m['sx'] / m['w']
        k = np.clip((2.2 - tiles) / 1.4, 0, 1)
        soft = v
        for _ in range(5):
            soft = (np.roll(soft, 1, 1) + 2 * soft + np.roll(soft, -1, 1)) / 4
        v = v + (soft - v) * k
    return v


def half(v):
    return (v[0::2, 0::2] + v[1::2, 0::2] + v[0::2, 1::2] + v[1::2, 1::2]) / 4


def spread(v, w, rounds=6):
    """Fills what has no weight from its neighbours, so that reads at the edge of the fire stay sensible."""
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
    """What is drawn, and the motion and heat with the weight they had."""
    v = raw(i)
    cover, fire = half(v[0]) + 1e-5, half(v[1]) + 1e-6
    return {0: v[2], 1: v[0], 2: v[1], 8: (half(v[4] * (v[0] + 1e-5)), cover), 9: (half(v[5] * (v[0] + 1e-5)), cover), 10: (half(v[3] * (v[1] + 1e-6)), fire), 11: (half(v[6] * (v[0] + 1e-5)), cover)}


def mixed(p, r, k):
    lerp = lambda x, y: x + (y - x) * k
    return {c: tuple(lerp(x, y) for x, y in zip(p[c], r[c])) if isinstance(p[c], tuple) else lerp(p[c], r[c]) for c in p}


def written(m):
    enc = lambda v: np.sign(v) * np.sqrt(np.minimum(np.abs(v) / 30, 1)) * 0.5 + 0.5
    low = lambda c: spread(m[c][0] / m[c][1], m[c][1])
    return {0: np.sqrt(np.maximum(m[0], 0)), 1: m[1], 2: np.log2(1 + 6 * np.clip(m[2], 0, 64)) / np.log2(1 + 6 * 64), 8: enc(low(8)), 9: enc(low(9)), 10: low(10) / 1.25, 11: low(11) / 4}


def looped(i):
    k = (i - (b - blend) + 1) / (blend + 1)
    if k <= 0:
        return moment(i)
    k = k * k * (3 - 2 * k)
    return mixed(moment(i), moment(i - (b - a)), k)


moments = [moment(i) for i in range(a)] if dies >= 0 else []
moments += [looped(i) for i in range(a, b)]
start = len(moments) - (b - a)
end = len(moments)
if dies >= 0:
    moments += [moment(i) for i in range(dies, len(meta))]
    # Nothing is left at the very end.
    for n in range(6):
        k = n / 6
        last = moments[len(moments) - 1 - n]
        for c in (0, 1, 2):
            last[c] = last[c] * k


def blurred(v, tiles):
    """The mean over about so many tiles round every pixel; nothing burns outside the picture."""
    s = tiles * v.shape[1] / long
    r = int(3 * s)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2)
    k /= k.sum()
    for ax in (0, 1):
        v = np.apply_along_axis(lambda line: np.convolve(np.pad(line, r), k, 'valid'), ax, v)
    return v


def calm(moments):
    """
    A real fire beats faster and harder than is good for the eyes. Whatever burns brighter or darker over a fifth of a
    tile than that place does on average is drawn back to it; the shapes within, and all motion, stay as they are.
    """
    seen = lambda f: f / (f + SEEN)  # about what the screen makes of it
    for over in OVER:
        fires = [blurred(seen(m[2]), over) for m in moments]
        mean = np.mean(fires[start:end], 0)
        for i, (m, f) in enumerate(zip(moments, fires)):
            # The last fire goes down in one long breath, at the pace of the whole.
            # The first is brighter: it has the fuel of a moment to burn at once.
            left = 1 - (i - end + 1) / (len(moments) - end + 1) if i >= end else 1.5 if i < start else 1
            g = ((mean * left + 0.03) / (f + 0.03)) ** EVEN
            m[2] = m[2] * np.clip(g, 0.25, 2.2 if i >= start else 1)


SEEN = 0.8
OVER = [float(x) for x in (os.environ.get('OVER') or '0.26,0.15,0.15,0.1').split(',')]
EVEN = float(os.environ.get('EVEN') or 0.95)  # how much of the difference is taken back
long = meta[0]['sx'] * W / meta[0]['w']
calm(moments)
cells = [written(m) for m in moments]
total, pages = 0, []
for ch in (0, 1, 2, 8, 9, 10, 11):
    cols, w, h = (COLS, W, H) if ch < 8 else (SMALL, AW, AH)
    per = cols * cols
    for page in range(-(-len(cells) // per)):
        part = cells[page * per:(page + 1) * per]
        px = np.zeros((-(-len(part) // cols) * h, cols * w), np.uint8)
        for k, c in enumerate(part):
            px[(k // cols) * h:(k // cols + 1) * h, (k % cols) * w:(k % cols + 1) * w] = np.clip(c[ch] * 255 + 0.5, 0, 255).astype(np.uint8)
        f = io.BytesIO()
        Image.fromarray(px, 'L').save(f, 'AVIF', quality=q + 8 if ch in (1, 2) else 80 if ch >= 8 else q, subsampling='4:0:0', range='full', speed=4)
        file = '%s-%02d-%d.avif' % (name, ch, page)
        open(os.path.join(out, file), 'wb').write(f.getvalue())
        total += len(f.getvalue())
        pages.append({'ch': ch, 'page': page, 'file': file})
m, fps = meta[0], round(1 / (meta[1]['t'] - meta[0]['t']))
scale = W / m['w'] * m['sx']
index = {
    'w': W, 'h': H, 'aw': AW, 'ah': AH, 'cols': COLS, 'frames': [{'t': round(i / fps, 4)} for i in range(len(cells))], 'pages': pages,
    'steady': {'x0': round(m['x0'] + (m['sx'] - scale) / 2, 4), 'long': round(scale, 4), 'wide': round(H / m['h'] * m['sz'], 4), 'fps': fps, 'loop': [start, end], 'dies': end if dies >= 0 else 0},
}
json.dump(index, open(os.path.join(out, name + '.json'), 'w'), separators=(',', ':'))
print('%s: %d moments of %d x %d, %.0f KB, %.1f MB on the card' % (name, len(cells), W, H, total / 1024, len(cells) * (W * H + AW * AH) * 4 / 1048576))
