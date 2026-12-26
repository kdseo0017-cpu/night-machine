"""The four shapes on one sheet, and the outline of each: python3 tools/range/greatbase/sheet.py <folder of greatbase.mjs> <round> [view=50]"""
import json, sys, os, time
from PIL import Image, ImageDraw, ImageFont

folder, turn = sys.argv[1], sys.argv[2]
view = float(sys.argv[3]) if len(sys.argv) > 3 else 50
FONT = os.path.expanduser('~/.fonts/Pretendard-SemiBold.otf')
font = lambda size: ImageFont.truetype(FONT, size)
SAND, BLACK, INK, PAPER = (196, 160, 112), (14, 13, 12), (232, 237, 240), (14, 17, 21)
bases = json.load(open(os.path.join(folder, 'bases.json')))


def outline(base, w=960, h=540, s=2):
    """Hull, gangways and track pods as seen from above, in the scale of the pictures."""
    im = Image.new('RGB', (w * s, h * s), SAND)
    d, k, b = ImageDraw.Draw(im), h * s / view, base['box']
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
    for g in base['bridges']: rect(g['x'], g['y'], g['w'], g['h'])
    return im.resize((w, h), Image.LANCZOS)


def label(im, text, size):
    d, f = ImageDraw.Draw(im), font(size)
    d.text((size * 0.7, size * 0.5), text, font=f, fill=INK, stroke_width=max(2, size // 12), stroke_fill=(0, 0, 0))


W, H, G = 1600, 900, 12
sheet = Image.new('RGB', (2 * W + 3 * G, 80 + 2 * (H + H // 2 + 2 * G)), PAPER)
ImageDraw.Draw(sheet).text((G + 6, 16), f"큰 기지 {turn} · {time.strftime('%m-%d %H:%M', time.gmtime(time.time() + 9 * 3600))}", font=font(40), fill=INK)
for i, base in enumerate(bases):
    x, y = G + (i % 2) * (W + G), 80 + (i // 2) * (H + H // 2 + 2 * G)
    line = outline(base)
    line.save(os.path.join(folder, f"{base['id']}-outline.png"))
    night, day = [Image.open(os.path.join(folder, f"{base['id']}-{sky}.png")).convert('RGB') for sky in ('night', 'day')]
    night = night.resize((W, H), Image.LANCZOS)
    label(night, f"{'가나다라마'[i]}  {base['name']}", 44)
    sheet.paste(night, (x, y))
    sheet.paste(day.resize((W // 2 - G // 2, H // 2 - 3), Image.LANCZOS), (x, y + H + G // 2))
    sheet.paste(line.resize((W // 2 - G // 2, H // 2 - 3), Image.LANCZOS), (x + W // 2 + G // 2, y + H + G // 2))
sheet.save(os.path.join(folder, f'sheet-{turn}.jpg'), quality=90)
print(sheet.size)
