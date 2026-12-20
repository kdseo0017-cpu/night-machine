"""Side-by-side comparison: reference panels (left, stacked) and our render (right).

The reference picture is the director's and is never committed (public repository);
pass its quadrant crops from a private folder:
    python3 tools/compare.py out.png ours.png ref1.png [ref2.png]
"""
import sys
from PIL import Image, ImageDraw

out, ours, *refs = sys.argv[1:]
W, H = 1920, 720
canvas = Image.new('RGB', (W, H), (18, 18, 20))
d = ImageDraw.Draw(canvas)
rw, rh = 640, 360
for i, r in enumerate(refs[:2]):
    im = Image.open(r).convert('RGB').resize((rw, rh), Image.LANCZOS)
    canvas.paste(im, (0, i * rh))
    d.rectangle([4, i * rh + 4, 70, i * rh + 22], fill=(0, 0, 0))
    d.text((9, i * rh + 7), f'REF {i + 1}', fill=(255, 220, 120))
o = Image.open(ours).convert('RGB').resize((1280, 720), Image.LANCZOS)
canvas.paste(o, (640, 0))
d.rectangle([644, 4, 760, 22], fill=(0, 0, 0))
d.text((649, 7), '2D CANVAS', fill=(140, 220, 255))
canvas.save(out)
print(out)
