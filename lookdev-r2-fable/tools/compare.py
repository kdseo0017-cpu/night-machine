#!/usr/bin/env python3
"""Side-by-side pictures: the director's reference panel on the left, this mockup on the right.

The reference picture is NOT in the repository. Pass its path:
    python3 tools/compare.py /path/to/reference-2x2.webp screenshots/ out-dir/
Needs Pillow.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ref_path, shots, out = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
ref = Image.open(ref_path).convert('RGB')
W, H = ref.size
hw, hh = W // 2, H // 2
panels = {1: (0, 0, hw - 2, hh - 3), 2: (hw + 2, 0, W, hh - 3), 3: (0, hh + 3, hw - 2, H), 4: (hw + 2, hh + 3, W, H)}
pairs = [('day', 1, 'scene 1: day raid  |  reference panel 1 (overcast day)'),
         ('night', 2, 'scene 2: night raid  |  reference panel 2'),
         ('night-breach', 3, 'scene 2 + breach  |  reference panel 3'),
         ('dark', 4, 'scene 3: dark era  |  reference panel 4')]
out.mkdir(parents=True, exist_ok=True)
for name, panel, _label in pairs:
    shot = shots / f'{name}.png'
    if not shot.exists():
        continue
    a = ref.crop(panels[panel]).resize((960, 540), Image.LANCZOS)
    b = Image.open(shot).convert('RGB').resize((960, 540), Image.LANCZOS)
    im = Image.new('RGB', (1930, 540), (30, 30, 30))
    im.paste(a, (0, 0))
    im.paste(b, (970, 0))
    im.save(out / f'compare-{name}.png')
    print('wrote', out / f'compare-{name}.png')
