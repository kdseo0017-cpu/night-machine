#!/usr/bin/env python3
"""Packs the raw pictures of a bake into small image files the page can carry (look-dev round 7).

Every channel is a picture of its own (AVIF, one grey plane, full range): no colour conversion ever touches the light
values, and nothing bleeds from one channel into another. Frames of one channel lie side by side on pages.

  usage: pack.py <raw folder> <name> [--pic=512] [--aux=128] [--q=58] [--out=baked] [--cols=4]

Encodings (decoded in src/ui/look/gl/baked.ts):
  lights 0-5   sqrt(v)                       premultiplied by coverage, white smoke
  alpha        v
  fire         log2(1 + 6 v) / log2(1 + 6 * 64)
  aux A        motion x, motion down (sign(v) sqrt(|v| / 30) / 2 + 0.5), height / 28, dust share
  aux B        heat / 1.25, light of the fire that wanders inside the smoke: sqrt(v / 4)
"""
import io, json, os, sys
import numpy as np
from PIL import Image

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opt = dict((a[2:] + '=1').split('=')[:2] for a in sys.argv[1:] if a.startswith('--'))
src, name = args[0], args[1]
here = os.path.dirname(os.path.abspath(__file__))
OUT = opt.get('out', os.path.join(here, '..', '..', 'baked')); os.makedirs(OUT, exist_ok=True)
AUX, Q, COLS = int(opt.get('aux', 128)), int(opt.get('q', 58)), int(opt.get('cols', 4))
FIRE_K, FIRE_MAX, MOVE, TALL, HOT, GLOW = 6.0, 64.0, 30.0, 28.0, 1.25, 4.0

frames = [json.loads(l) for l in open(os.path.join(src, 'meta.jsonl'))]
# --warp=<seconds>: play the blast at another pace than it was computed. The first quarter second after the ignition
# (at the given time) stays as it is; then the burning runs up to 1.9 times as fast, and the smoke that is left hangs
# at 0.6 times the speed. Speeds on the pictures are scaled along.
for f in frames: f['pace'] = 1.0
if 'warp' in opt:
    ign = float(opt['warp']); sm = lambda v: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, v)))
    pace = lambda q: 1 + 0.9 * sm((q - 0.2) / 0.35) * (1 - sm((q - 1.9) / 1.5)) - 0.4 * sm((q - 2.6) / 1.6)
    q, p, dq = 0.0, 0.0, 0.001; table = [(0.0, 0.0)]
    while q < 12: p += dq / pace(q); q += dq; table.append((q, p))
    tq, tp = np.array(table).T
    for f in frames:
        q = f['t'] - ign
        if q > 0: f['t'] = round(ign + float(np.interp(q, tq, tp)), 4); f['pace'] = pace(q)
W, H = frames[0]['n'], frames[0].get('m', frames[0]['n'])
nch = 14
PW = int(opt.get('pic', W)); PH = PW * H // W


def shrink(a, w, h):
    if a.shape == (h, w): return a
    return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), Image.BOX if a.shape[1] % w == 0 else Image.LANCZOS))


def spread(v, weight, rounds=6):
    """Fill what has no weight from its neighbours, so filtered reads at the edge of the smoke stay sensible."""
    v, w = v * weight, weight.copy()
    acc, aw, k = v.copy(), w.copy(), 1.0
    for r in range(rounds):
        s = 2 ** r
        vv, ww = v.copy(), w.copy()
        for ax in (0, 1):
            vv = (np.roll(vv, s, ax) + 2 * vv + np.roll(vv, -s, ax)) / 4
            ww = (np.roll(ww, s, ax) + 2 * ww + np.roll(ww, -s, ax)) / 4
        k *= 0.05
        acc += vv * k; aw += ww * k; v, w = vv, ww
    return acc / np.maximum(aw, 1e-9)


DUST = 'dust' in opt or '--dust' in sys.argv  # a dust front: no fire; the four side maps at half size
pages = {}
def put(ch, i, a):
    """a: one frame of channel ch, 0..1"""
    h, w = a.shape; n = COLS * COLS if ch < 8 else 8 * 8; c = COLS if ch < 8 else 8
    pg = pages.setdefault((ch, i // n), np.zeros((h * c, w * c), np.uint8)); k = i % n
    pg[(k // c) * h:(k // c + 1) * h, (k % c) * w:(k % c + 1) * w] = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)


AH = AUX * H // W
for i, f in enumerate(frames):
    a = np.fromfile(os.path.join(src, 'f%03d.raw' % f['i']), np.float32).reshape(nch, H, W)
    for c in ((0, 1, 2, 3, 4) if DUST else range(6)): put(c, i, np.sqrt(np.maximum(shrink(a[c], PW // 2, PH // 2) if DUST and c < 4 else shrink(a[c], PW, PH), 0)))
    put(6, i, shrink(a[6], PW, PH))
    if DUST:
        wt = shrink(a[6], AUX, AH) + 1e-5; lo = lambda k, w0: spread(shrink(a[k] * (a[6] + 1e-5), AUX, AH) / wt, w0)
        enc = lambda v: np.sign(v) * np.sqrt(np.minimum(np.abs(v) / MOVE, 1)) * 0.5 + 0.5
        put(8, i, enc(lo(10, wt))); put(9, i, enc(lo(11, wt))); put(10, i, lo(9, wt) / TALL); put(11, i, lo(12, wt)); continue
    fire = np.clip(shrink(a[7], PW, PH), 0, FIRE_MAX)
    put(7, i, np.log2(1 + FIRE_K * fire) / np.log2(1 + FIRE_K * FIRE_MAX))
    wt = shrink(a[6], AUX, AH) + 1e-5
    ew = shrink(a[7], AUX, AH) + 1e-6
    lo = lambda k, w0: spread(shrink(a[k] * (a[6] + 1e-5), AUX, AH) / wt, w0)
    enc = lambda v: np.sign(v) * np.sqrt(np.minimum(np.abs(v) / MOVE, 1)) * 0.5 + 0.5
    put(8, i, enc(lo(10, wt) * f['pace'])); put(9, i, enc(lo(11, wt) * f['pace'])); put(10, i, lo(9, wt) / TALL); put(11, i, lo(12, wt))
    # what the fire sends straight up is exactly what this picture holds; the other sides keep their computed share of it
    f.setdefault('power', [0.0]*6); f.setdefault('heat', 0.0); up = float(a[7].sum()) * (f['size'] / W) ** 2; k = up / max(f['power'][4], 1e-3) if f['power'][4] > 0.01 else 0
    f['power'] = [round(v * k, 2) for v in f['power']]
    put(12, i, spread(shrink(a[8] * a[7], AUX, AH) / ew, ew) / HOT); put(13, i, np.sqrt(np.clip(lo(13, wt) / GLOW, 0, 1)))

total = 0
index = {'name': name, 'lean': float(opt.get('lean', 0.6)), 'tall': TALL, 'w': PW, 'h': PH, 'aw': AUX, 'ah': AH, 'dust': int(DUST), 'cols': COLS, 'frames': [{k: v for k, v in f.items() if k not in ('i', 'n', 'm', 'pace')} for f in frames], 'pages': []}
for old in os.listdir(OUT):
    if old.startswith(name + '-'): os.remove(os.path.join(OUT, old))
for (ch, pg), px in sorted(pages.items()):
    used = len(frames) - pg * (COLS * COLS if ch < 8 else 64)
    ph = AH if ch >= 8 else PH // 2 if DUST and ch < 4 else PH
    rows = -(-min(used, COLS * COLS if ch < 8 else 64) // (COLS if ch < 8 else 8)); px = px[:rows * ph]
    b = io.BytesIO(); q = Q + (8 if ch in (6, 7) else 24 if ch >= 8 else 0)
    Image.fromarray(px, 'L').save(b, 'AVIF', quality=min(q, 95), subsampling='4:0:0', range='full', speed=4)
    fn = '%s-%02d-%d.avif' % (name, ch, pg)
    open(os.path.join(OUT, fn), 'wb').write(b.getvalue()); total += len(b.getvalue())
    back = np.asarray(Image.open(io.BytesIO(b.getvalue())).convert('L')).astype(int)
    index['pages'].append({'ch': ch, 'page': pg, 'file': fn})
    print('%s %6.0f KB  mean error %.2f / 255, bias %+.3f' % (fn, len(b.getvalue()) / 1024, np.abs(back - px).mean(), (back - px).mean()))
json.dump(index, open(os.path.join(OUT, name + '.json'), 'w'), separators=(',', ':'))
print('%s: %d frames, %.2f MB' % (name, len(frames), total / 1048576))
