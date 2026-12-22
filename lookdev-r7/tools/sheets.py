# Builds the six small comparison sheets (JPEG) of round 6 from the pictures in screenshots/.
# usage: npm run shoot && python3 tools/sheets.py        (writes sheets/*.jpg; each must stay under 600 KB)
# A picture is either shown whole or as a cut-out (centre x, centre y, width in pixels of the 1920x1080 picture).
import os, sys
from PIL import Image, ImageDraw

root = os.path.join(os.path.dirname(__file__), '..')
src, dst = os.path.join(root, 'screenshots'), os.path.join(root, 'sheets')
E, W, N, B, RO = (1290, 540, 1240), (560, 540, 1120), (1120, 330, 1120), (1330, 700, 1100), (760, 250, 800)  # cut-outs: east, west, north, beam, rotary
SHEETS = {
    '1-rockets': (2, 960, [('0.2 s between rockets', 'mlrs-02', E), ('0.1 s between rockets', 'mlrs-01', E), ('loading (lamps count the rockets)', 'mlrs-loading', E), ('guided aim on survivors', 'mlrs-focus', E)]),
    '2-thermobaric': (3, 800, [('1 impact', 'thermo-1-impact', W), ('2 fuel cloud', 'thermo-2-cloud', W), ('3 dome of fire (orange core)', 'thermo-3-dome', W), ('4 pressure ring', 'thermo-4-ring', W), ('3 dome of fire (white core)', 'thermo-white', W), ('dome by day', 'day-thermo', W)]),
    '3-railgun-beam': (3, 800, [('railgun: the shot', 'rail-shot', N), ('railgun: afterglow 0.3 s later', 'rail-afterglow', N), ('white beam: end of the charge', 'beam-charge', B), ('white beam: mid-sweep', 'beam-sweep', B), ('white beam: the line cools', 'beam-cooling', B), ('rockets, straight down (tilt 90)', 'tilt90-mlrs', E)]),
    '4-rotary-reference-all': (3, 800, [('rotary cannon', 'rotary', RO), ('reference: basic turrets', 'basic', (960, 540, 1280)), ('reference: mortar', 'mortar', (960, 600, 1280)), ('all together', 'all', None), ('rockets by day', 'day-mlrs', E), ('all together (cut-out)', 'all', (960, 540, 1400))]),
    '5-events': (3, 800, [('A: far flash (night)', 'event-a-flash', None), ('A: shock front and dust (night)', 'event-a-shock', None), ('B: flicker (night)', 'event-b-flicker', None), ('horror: the shadow crosses (night)', 'event-horror', None), ('A: far flash (dark era)', 'dark-a-flash', None), ('A: shock front (dark era)', 'dark-a-shock', None), ('B: flicker (dark era)', 'dark-b-flicker', None), ('B: stillness (dark era)', 'dark-b-still', None), ('horror (dark era)', 'dark-horror', None)]),
    '6-flash-reduction': (2, 960, [('rockets', 'mlrs-02', E), ('rockets, flashes reduced', 'safe-mlrs', E), ('thermobaric dome and ring', 'thermo-4-ring', W), ('thermobaric dome and ring, flashes reduced', 'safe-thermo', W)]),
}
os.makedirs(dst, exist_ok=True)
total = 0
for name, (cols, w, cells) in SHEETS.items():
    h = w * 9 // 16
    rows = (len(cells) + cols - 1) // cols
    sheet = Image.new('RGB', (w * cols, h * rows), (0, 0, 0))
    d = ImageDraw.Draw(sheet)
    for i, (label, file, cut) in enumerate(cells):
        im = Image.open(os.path.join(src, file + '.png')).convert('RGB')
        if cut:
            cx, cy, cw = cut
            ch = cw * 9 // 16
            x0, y0 = min(max(0, cx - cw // 2), 1920 - cw), min(max(0, cy - ch // 2), 1080 - ch)
            im = im.crop((x0, y0, x0 + cw, y0 + ch))
        x, y = (i % cols) * w, (i // cols) * h
        sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y))
        d.rectangle([x, y, x + 10 + 6 * len(label), y + 17], fill=(0, 0, 0))
        d.text((x + 5, y + 3), label, fill=(235, 235, 235))
    path = os.path.join(dst, name + '.jpg')
    q = 86
    while True:
        sheet.save(path, quality=q, optimize=True)
        if os.path.getsize(path) <= 590 * 1024 or q <= 50:
            break
        q -= 4
    size = os.path.getsize(path)
    total += size
    print(f'{name}.jpg  {sheet.size[0]}x{sheet.size[1]}  quality {q}  {size / 1024:.0f} KB')
    if size > 600 * 1024:
        sys.exit(f'{name}.jpg is over 600 KB')
print(f'total {total / 1048576:.2f} MB')
if total > 3 * 1048576:
    sys.exit('the sheets are over 3 MB together')
