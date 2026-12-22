"""Makes the small baked fire of a mortar shell out of a big one from the look-dev rounds.

A bake is a run of moments of a gas simulation, computed by the tools of look-dev round 7 (branch claude/lookdev-r7,
lookdev-r7/tools/bake). A mortar shell's blast is a quarter of that size on the screen, so a quarter of the picture is
enough. Only needed again when the blast is to come from another simulation.

usage: python3 tools/shrink-bake.py <folder with NAME.json and its pictures> NAME <first frame> <frames>
"""
import io
import json
import os
import sys

import numpy as np
from PIL import Image

src, name, first, count = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'ui', 'look', 'baked')
index = json.load(open(os.path.join(src, name + '.json')))
COLS, SMALL = 4, 8  # pictures per row: of the big channels (0-7), of the small ones (8-13)


def cells(ch):
    """Every moment of one channel, cut out of its pages."""
    big = ch < 8
    cols, w, h = (COLS, index['w'], index['h']) if big else (SMALL, index['aw'], index['ah'])
    pages = {p['page']: np.asarray(Image.open(os.path.join(src, p['file'])).convert('L')) for p in index['pages'] if p['ch'] == ch}
    for i in range(first, first + count):
        k = i % (cols * cols)
        yield pages[i // (cols * cols)][(k // cols) * h:(k // cols + 1) * h, (k % cols) * w:(k % cols + 1) * w]


def halve(a):
    a = a.astype(np.float32)
    return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4


total, pages = 0, []
for ch in sorted({p['ch'] for p in index['pages']}):
    big = ch < 8
    cols = COLS if big else SMALL
    small = [halve(a) for a in cells(ch)]
    h, w = small[0].shape
    for page in range(-(-count // (cols * cols))):
        part = small[page * cols * cols:(page + 1) * cols * cols]
        px = np.zeros((-(-len(part) // cols) * h, cols * w), np.uint8)
        for k, a in enumerate(part):
            px[(k // cols) * h:(k // cols + 1) * h, (k % cols) * w:(k % cols + 1) * w] = np.clip(a + 0.5, 0, 255).astype(np.uint8)
        b = io.BytesIO()
        Image.fromarray(px, 'L').save(b, 'AVIF', quality=74 if ch in (6, 7) else 90 if not big else 64, subsampling='4:0:0', range='full', speed=4)
        file = 'blast-%02d-%d.avif' % (ch, page)
        open(os.path.join(out, file), 'wb').write(b.getvalue())
        total += len(b.getvalue())
        pages.append({'ch': ch, 'page': page, 'file': file})
index.update(name='blast', w=index['w'] // 2, h=index['h'] // 2, aw=index['aw'] // 2, ah=index['ah'] // 2, frames=index['frames'][first:first + count], pages=pages)
for f in index['frames']:
    f.pop('balls', None)
json.dump(index, open(os.path.join(out, 'blast.json'), 'w'), separators=(',', ':'))
print('%d moments, %.0f KB' % (count, total / 1024))
