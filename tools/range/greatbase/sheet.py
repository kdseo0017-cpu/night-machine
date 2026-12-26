"""The battleship on one sheet: the battle, the day, the calm night, two from near, and its outline beside that of the ship before: python3 tools/range/greatbase/sheet.py <folder of greatbase.mjs> <round>"""
import json, sys, os, time
from PIL import Image, ImageDraw, ImageFont

folder, turn = sys.argv[1], sys.argv[2]
FONT = os.path.expanduser('~/.fonts/Pretendard-SemiBold.otf')
font = lambda size: ImageFont.truetype(FONT, size)
SAND, BLACK, INK, PAPER = (196, 160, 112), (14, 13, 12), (232, 237, 240), (14, 17, 21)
bases = json.load(open(os.path.join(folder, 'bases.json')))


def outline(shown, w=1920, h=1080, s=2, tiles=62):
    """Hulls and track pods as seen from above, one under the other in one scale."""
    im = Image.new('RGB', (w * s, h * s), SAND)
    d, k = ImageDraw.Draw(im), h * s / tiles
    gap = (tiles - sum(b['box']['h'] for b in shown)) / (len(shown) + 1)
    top = gap
    for base in shown:
        b = base['box']
        ox, oy = w * s / 2 - (b['x'] + b['w'] / 2) * k, (top - b['y']) * k
        rect = lambda x, y, ww, hh: d.rectangle([ox + x * k, oy + y * k, ox + (x + ww) * k, oy + (y + hh) * k], fill=BLACK)
        has = lambda x, y: any(m['at'][0] <= x < m['at'][0] + 9 and m['at'][1] <= y < m['at'][1] + 9 for m in base['modules'])
        for m in base['modules']:
            x, y = m['at']
            rect(x, y, 9, 9)
            for px in (x, x + 5.6):
                if not has(px + 1.7, y - 1): rect(px, y - 0.5, 3.4, 1)
                if not has(px + 1.7, y + 9.5): rect(px, y + 8.5, 3.4, 1)
        d.text((14 * s, (top + b['h'] / 2) * k - 24 * s), base['name'], font=font(44 * s), fill=BLACK)
        top += b['h'] + gap
    return im.resize((w, h), Image.LANCZOS)


def label(im, text, size):
    d, f = ImageDraw.Draw(im), font(size)
    d.text((size * 0.7, size * 0.5), text, font=f, fill=INK, stroke_width=max(2, size // 12), stroke_fill=(0, 0, 0))


W, H, G = 1920, 1080, 12
side = ((H - G) // 2 * 16 // 9, (H - G) // 2)
full = W + G + side[0]
low = ((full - 2 * G) // 3, (full - 2 * G) // 3 * 9 // 16)
sheet = Image.new('RGB', (full + 2 * G, 88 + H + 2 * G + low[1]), PAPER)
stamp = time.strftime('%m-%d %H:%M', time.gmtime(time.time() + 9 * 3600))
ImageDraw.Draw(sheet).text((G + 6, 18), f"큰 기지 {turn} · {stamp}", font=font(44), fill=INK)
ship = next(b for b in bases if b['id'] == 'battleship')
line = outline([ship, next(b for b in bases if b['id'] == 'ship')])
line.save(os.path.join(folder, 'battleship-outline.png'))


def put(what, size, at, name=''):
    im = (what if isinstance(what, Image.Image) else Image.open(os.path.join(folder, f"battleship-{what}.png")).convert('RGB')).resize(size, Image.LANCZOS)
    if name: label(im, name, 48 if size[0] == W else 30)
    sheet.paste(im, at)


put('night', (W, H), (G, 88), f"{ship['name']}  밤 전투")
put('day', side, (G + W + G, 88), '낮')
put('calm', side, (G + W + G, 88 + side[1] + G), '조용한 밤')
for i, (what, name) in enumerate((('night-near', '밤 전투, 가까이'), ('day-near', '낮, 가까이'), (line, ''))): put(what, low, (G + i * (low[0] + G), 88 + H + G), name)
sheet.save(os.path.join(folder, f'sheet-{turn}.jpg'), quality=90)
print(sheet.size)
