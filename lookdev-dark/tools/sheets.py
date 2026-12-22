# Builds the comparison sheets (JPEG) from the pictures in screenshots/. A sheet whose pictures are missing is left alone.
# usage: npm run shoot && python3 tools/sheets.py        (writes sheets/*.jpg; each must stay under 500 KB)
# A picture is either shown whole or as a cut-out (centre x, centre y, width in pixels of the 1920x1080 picture).
import os, sys
from PIL import Image, ImageDraw, ImageFont

root = os.path.join(os.path.dirname(__file__), '..')
src, dst = os.path.join(root, 'screenshots'), os.path.join(root, 'sheets')
row = lambda k, ts: [(f'{NAME[k]}   {t} s', f'{k}-{t}', None) for t in ts]
NAME = {'come': '1 it comes', 'run': '2 the run', 'lost': '3a swallowed: the dark itself', 'host': '3b swallowed: a host', 'saved': '4 saved', 'dawn': '5 the light returns'}
WAY = {'plates': 'slabs of slate', 'cloud': 'a heavy cloud', 'sheet': 'a heavy sheet (chosen)'}
SHEETS = {
    '1-all-scenes': (4, 480, row('come', (2.6, 4.6, 7.4, 9)) + row('run', (4, 9.5, 33, 64)) + row('lost', (5, 13.5, 18.9, 22)) + row('host', (16, 18.7, 20.2, 23)) + row('saved', (6.5, 7.6, 8.2, 9.5)) + row('dawn', (2.4, 4.6, 7.4, 13))),
    '2-three-ways': (3, 640, [(f'{WAY[w]}: {m}', f'way-{w}-{k}', None) for w in WAY for k, m in (('come', 'it comes'), ('run', 'the run'), ('lost', 'it closes'))]),
    '3-it-comes-light-returns': (4, 480, row('come', (1.2, 2.6, 3.6, 4.6, 6, 7.4, 9, 11.5)) + row('dawn', (1, 2.4, 3.6, 4.6, 5.8, 7.4, 9.5, 13))),
    '4-swallowed': (4, 480, row('lost', (1, 5, 9, 13.5, 17.4, 18.9, 20.4, 22)) + row('host', (14.6, 16, 17.6, 18.7, 19.4, 20.2, 21, 23))),
    '5-close-up': (2, 960, [('the edge at the last light', 'come-4.6', (560, 420, 800)), ('the hole a running machine keeps open', 'run-33', (560, 800, 800)), ('it closes over the deck', 'lost-18.9', (820, 480, 800)), ('the host', 'host-17.6', (560, 420, 800))]),
    '6-less-flashing': (2, 640, [(f'{n}   {NAME[k]}', f'{f}{k}-{t}', None) for k, t in (('run', 9.5), ('host', 17.6), ('saved', 8.2)) for n, f in (('normal', ''), ('less flashing', 'safe-'))]),
}
os.makedirs(dst, exist_ok=True)
for name, (cols, w, cells) in SHEETS.items():
    if not all(os.path.exists(os.path.join(src, c[1] + '.png')) for c in cells):
        print(f'{name}: pictures missing, left as it is')
        continue
    h = w * 9 // 16
    rows = (len(cells) + cols - 1) // cols
    sheet = Image.new('RGB', (w * cols, h * rows), (0, 0, 0))
    d = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(20 if w >= 600 else 15)
    for i, (label, file, cut) in enumerate(cells):
        im = Image.open(os.path.join(src, file + '.png')).convert('RGB')
        if cut:
            cx, cy, cw = cut
            ch = cw * 9 // 16
            x0, y0 = min(max(0, cx - cw // 2), 1920 - cw), min(max(0, cy - ch // 2), 1080 - ch)
            im = im.crop((x0, y0, x0 + cw, y0 + ch))
        x, y = (i % cols) * w, (i // cols) * h
        sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y))
        d.rectangle([x, y, x + 14 + d.textlength(label, font=font), y + (28 if w >= 600 else 21)], fill=(0, 0, 0))
        d.text((x + 7, y + 2), label, fill=(235, 235, 235), font=font)
    path = os.path.join(dst, name + '.jpg')
    for q in range(88, 40, -3):
        sheet.save(path, quality=q, optimize=True)
        if os.path.getsize(path) <= 490 * 1000:
            break
    size = os.path.getsize(path)
    print(f'{name}.jpg  {sheet.size[0]}x{sheet.size[1]}  quality {q}  {size / 1000:.0f} KB')
    if size > 500 * 1000:
        sys.exit(f'{name}.jpg is over 500 KB')
