# Re-compresses the screenshots without changing a single pixel (the browser writes fast, large PNG files).
# usage: python3 tools/shrink.py [folder]      (default: screenshots/)
import os, sys
from PIL import Image, ImageChops

folder = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'screenshots')
before = after = 0
for name in sorted(os.listdir(folder)):
    if not name.endswith('.png'):
        continue
    path = os.path.join(folder, name)
    old = Image.open(path).convert('RGB')
    tmp = path + '.tmp'
    old.save(tmp, format='PNG', optimize=True, compress_level=9)
    if ImageChops.difference(old, Image.open(tmp).convert('RGB')).getbbox() is not None:
        os.remove(tmp)
        raise SystemExit(f'{name}: pixels changed, kept the original')
    before += os.path.getsize(path)
    if os.path.getsize(tmp) < os.path.getsize(path):
        os.replace(tmp, path)
    else:
        os.remove(tmp)
    after += os.path.getsize(path)
print(f'{before / 1048576:.1f} MiB -> {after / 1048576:.1f} MiB')
