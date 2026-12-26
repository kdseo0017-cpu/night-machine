"""The outlines of hulls.mjs, all in one scale, with the ship before them: python3 tools/range/greatbase/sheet_hulls.py <hulls.json> <out.png> <title>"""
import json, os, sys, time
from PIL import Image, ImageDraw, ImageFont

hulls, out, title = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
font = lambda size: ImageFont.truetype(os.path.expanduser('~/.fonts/Pretendard-SemiBold.otf'), size)
SAND, BLACK, INK = (196, 160, 112), (14, 13, 12), (60, 42, 24)
K, S, PAD = 12, 2, 30  # pixels to a tile, drawn S times as large
old = [(0, 0), (-9, 0), (9, -1), (0, -9), (9, -10), (18, -8), (18, 1), (27, -4), (36, -1)]
rows = hulls + [dict(name='앞의 나 전함 2', modules=old, w=54, d=20, x=-9, y=-10, id='', yes=True)]
W = PAD * 2 + max(max(r['w'] for r in rows), 72) * K
GUNS = [('rails', '레일건', (150, 205, 255), 1.0), ('rockets', '로켓', (232, 74, 44), 1.0), ('thermite', '테르밋포', (255, 168, 40), .85), ('autocannon', '기관포', (245, 236, 210), .75), ('pulse', '펄스', (176, 120, 240), .55), ('beam', '빛줄기와 거울탑', (255, 255, 255), .7)]
armed = any(r.get('guns') for r in rows)
TOP = 122 if armed else 80
H = TOP + sum(r['d'] * K + 100 for r in rows)
im = Image.new('RGB', (W * S, H * S), SAND)
d = ImageDraw.Draw(im)
stamp = time.strftime('%m-%d %H:%M', time.gmtime(time.time() + 9 * 3600))
d.text((PAD * S, 18 * S), f'{title} · {stamp}', font=font(34 * S), fill=INK)
if armed:
    x = PAD
    for _, name, colour, r in GUNS:
        d.ellipse([(x) * S, (84 - r * 8) * S, (x + r * 16) * S, (84 + r * 8) * S], fill=colour, outline=BLACK, width=2 * S)
        d.text(((x + 22) * S, 71 * S), name, font=font(20 * S), fill=INK)
        x += 22 + d.textlength(name, font=font(20 * S)) / S + 26
y0 = TOP
for i, r in enumerate(rows):
    d.text((PAD * S, y0 * S), f"{i + 1 if r['id'] else ''}  {r['name']}   모듈 {len(r['modules'])}개 · {r['w']} x {r['d']}칸".strip(), font=font(24 * S), fill=INK)
    y1 = y0 + 50
    box = lambda x, y, w, h: d.rectangle([(PAD + (x - r['x']) * K) * S, (y1 + (y - r['y']) * K) * S, (PAD + (x + w - r['x']) * K) * S, (y1 + (y + h - r['y']) * K) * S], fill=BLACK)
    has = lambda x, y: any(mx <= x < mx + 9 and my <= y < my + 9 for mx, my in r['modules'])
    for x, y in r['modules']:
        box(x, y, 9, 9)
        for px in (x, x + 5.6):
            if not has(px + 1.7, y - 1): box(px, y - 0.5, 3.4, 1)
            if not has(px + 1.7, y + 9.5): box(px, y + 8.5, 3.4, 1)
    # The seam along which the pair is torn off.
    pair = [(0, 0), (-9, 0)]
    for x, y in pair:
        for dx, dy, line in ((0, -1, (x, y, x + 9, y)), (0, 9, (x, y + 9, x + 9, y + 9)), (9, 0, (x + 9, y, x + 9, y + 9)), (-1, 0, (x, y, x, y + 9))):
            for t in range(9):
                cx, cy = x + (t + .5 if dx == 0 else dx + .5), y + (t + .5 if dy == 0 else dy + .5)
                if has(cx, cy) and not any(a <= cx < a + 9 and b <= cy < b + 9 for a, b in pair):
                    a = (line[0] + (t if dx == 0 else 0), line[1] + (t if dy == 0 and dx != 0 else 0))
                    e = (a[0] + (1 if dx == 0 else 0), a[1] + (0 if dx == 0 else 1))
                    d.line([((PAD + (p[0] - r['x']) * K) * S, (y1 + (p[1] - r['y']) * K) * S) for p in (a, e)], fill=(214, 90, 40), width=3 * S)
    for key, _, colour, size in GUNS:
        for n, g in enumerate((r.get('guns') or {}).get(key, [])):
            gx, gy = (g['x'], g['y']) if isinstance(g, dict) else g
            px, py, q = (PAD + (gx - r['x']) * K) * S, (y1 + (gy - r['y']) * K) * S, (1.5 if key == 'beam' and n == 0 else .5 if key == 'beam' else size) * K * S
            d.ellipse([px - q, py - q, px + q, py + q], fill=colour)
    y0 = y1 + r['d'] * K + 50
im.resize((W, H), Image.LANCZOS).save(out)
print(W, H)
