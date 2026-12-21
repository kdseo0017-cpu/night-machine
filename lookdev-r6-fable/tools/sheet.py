# Puts pictures side by side (labelled) for comparing: python3 tools/sheet.py out.jpg cols "label=a.png" "label=b.png" ...
import sys
from PIL import Image, ImageDraw
out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
W, H = 960, 540
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (W * cols, H * rows), (0, 0, 0))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    label = None
    if '=' in f and not f.startswith('/'):
        label, f = f.split('=', 1)
    im = Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS)
    x, y = (i % cols) * W, (i // cols) * H
    sheet.paste(im, (x, y))
    if label:
        d.rectangle([x, y, x + 9 + 7 * len(label), y + 20], fill=(0, 0, 0))
        d.text((x + 5, y + 4), label, fill=(255, 255, 255))
sheet.save(out, quality=88)
