#!/usr/bin/env python3
"""Mean brightness of the rooms in a screenshot, and the night-raid / day-peace ratio the brief asks for (~12%).

usage: python3 tools/roomlight.py night.png placeA.png [camNightX camNightY camDayX camDayY]
The pictures must be 1920x1080 shots of the big map at tilt 90.
"""
import sys
from PIL import Image

ROWS = [
    '          #####         ', 'T##########x..#########T', '#.b.b.b.b.#...#m.srr.#.#', '#.b.b.b.b.#.L.#m.....#s#',
    '#.........#...#......#.#', '#...tt....#..x#.....x#.#', '#.........#...#......#.#', '#########D##D##......#s#',
    '#.......#.....##D#####.#', '#.fffff.#...GGG......D.#', '#s......D...GGG..##D##.#', '#.fffff.#...GGG..#x.x#s#',
    '#.......#........#x..#.#', '###########M....########', '#xxx..k.ww.#....#......#', '#..........#....#.RRRR.#',
    '#..tt......D....D.....s#', '#.......xx.#....#x.....#', '#.......xx.#.s..#x...xx#', 'T######################T',
]
PX = 36


def room_mean(path, cam, skip_generator=True):
    im = Image.open(path).convert('RGB')
    total = [0.0, 0.0, 0.0]
    n = 0
    px = im.load()
    for y, row in enumerate(ROWS):
        for x, c in enumerate(row):
            if c in ' #TMD':
                continue
            if skip_generator and c == 'G':
                continue
            x0 = round(960 + (x - cam[0]) * PX)
            y0 = round(540 + (y - cam[1]) * PX)
            for j in range(4, PX - 4, 4):
                for i in range(4, PX - 4, 4):
                    r, g, b = px[x0 + i, y0 + j]
                    total[0] += r; total[1] += g; total[2] += b
                    n += 1
    r, g, b = (t / n for t in total)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b, (r, g, b)


def patch(path, box):
    im = Image.open(path).convert('RGB').crop(box).resize((1, 1), Image.BOX)
    return im.getpixel((0, 0))


if __name__ == '__main__':
    night, day = sys.argv[1], sys.argv[2]
    a = [float(v) for v in sys.argv[3:7]] or [17.2, 10, 15, 10]
    ln, cn = room_mean(night, (a[0], a[1]))
    ld, cd = room_mean(day, (a[2], a[3]))
    print(f'rooms night raid : {ln:6.2f}  rgb {tuple(round(v) for v in cn)}')
    print(f'rooms day peace  : {ld:6.2f}  rgb {tuple(round(v) for v in cd)}')
    print(f'ratio            : {100 * ln / ld:5.1f} %   (target about 12 %)')
    # open ground well away from the machine and the lights (top-left corner of the picture)
    print('ground night  :', '#%02x%02x%02x' % patch(night, (40, 40, 300, 200)))
    print('ground day    :', '#%02x%02x%02x' % patch(day, (40, 40, 300, 200)))
