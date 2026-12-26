"""The plan of the battleship for the director: rooms by name, guns with what they reach, the main ways, the plan before beside it, a corner drawn large, numbers, and why things stand where they stand.
   python3 tools/range/greatbase/sheet_plan.py <file of measure.mjs> <out.png> <title>"""
import json, math, os, sys, time
from PIL import Image, ImageDraw, ImageFont

data, out, title = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
font = lambda size, bold=False: ImageFont.truetype(os.path.expanduser('~/.fonts/Pretendard-SemiBold.otf'), size)
S = 2
PAPER, INK, SOFT, SAND = (236, 230, 220), (40, 34, 28), (112, 100, 88), (214, 194, 160)
OUTER, HEAVY, STONE, FLOOR, STEP = (44, 42, 41), (70, 68, 66), (128, 120, 110), (244, 241, 235), (214, 208, 196)
ROOM = {'power': (250, 226, 170), 'sleep': (206, 219, 240), 'food': (208, 230, 196), 'work': (238, 212, 192), 'care': (222, 236, 238), 'guns': (226, 220, 214)}
THING = {'heart': ((214, 120, 30), '발전기'), 'fuelTank': ((150, 104, 44), ''), 'refinery': ((186, 90, 40), '정제'), 'bed': ((96, 128, 190), ''), 'hospital': ((70, 160, 170), ''), 'smelter': ((170, 70, 40), '제련'), 'workbench': ((150, 84, 110), ''), 'researchBench': ((104, 96, 170), ''),
         'stove': ((196, 80, 60), ''), 'freezerRack': ((120, 176, 206), ''), 'materialRack': ((150, 146, 138), ''), 'gearRack': ((110, 116, 84), ''), 'pebbleBoard': ((130, 110, 90), '')}
GOODS = {'ore': (176, 96, 60), 'steel': (120, 130, 142), 'stone': (170, 166, 156), 'component': (90, 120, 110)}
GUN = {'rail': ((60, 120, 205), '레일건'), 'autocannon': ((52, 142, 84), '기관포'), 'rockets': ((206, 62, 40), '로켓'), 'thermite': ((228, 140, 24), '테르밋포'), 'pulse': ((140, 90, 210), '펄스'), 'prism': ((255, 226, 90), '거울탑'), 'light': ((255, 244, 190), '빛줄기 포')}
SMALL = {'turrets': ((250, 250, 250), '기본 포탑'), 'flames': ((240, 96, 160), '화염 포탑'), 'mortars': ((120, 120, 120), '박격포')}
im = Image.new('RGB', (10, 10)); W = 2360
H = 3000
im = Image.new('RGB', (W * S, H * S), PAPER)
d = ImageDraw.Draw(im, 'RGBA')
def text(x, y, s, size, fill=INK, anchor=None): d.text((x * S, y * S), s, font=font(int(size * S)), fill=fill, anchor=anchor)
def rect(x, y, w, h, fill, line=None, width=1): d.rectangle([x * S, y * S, (x + w) * S - 1, (y + h) * S - 1], fill=fill, outline=line, width=int(width * S))


def cells(o): return data['after']['sizes'].get(o['def'], [1, 1])
def ship(m, ox, oy, k, names=True, ways=True, crop=None, detail=True):
    """Draws a plan; ox, oy is where tile x0, y0 comes to lie, k = size of a tile."""
    at = lambda x, y: (ox + x * k, oy + y * k)
    mods = [q['at'] for q in m['modules']]
    for x, y in mods: rect(*at(x, y), 9 * k, 9 * k, FLOOR)
    built = {(b['x'], b['y']): b['def'] for b in m['plan']['built']}
    on = lambda x, y: any(a <= x < a + 9 and b <= y < b + 9 for a, b in mods)
    # Rooms take a colour from what stands in them: flood from each name.
    if m['draft']:
        tint = {'발전기': 'power', '정제소·연료': 'power', '빛줄기': 'power', '침실 여덟 칸': 'sleep', '부엌·식당': 'food', '재배실': 'food', '제련·작업': 'work', '광석': 'work', '앞 작업실': 'work', '병실': 'care', '연구': 'care', '앞 창고': 'work', '탄약': 'guns', '꼬리 포실': 'guns', '뱃머리': 'guns'}
        def fill(sx, sy, colour):
            todo, seen = [(sx, sy)], set()
            while todo:
                p = todo.pop()
                if p in seen or p in built or not on(*p): continue
                seen.add(p); rect(*at(*p), k, k, colour); todo += [(p[0] + a, p[1] + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]
        for name, x, y in m['draft']['names']: fill(math.floor(x), math.floor(y), ROOM[tint.get(name, 'guns')])
        for o in m['plan']['room']:
            if o['def'] == 'bed': fill(o['x'], o['y'], ROOM['sleep'])
    if detail:
        for x, y in m['plan']['steps']: rect(*[v + .12 * k for v in at(x, y)], .76 * k, .76 * k, STEP, (176, 166, 150), .5)
        for c in m['plan']['crops']: rect(*[v + .06 * k for v in at(c['x'], c['y'])], .88 * k, .88 * k, (112, 168, 84) if c['def'] == 'potato' else (168, 134, 96))
        stock = dict(m['plan']['stock'])
        for o in m['plan']['room']:
            if o['def'] == 'rig': continue
            w, h = cells(o); w, h = (h, w) if o.get('turned') else (w, h)
            colour = THING.get(o['def'], ((150, 150, 150), ''))[0]
            if o['def'] == 'materialRack':
                have = stock.get(f"{o['x']},{o['y']}") or {}
                colour = next((GOODS[g] for g in have if g in GOODS), (206, 160, 60) if m['draft'] else (150, 146, 138))
            rect(*[v + .08 * k for v in at(o['x'], o['y'])], (w - .16) * k, (h - .16) * k, colour, (60, 50, 42), .5)
    for (x, y), what in built.items():
        edge = any(not on(x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1))
        if 'oor' in what: rect(*at(x, y), k, k, FLOOR); rect(*[v + .1 * k for v in at(x, y)], .8 * k, .8 * k, (196, 132, 62), (90, 56, 24), .6)
        else: rect(*at(x, y), k, k, OUTER if edge else HEAVY if what.startswith('concrete') else STONE)
    for g in m['guns']:
        colour, _ = GUN[g['id']]
        x, y = at(g['x'], g['y'])
        if g['id'] in ('pulse', 'prism'): d.ellipse([(x + .1 * k) * S, (y + .1 * k) * S, (x + .9 * k) * S, (y + .9 * k) * S], fill=colour, outline=(20, 18, 16), width=int(max(1, .08 * k) * S)); continue
        rect(x + .08 * k, y + .08 * k, (g['w'] - .16) * k, (g['h'] - .16) * k, colour, (20, 18, 16), max(.7, .08 * k))
        if g['id'] != 'light':
            cx, cy, a = *at(g['cx'], g['cy']), g['angle']
            d.line([cx * S, cy * S, (cx + math.cos(a) * 1.35 * k) * S, (cy + math.sin(a) * 1.35 * k) * S], fill=(20, 18, 16), width=int(.22 * k * S))
    for kind, (colour, _) in SMALL.items():
        for x, y in m['plan'][kind]:
            x, y = at(x, y); d.ellipse([(x + .14 * k) * S, (y + .14 * k) * S, (x + .86 * k) * S, (y + .86 * k) * S], fill=colour, outline=(20, 18, 16), width=int(max(1, .08 * k) * S))
    if ways and m['draft']:
        for key, colour, off in (('ore', (176, 40, 30), 0), ('meal', (28, 120, 48), .12), ('fuel', (180, 110, 0), -.12)):
            p = [at(x + .5 + off, y + .5 + off) for x, y in m['ways'][key]]
            d.line([(a * S, b * S) for a, b in p], fill=(*colour, 220), width=int(.2 * k * S), joint='curve')
            for (a, b), r in ((p[0], .3), (p[-1], .42)): d.ellipse([(a - r * k) * S, (b - r * k) * S, (a + r * k) * S, (b + r * k) * S], fill=colour, outline=(255, 255, 255), width=S)
    if names and m['draft']:
        for name, x, y in m['draft']['names']:
            x, y = at(x, y); size = max(15, .92 * k); w = d.textlength(name, font=font(int(size * S))) / S
            d.rounded_rectangle([(x - w / 2 - 5) * S, (y - size * .66) * S, (x + w / 2 + 5) * S, (y + size * .66) * S], radius=5 * S, fill=(255, 255, 255, 215))
            text(x, y, name, size, INK, 'mm')


new, old = data['after'], data['before']
box = lambda m: (min(q['at'][0] for q in m['modules']), min(q['at'][1] for q in m['modules']), max(q['at'][0] for q in m['modules']) + 9, max(q['at'][1] for q in m['modules']) + 9)
stamp = time.strftime('%H:%M', time.gmtime(time.time() + 9 * 3600))
text(36, 22, f'{title} · {stamp}', 42)
# The new plan, large.
K = 36
x0, y0, x1, y1 = box(new)
OX, OY = 46 - x0 * K, 150 - y0 * K
ship(new, OX, OY, K)
x = 36
for colour, name in [*GUN.values(), *SMALL.values()]:
    d.ellipse([x * S, 92 * S, (x + 20) * S, 112 * S], fill=colour, outline=(20, 18, 16), width=2 * S); text(x + 27, 89, name, 20); x += 27 + d.textlength(name, font=font(20 * S)) / S + 22
for colour, name in (((176, 40, 30), '광석→강철→작업대'), ((28, 120, 48), '밭→화덕→침대'), ((180, 110, 0), '정제→연료통→발전기'), ((206, 160, 60), '포 옆 탄약 선반'), (STEP, '사격 발판'), ((196, 132, 62), '문')):
    rect(x, 94, 24, 16, colour, (60, 50, 42), .6); text(x + 31, 89, name, 20); x += 31 + d.textlength(name, font=font(20 * S)) / S + 22
y = OY + y1 * K + 26
# Before, small; a corner, large.
k = 11.5
text(36, y, '전 (배치 2, 되돌아온 것)', 24)
ship(old, 46 - box(old)[0] * k, y + 40 - box(old)[1] * k, k, names=False, ways=False)
cy = y + 40 + 28 * k + 26
text(36, cy, '모서리 확대: 벽 3×3, 안쪽 2×2에 포, 바깥 ㄴ자는 벽', 24)
c = 46
ax, ay = 52 - 18, 0 - 0
corner = Image.new('RGB', (1, 1))
# South-east corner of the bow: autocannon on the inner tiles, the outer wall runs on before it on both sides.
bx, by, n = max(q['at'][0] for q in new['modules']) + 9 - 7, None, 7
last = max(new['modules'], key=lambda q: q['at'][0])['at']
by = last[1] + 9 - 6
gx, gy = 46, cy + 42
keep = im.crop((0, 0, 1, 1))
layer = Image.new('RGB', im.size, SAND); hold, d0 = im, d
im = layer; d = ImageDraw.Draw(im, 'RGBA')
ship(new, gx - bx * c, gy - by * c, c, names=False, ways=False)
# Seven tiles of the ship and one of the ground.
piece = im.crop((int(gx * S), int(gy * S), int((gx + 8 * c) * S), int((gy + 7 * c) * S)))
im, d = hold, d0
im.paste(piece, (int(gx * S), int(gy * S)))
gun = next(g for g in new['guns'] if g['id'] == 'autocannon' and g['x'] >= bx and g['y'] >= by)
fx, fy = gx + (gun['x'] - bx) * c, gy + (gun['y'] - by) * c
d.rectangle([fx * S, fy * S, (fx + 3 * c) * S, (fy + 3 * c) * S], outline=(220, 30, 30), width=4 * S)
text(gx + 8 * c + 20, gy + 6, '빨간 네모 = 벽 덩어리 3×3', 21)
for i, s in enumerate(('초록 = 기관포 2×2 (둘째 줄)', '검정 = 바깥벽 한 겹.', '괴물이 벽 두 겹을 뚫어야', '포가 멈춘다.', '포는 두 벽 너머로 쏜다.', '바깥벽 위에는 작은 포탑.', '안쪽 바닥에서 장전한다.')): text(gx + 8 * c + 20, gy + 44 + i * 31, s, 21, SOFT)
# Fields of fire of each kind.
RX, r = 800, 5.7
text(RX, y, '무기마다 닿는 땅 (색 하나 = 포 한 문)', 24)
SHADES = [(64, 134, 214), (222, 122, 40), (86, 158, 84), (170, 84, 176), (206, 178, 44), (70, 170, 178)]
KIND = [('rail', '레일건'), ('autocannon', '기관포'), ('thermite', '테르밋포'), ('rockets', '로켓'), ('pulse', '펄스'), ('turret', '기본 포탑'), ('flame', '화염 포탑'), ('mortar', '박격포')]
edge = 12
fw, fh = (x1 - x0 + 2 * edge) * r, (y1 - y0 + 2 * edge) * r
for i, (key, name) in enumerate(KIND):
    fx, fy = RX + (i % 2) * (fw + 22), y + 40 + (i // 2) * (fh + 44)
    lx, ly = fx + (edge - x0) * r, fy + (edge - y0) * r
    pane = Image.new('RGB', (int(fw * S), int(fh * S)), SAND); p = ImageDraw.Draw(pane, 'RGBA')
    seen = {}
    for j, tiles in enumerate(new['reach'][key]):
        for a, b in tiles: seen.setdefault((a, b), []).append(j)
    for (a, b), js in seen.items():
        q, t = (a - x0 + edge) * r * S, (b - y0 + edge) * r * S
        colour = SHADES[js[0] % 6] if len(js) == 1 else (104, 58, 44)
        p.rectangle([q, t, q + r * S, t + r * S], fill=(*colour, 200))
    im.paste(pane, (int(fx * S), int(fy * S)))
    for a, b in (q['at'] for q in new['modules']): rect(lx + a * r, ly + b * r, 9 * r, 9 * r, (52, 48, 44))
    n, o = new['cover'][key], old['cover'].get(key, [0, 0, 0])
    count = len(new['reach'][key])
    text(fx, fy + fh + 4, f"{name} {count}문  벽 앞 2칸 {o[0]}→{n[0]}%  ·  3~6칸 {o[1]}→{n[1]}%", 19)
# Numbers and reasons.
TX = RX + 2 * fw + 66
text(TX, y, '걷는 거리 (칸, 게임의 길 찾기로)', 24)
NAMES = {'ore': '광석→강철→작업대', 'turret': '작업대→포탑 자리', 'meal': '밭→화덕→침대', 'fuel': '정제→연료통→발전기', 'alarm': '침대→가까운 벽', 'alarmAll': '침대→벽 전체 평균', 'shells': '탄약 선반→큰 포', 'shellsWorst': '탄약→가장 먼 큰 포', 'sick': '벽→병실 침대', 'repair': '벽→수리용 돌·강철'}
ty = y + 40
for a, b in zip(old['chains'], new['chains']):
    text(TX, ty, NAMES[a['id']], 20); worse = b['sum'] > a['sum'] + .5
    text(TX + 236, ty, f"{a['sum']:.0f} → {b['sum']:.0f}", 20, (170, 50, 30) if worse else (30, 110, 50)); ty += 29
text(TX, ty, '문에서 문까지 막힌 곳', 20); text(TX + 236, ty, f"{len(old['stuck'])} → {len(new['stuck'])}군데", 20, (30, 110, 50)); ty += 29
ty += 14
worst = lambda m, f: min(round(q[f] * 100) for q in m['hold'])
text(TX, ty, '여덟 방향 중 가장 약한 곳 (벽에서 6칸)', 20); ty += 30
for name, f in (('곧게 쏘는 포 둘 이상', 'two'), ('가장 좋은 포를 잃은 뒤', 'without'), ('넓게 때리는 포', 'area')): text(TX, ty, name, 20, SOFT); text(TX + 236, ty, f"{worst(old, f)} → {worst(new, f)}%", 20, (30, 110, 50)); ty += 29
ty += 22
text(TX, ty, '왜 여기 서 있나', 24); ty += 40
WHY = ['1  발전기: 배 한가운데. 괴물이 노리는 것이라', '   바깥벽에서 멀리 둔다.', '2  연료통·정제소: 발전기 둘레와 바로 옆 방.', '3  큰 포: 배 끝 모서리의 둘째 줄. 두 벽 너머로 쏜다.', '4  레일건 셋: 뱃머리·배꼬리·위쪽. 구역이 서로 다르다.', '5  로켓·테르밋: 넘겨 쏘니 안쪽 벽 위.', '6  침실: 바깥벽에서 먼 안쪽, 한 칸에 침대 하나.', '   그래서 가까운 벽까지 10칸을 뛴다.', '7  부엌: 침실 바로 아래, 재배실 바로 옆.', '8  제련·작업대: 광부가 드나드는 두 문 옆.', '9  둘째 작업대: 뱃머리 쪽 포탑을 위해 앞에 하나 더.', '10 격벽: 뱃머리·앞 창고·배꼬리를 문으로 잠근다.', '', '걸리는 점', '·  작업대에서 포탑까지는 두 칸 멀어졌다.', '·  레일건은 배 아래쪽 가운데에 못 닿는다.', '·  자다가 가장 먼 자리까지 17초쯤 뛴다.', '·  첫 어둠 나흘은 정제한 연료로 채워야 버틴다.', '   날것 그대로면 사흘쯤이다.', '·  큰 포의 사거리는 아직 어림값이다.']
for s in WHY: text(TX, ty, s, 19.5); ty += 28
# What is left after the prologue: the generator's module and the one left of it.
py = gy + 7 * c + 34
text(36, py, '프롤로그 뒤에 남는 두 칸 (밝은 곳)', 24)
ship(new, 46 - x0 * k, py + 40 - y0 * k, k, names=False, ways=False)
stay = [q['at'] for q in new['modules'][:2]]
for a, b in (q['at'] for q in new['modules'][2:]): rect(46 + (a - x0) * k, py + 40 + (b - y0) * k, 9 * k, 9 * k, (236, 230, 220, 190))
for a, b in stay: d.rectangle([(46 + (a - x0) * k) * S, (py + 40 + (b - y0) * k) * S, (46 + (a - x0 + 9) * k) * S, (py + 40 + (b - y0 + 9) * k) * S], outline=(220, 30, 30), width=3 * S)
for i, s in enumerate(('발전기 칸과 그 왼쪽 침실 칸.', '이제 게임의 시작처럼 두 칸이 나란하다. 침실은 시작에 없다.')): text(36, py + 52 + 28 * k + i * 30, s, 21, SOFT)
bottom = int(max(ty + 20, py + 28 * k + 130, y + 40 + 4 * (fh + 44)))
im = im.crop((0, 0, W * S, bottom * S)).resize((W, bottom), Image.LANCZOS)
im.save(out, optimize=True); print(im.size)
