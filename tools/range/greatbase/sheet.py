"""The shapes on one sheet, each by night and by day, whole and from near, with its outline: python3 tools/range/greatbase/sheet.py <folder of greatbase.mjs> <round>"""
import json, sys, os, time
from PIL import Image, ImageDraw, ImageFont

folder, turn = sys.argv[1], sys.argv[2]
FONT = os.path.expanduser('~/.fonts/Pretendard-SemiBold.otf')
font = lambda size: ImageFont.truetype(FONT, size)
SAND, BLACK, INK, PAPER = (196, 160, 112), (14, 13, 12), (232, 237, 240), (14, 17, 21)
# The letters under which the director knows them.
LETTER = {'ship': '나', 'star': '다', 'grown': '라'}
bases = json.load(open(os.path.join(folder, 'bases.json')))


def outline(base, w=1920, h=1080, s=2):
    """Hull and track pods as seen from above, in the scale of the wide pictures."""
    im = Image.new('RGB', (w * s, h * s), SAND)
    d, k, b = ImageDraw.Draw(im), h * s / base['wide'], base['box']
    ex, ey = base['eye']
    ox, oy = w * s / 2 - (b['x'] + b['w'] / 2 + ex) * k, h * s / 2 - (b['y'] + b['h'] / 2 + ey) * k
    rect = lambda x, y, ww, hh: d.rectangle([ox + x * k, oy + y * k, ox + (x + ww) * k, oy + (y + hh) * k], fill=BLACK)
    has = lambda x, y: any(m['at'][0] <= x < m['at'][0] + 9 and m['at'][1] <= y < m['at'][1] + 9 for m in base['modules'])
    for m in base['modules']:
        x, y = m['at']
        rect(x, y, 9, 9)
        for px in (x, x + 5.6):
            if not has(px + 1.7, y - 1): rect(px, y - 0.5, 3.4, 1)
            if not has(px + 1.7, y + 9.5): rect(px, y + 8.5, 3.4, 1)
    return im.resize((w, h), Image.LANCZOS)


def label(im, text, size):
    d, f = ImageDraw.Draw(im), font(size)
    d.text((size * 0.7, size * 0.5), text, font=f, fill=INK, stroke_width=max(2, size // 12), stroke_fill=(0, 0, 0))


# One row for each shape. Left: the night, below it the day from near and the outline. Right: the night from near, the day.
W, H, G = 1920, 1080, 12
low = ((W - G) // 2, (W - G) // 2 * 9 // 16)
tall = H + G + low[1]
side = ((tall - G) // 2 * 16 // 9, (tall - G) // 2)
sheet = Image.new('RGB', (W + side[0] + 3 * G, 88 + len(bases) * (tall + 3 * G)), PAPER)
stamp = time.strftime('%m-%d %H:%M', time.gmtime(time.time() + 9 * 3600))
ImageDraw.Draw(sheet).text((G + 6, 18), f"큰 기지 {turn} · {stamp}", font=font(44), fill=INK)
for i, base in enumerate(bases):
    x, y = G, 88 + i * (tall + 3 * G)
    line = outline(base)
    line.save(os.path.join(folder, f"{base['id']}-outline.png"))

    def put(what, size, at, name=''):
        im = (what if isinstance(what, Image.Image) else Image.open(os.path.join(folder, f"{base['id']}-{what}.png")).convert('RGB')).resize(size, Image.LANCZOS)
        if name: label(im, name, 48)
        sheet.paste(im, at)

    put('night', (W, H), (x, y), f"{LETTER[base['id']]}  {base['name']}")
    put('day-near', low, (x, y + H + G))
    put(line, low, (x + low[0] + G, y + H + G))
    put('night-near', side, (x + W + G, y))
    put('day', side, (x + W + G, y + side[1] + G))
sheet.save(os.path.join(folder, f'sheet-{turn}.jpg'), quality=90)
print(sheet.size)
