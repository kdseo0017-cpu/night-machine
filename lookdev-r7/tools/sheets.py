# Builds the comparison sheets (JPEG) of round 7 from the pictures in screenshots/. The last two show the state before the
# review's corrections beside today's: their old pictures (screenshots/before/, the same names) come from commit 6d0f3c2, and
# the sheets are left alone when they are not there.
# usage: npm run shoot && python3 tools/sheets.py        (writes sheets/*.jpg; each must stay under 500 KB)
# A picture is either shown whole or as a cut-out (centre x, centre y, width in pixels of the 1920x1080 picture).
import os, sys
from PIL import Image, ImageDraw, ImageFont

root = os.path.join(os.path.dirname(__file__), '..')
src, dst = os.path.join(root, 'screenshots'), os.path.join(root, 'sheets')
W, B, G, F = (560, 580, 1120), (900, 560, 1000), (300, 860, 600), (760, 540, 1500)  # cut-outs: the blast, the base, the ground below the blast, blast and base
SHEETS = {
    '1-ten-seconds': (4, 640, [(f'{t} s', f'flow-{t}', None) for t in ('0.6', '1.0', '1.42', '1.5', '1.7', '2.2', '3.5', '4.55', '6.5', '7.5', '8.2', '9.5')]),
    '2-round6-round7': (2, 800, [(f'{n}   {t} s', f'{k}-{t}', None) for t in ('1.7', '2.8', '4.6', '7.7') for n, k in (('round 6 way', 'old'), ('round 7', 'new'))]),
    '3-stages': (2, 800, [('1 baked fire: off', 'fire0', W), ('1 baked fire: on', 'new-2.8', W), ('2 bending air: off', 'air0', B), ('2 bending air: on', 'new-7.7', B),
                          ('3 exposure and glare: off', 'cam0', W), ('3 exposure and glare: on', 'new-1.7', W), ('4 relief of the ground: off', 'dirt0', G), ('4 relief of the ground: on', 'new-4.6', G)]),
    '4-flash-reduction': (2, 800, [(f'{n}   {t} s', f'{k}-{t}', None) for t in ('1.7', '2.2', '5.0') for n, k in (('normal', 'new'), ('flashes reduced', 'safe'))]),
    **{name: (2, 800, [(f'{n}   {t} s', f'{k}flow-{t}', F) for t in times for n, k in (('before', 'before/'), ('after', ''))])
       for name, times in (('5-before-after-fire', ('1.7', '2.2', '3.5', '4.55')), ('6-before-after-dust', ('6.5', '7.5', '8.2')))},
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
    font = ImageFont.load_default(20)
    for i, (label, file, cut) in enumerate(cells):
        im = Image.open(os.path.join(src, file + '.png')).convert('RGB')
        if cut:
            cx, cy, cw = cut
            ch = cw * 9 // 16
            x0, y0 = min(max(0, cx - cw // 2), 1920 - cw), min(max(0, cy - ch // 2), 1080 - ch)
            im = im.crop((x0, y0, x0 + cw, y0 + ch))
        x, y = (i % cols) * w, (i // cols) * h
        sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y))
        d.rectangle([x, y, x + 14 + d.textlength(label, font=font), y + 28], fill=(0, 0, 0))
        d.text((x + 7, y + 2), label, fill=(235, 235, 235), font=font)
    path = os.path.join(dst, name + '.jpg')
    for q in range(88, 40, -3):
        sheet.save(path, quality=q, optimize=True)
        if os.path.getsize(path) <= 490 * 1024:
            break
    size = os.path.getsize(path)
    print(f'{name}.jpg  {sheet.size[0]}x{sheet.size[1]}  quality {q}  {size / 1024:.0f} KB')
    if size > 500 * 1024:
        sys.exit(f'{name}.jpg is over 500 KB')
