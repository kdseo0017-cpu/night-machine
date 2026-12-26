"""Weak spots before and after, and how each kind of great gun shares the round: python3 tools/range/greatbase/sheet_cover.py <cover.json> <out.png> <title> <name of the layout before> <name of the one after>"""
import json, os, sys, time
from PIL import Image, ImageDraw, ImageFont

data, out, title = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
font = lambda size: ImageFont.truetype(os.path.expanduser('~/.fonts/Pretendard-SemiBold.otf'), size)
SAND, HULL, INK, FLOOR = (205, 178, 138), (24, 23, 22), (52, 38, 24), (58, 55, 51)
S, PAD, EDGE = 2, 28, 12
GUNS = [('rails', '레일건', (150, 205, 255), 1.15), ('rockets', '로켓', (232, 74, 44), 1.15), ('thermite', '테르밋포', (255, 168, 40), 1.0), ('autocannon', '기관포', (90, 200, 120), .95), ('flames', '화염 포탑', (255, 112, 180), .62), ('turrets', '기본 포탑', (255, 255, 255), .55), ('pulse', '펄스', (176, 120, 240), .62), ('mortars', '박격포', (190, 190, 190), .5), ('beam', '빛줄기', (255, 255, 255), 1.5), ('prisms', '거울탑', (255, 255, 255), .8)]
mods = data['after']['modules']
x0, y0 = min(x for x, _ in mods) - EDGE, min(y for _, y in mods) - EDGE
w, h = max(x for x, _ in mods) + 9 + EDGE - x0, max(y for _, y in mods) + 9 + EDGE - y0
BIG = 11
W = PAD * 3 + 2 * w * BIG
small = (W - PAD * 5) / 4 / w
LINE = lambda k: int(h * k)
H = 150 + LINE(BIG) + 100 + 2 * (LINE(small) + 100) + 70
im = Image.new('RGB', (W * S, H * S), (232, 218, 194))
d = ImageDraw.Draw(im, 'RGBA')
text = lambda x, y, s, size, fill=INK: d.text((x * S, y * S), s, font=font(size * S), fill=fill)
stamp = time.strftime('%m-%d %H:%M', time.gmtime(time.time() + 9 * 3600))
text(PAD, 16, f'{title} · {stamp}', 34)


def ship(ox, oy, k, m, cells, dots, scale=1.0):
    at = lambda x, y: ((ox + (x - x0) * k) * S, (oy + (y - y0) * k) * S)
    d.rectangle([at(x0, y0), at(x0 + w, y0 + h)], fill=SAND)
    for (x, y), colour in cells:
        if x0 <= x < x0 + w and y0 <= y < y0 + h:
            a, b = at(x, y), at(x + 1, y + 1)
            d.rectangle([a, (b[0] - 1, b[1] - 1)], fill=colour)
    for x, y in m['modules']: d.rectangle([at(x, y), at(x + 9, y + 9)], fill=HULL)
    for x, y in m['modules']: d.rectangle([at(x + .5, y + .5), at(x + 8.5, y + 8.5)], fill=FLOOR)
    for key, _, colour, r in GUNS:
        if key not in dots: continue
        for g in m['dots'][key]:
            gx, gy = (g['x'], g['y']) if isinstance(g, dict) else ((g[0], g[1]) if key in ('beam', 'prisms') else (g[0] + .5, g[1] + .5))
            c, q = at(gx, gy), r * k * S * scale
            d.ellipse([c[0] - q, c[1] - q, c[0] + q, c[1] + q], fill=colour, outline=(15, 14, 13), width=max(1, int(k * S * .12)))


x = PAD
for key, name, colour, r in GUNS:
    q = max(5, r * 9)
    d.ellipse([x * S, (76 - q) * S, (x + 2 * q) * S, (76 + q) * S], fill=colour, outline=(15, 14, 13), width=2 * S)
    text(x + 2 * q + 6, 64, name, 19)
    x += 2 * q + 6 + d.textlength(name, font=font(19 * S)) / S + 24
RED = lambda n: (196, 24, 20, 235) if n == 0 else (226, 74, 52, 200) if n == 1 else None
ALL = [g[0] for g in GUNS]
for i, (key, name) in enumerate((('before', f'전: {sys.argv[4]}'), ('after', f'후: {sys.argv[5]}'))):
    m, ox = data[key], PAD + i * (w * BIG + PAD)
    n = m['report']['1-2']
    text(ox, 100, name, 25)
    ship(ox, 138, BIG, m, [((a, b), RED(s)) for a, b, s in m['weak'] if RED(s)], ALL)
    y = 138 + LINE(BIG) + 10
    text(ox, y, f"벽 앞 2칸: 기본 포탑·기관포가 겹쳐 지키는 땅 {n['guns2']}%  ·  불길이 닿는 땅 {n['flame']}%", 21)
    text(ox, y + 28, f"기본 포탑 {len(m['dots']['turrets'])}  ·  화염 {len(m['dots']['flames'])}  ·  기관포 {len(m['dots']['autocannon'])}  ·  펄스 {len(m['dots']['pulse'])}  ·  레일건 {len(m['dots']['rails'])}", 21)
y = 138 + LINE(BIG) + 76
SHADES = [(64, 134, 214), (222, 122, 40), (86, 158, 84), (170, 84, 176), (206, 178, 44), (70, 170, 178)]
KINDS = [('rockets', 'rockets', '로켓 4 · 전', 'before'), ('rockets', 'rockets', '로켓 4 · 후', 'after'), ('thermite', 'thermite', '테르밋포 6 · 전', 'before'), ('thermite', 'thermite', '테르밋포 6 · 후', 'after'),
         ('rail', 'rails', '레일건 3', 'after'), ('pulse', 'pulse', '펄스 6', 'after'), ('autocannon', 'autocannon', '기관포 4', 'after'), ('prism', 'prisms', '빛줄기 (거울탑 2)', 'after')]
for i, (kind, dots, name, when) in enumerate(KINDS):
    ox, oy = PAD + (i % 4) * (w * small + PAD), y + (i // 4) * (LINE(small) + 100)
    k = data[when]['kinds'][kind]
    count, cells = {}, {}
    for n, s in enumerate(k['sets']):
        for a, b in s:
            count[(a, b)] = count.get((a, b), 0) + 1
            cells[(a, b)] = SHADES[n % len(SHADES)] + (190,)
    cells = {c: (250, 246, 236, 210) for c in cells} if kind == 'prism' else {c: (70, 24, 20, 225) if count[c] > 1 else v for c, v in cells.items()}
    text(ox, oy, name, 23)
    ship(ox, oy + 34, small, data[when], list(cells.items()), [dots] + (['beam'] if kind == 'prism' else []), 1.7)
    text(ox, oy + 40 + LINE(small), f"벽 앞 2칸 {k['rings'][0]}% · 3~6칸 {k['rings'][1]}% · 7~12칸 {k['rings'][2]}%", 18)
y += 2 * (LINE(small) + 100) + 4
NOTES = [['빨강 = 약한 곳: 벽에서 6칸 안, 작은 포가 하나만 닿거나(연함) 하나도 닿지 않는 땅(진함).', '아래 지도: 포 한 문마다 다른 색, 같은 종류끼리 겹치면 어두운 갈색. 기관포 한 문은 기본 포탑 둘로 셈했다.', '로켓은 벽에서 4칸 넘게 들여 세웠고, 테르밋포는 바깥벽 바로 뒤에 세워 서로의 안 닿는 자리를 메운다.'],
         ['기본 포탑·화염·박격포의 사거리는 게임의 값. 큰 포의 사거리는 아직 정해지지 않아 어림한 값:', '레일건 24, 로켓 5~15, 테르밋 4~12, 기관포 15, 펄스 16, 빛줄기는 거울탑에서 30칸.', '레일건·기관포·펄스는 벽에 막힌다. 로켓·테르밋·박격포는 넘겨 쏜다.']]
for c, lines in enumerate(NOTES):
    for n, line in enumerate(lines): text(PAD + c * (W - 2 * PAD) * .545, y + n * 28, line, 17)
im.resize((W, H), Image.LANCZOS).save(out)
print(W, H)
