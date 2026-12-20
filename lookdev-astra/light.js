'use strict';
// Layers of oxide, pitting and flaked enamel. Neutral grey leaves the underlying paint alone.
function patina() {
  const s = surface(700, 640);
  const pits = weather(700, 640, [
    [88, 0.32],
    [22, 0.26],
    [9, 0.18],
    [4, 0.22],
    [2, 0.27],
    [1, 0.5],
  ]);
  into(s, () => {
    const im = c.createImageData(700, 640);
    for (let i = 0; i < pits.length; i++) {
      const a = 128 + pits[i] * 68;
      im.data.set([a, a, a, 255], i * 4);
    }
    c.putImageData(im, 0, 0);
    for (let i = 0; i < 11000; i++) {
      const x = rand(0, 700),
        y = rand(0, 640),
        r = rand(1, 4);
      line([x, y, x + r, y - r * 0.5], pick(['#00000091', '#f3eee880', '#2c130188']), rand(0.3, 1.1));
    }
  });
  return s;
}
const wear = patina(),
  hull = surface(720, 650, 1.5),
  shadeMap = surface(720, 650);
const rooms = [
  [-151, -174, 105, 156],
  [0, -167, 111, 116],
  [146, -148, 119, 146],
  [-174, 48, 112, 126],
  [15, 133, 178, 129],
  [183, 66, 135, 131],
];
function lighting(f) {
  into(shadeMap, () => {
    c.translate(360, 325);
    box(-360, -325, 720, 650, f.day ? '#c3d2df' : '#537284');
    for (let i = 0; i < rooms.length; i++) {
      const [x, y, w, h] = rooms[i];
      fade(f.home[i], () =>
        blend('lighter', () => {
          pool(x, y, w * 1.5, h * 1.5, '#e8742c');
          pool(x, y, w, h, '#fc9c31');
        }),
      );
    }
    blend('lighter', () => {
      for (let a of sides) {
        for (let b of sides) pool(a * 235, b * 220, 134, 120, f.day ? '#616670' : '#578b98');
        pool(a * 268, 0, 72, 265, '#386388');
      }
      pool(0, 0, 149, 145, '#ff8136');
      pool(178, 0, 129, 108, f.leak ? '#ff9931' : '#426685');
    });
  });
  // Apply material wear before attenuation.
  c.save();
  blend('overlay', () => c.drawImage(wear, -350, -320));
  blend('multiply', () => c.drawImage(shadeMap, -360, -325));
  c.restore();
}
function lamps(f) {
  for (let i = 0; i < rooms.length; i++) {
    const [x, y, w, h] = rooms[i];
    plate(x - 14, y - 6, 28, 10, 3, dark, 2);
    fade(f.home[i], () => {
      round(x - 10, y - 3, 20, 5, 2, '#fffacd');
      glow(x, y, w, h, '#ff822956');
      glow(x, y, 47, 54, '#ff8c2e78');
      glow(x, y, 21, 16, '#ffb02eff');
    });
  }
}
function flash(x, y, k) {
  if (k <= 0) return;
  place(
    x,
    y,
    0,
    () => {
      glow(0, 0, 105, 109, '#ff4d1399');
      glow(5, 0, 50, 43, '#ff8a15d0');
      poly(
        [-4, 0, 6, -8, 4, -26, 14, -7, 36, -12, 24, -4, 66, 1, 21, 6, 28, 14, 13, 7, 8, 19, 7, 6],
        '#ff8c1c',
      );
      poly([-5, 0, 13, -4, 10, -15, 18, -4, 46, 1, 14, 4, 4, 10, 5, 5], '#fffecd');
      glow(6, 0, 23, 18, '#ffffaa');
    },
    k,
  );
}
function sparks(x, y, t, count, size = 1, angle = 0) {
  seed = 91 + floor(x);
  place(x, y, angle, () =>
    blend('lighter', () => {
      for (let i = 0; i < count; i++) {
        const life = (t * rand(1.6, 3.1) + rand()) % 1;
        const a = rand(-1.66, 1.66),
          v = rand(10, 109) * size;
        const u = cos(a) * life * v,
          h = sin(a) * life * v + life * life * 18;
        fade(1 - life * life, () => {
          line([u, h, u + cos(a) * v * 0.09, h + sin(a) * v * 0.09], '#ff7b29', 1.55);
          dot(u, h, rand(0.5, 1.35), '#fffca1');
        });
      }
    }),
  );
}
function gunEffects(f) {
  f.guns.forEach(({ x, y, a, k, level }, i) =>
    place(x - CX, y - CY, a, () => {
      fade(level, () => {
        glow(36, 0, 69, 65, '#b5f6ff55');
        glow(36, 0, 29, 28, '#ffebb3a0');
        dot(34, 0, 4, '#ffffee');
        glow(34, 0, 6, 54, '#fff7d081');
      });
      if (i < 2 || !f.siege) return;
      const { age, range } = f.guns[i];
      if (age < 0.61) {
        const q = age % 0.2;
        const u = 65 + q * (range - 70) * 6;
        fade(1 - ease(0.11, 0.16, q), () =>
          blend('lighter', () => {
            line([u - 31, 1, u + 42, 1], grad(u - 31, 1, u + 42, 1, '#ffac2500', '#ffeec1'), 1.5);
            line([u - 31, 1, u + 42, 1], '#ff70271a', 5);
          }),
        );
        sparks(63, 1, f.t, 11, 0.7);
      }
      flash(64, 0, k * 1.45);
    }),
  );
}
const soot = bake(
  128,
  128,
  () => {
    for (let i = 0; i < 33; i++) pool(rand(-30, 30), rand(-30, 30), rand(13, 39), rand(15, 35), '#bcb9b34d');
  },
  1,
);
function exhaust(f) {
  seed = 120;
  for (let d of sides)
    for (let i = 0; i < 25; i++) {
      const life = (f.t * 0.76 + i * 0.083) % 1;
      const x = d * (rand(145, 182) + life * 29),
        y = 278 + life * 144;
      fade((1 - life) * (0.13 + 0.31 * f.speed) * (1 - f.black), () =>
        place(x, y, life, () => soot(), 0.32 + 0.6 * life),
      );
    }
}
function plateLayer(f) {
  // The multiply and overlay passes run on opaque pixels. Restore coverage once.
  for (const d of sides) for (const j of sides) crawler(f, d, j);
  shell();
  if (f.broken) ruined(238, 0);
  else intact(238, 0);
  rackItems(f);
  for (let i = 0; i < 4; i++) {
    const [x, y] = gunPositions[i];
    outrigger(x, y, f.anchor);
    if (f.black !== 1) shadow(x, y + 12, 64, 61);
    pivot(x, y);
  }
}
const coverage = surface(hull.width, hull.height);
let lastHull;
function drawShip(f) {
  if (f.black !== 1) {
    shadow(0, 21, 464, 376);
    shadow(0, 20, 503, 423);
  }
  if (f.black !== 1) round(-283, -208, 566, 450, 25, '#040911c0');
  const state = [
    f.day,
    f.black === 1,
    f.broken,
    Math.round(f.anchor * 32),
    !!f.leak,
    ...f.home.map((k) => Math.round(k * 9)),
    ...f.armed,
  ].join('/');
  if (lastHull !== state)
    into(hull, () => {
      lastHull = state;
      c.clearRect(0, 0, 720, 650);
      c.translate(360, 325);
      plateLayer(f);
      into(coverage, () => {
        c.globalCompositeOperation = 'copy';
        c.drawImage(hull, 0, 0);
      });
      lighting(f);
      blend('destination-in', () => c.drawImage(coverage, -360, -325, 720, 650));
    });
  c.drawImage(hull, -360, -325, 720, 650);
  if (f.speed || f.stopped) for (const d of sides) for (const j of sides) crawler(f, d, j, true);
  for (const { x, y, a, k } of f.guns)
    place(x - CX, y - CY, a, () => {
      if (f.black !== 1) shadow(18, 7, 60, 27, 0.8);
      gun(-k * 5, 0);
    });
  c.save();
  if (f.black === 1) {
    // Nothing beyond the physical hull can catch stray light during totality.
    path([
      -258, -230, -199, -230, -199, -263, 199, -263, 199, -230, 258, -230, 258, 230, 199, 230, 199, 272, -199,
      272, -199, 230, -258, 230,
    ]);
    c.clip();
  }
  lamps(f);
  for (let d of sides) {
    for (let j of sides) {
      const u = d * 245,
        v = j * 167;
      const alarm = f.power > 0.1 || f.broken;
      const color = alarm ? '#ff3622' : '#83ebff';
      box(u - 2, v - 6, 4, 12, color);
      fade(0.78 + 0.22 * sin(8 * f.t), () => glow(u, v, 55, 53, color + '80'));
      glow(u, v, 9, 17, color + 'ca');
      // Travelling pulses mark the transfer to the defensive circuit.
      for (let i = 0; i < 7; i++) {
        const p = f.lever ? ease(1.37 + i * 0.54, 1.65 + i * 0.54, f.t) : f.power;
        fade(p, () => {
          const x = d * (56 + 26 * i),
            y = j * (54 + 24 * i);
          glow(x, y, 56, 50, '#23b8ff18');
          if (f.lever)
            fade(1 - ease(1.7 + i * 0.54, 2.52 + i * 0.54, f.t), () => {
              glow(x, y, 65, 74, '#389fea9c');
              glow(x, y, 29, 26, '#8cdcff94');
            });
        });
      }
    }
    box(145 * d - 7, 274, 14, 3, '#ff5034');
    glow(145 * d, 274, 26, 19, '#ff281d98');
    fade(f.speed * (1 - f.black), () => {
      box(152 * d - 9, -264, 18, 4, '#fafff3');
      glow(152 * d, -264, 49, 36, '#a1e8ffad');
    });
  }
  if (f.leak) {
    fade(f.leak, () => {
      glow(218, 0, 101, 86, '#ff7c1caa');
      glow(244, 0, 49, 38, '#ff902b9d');
      sparks(242, 4, f.t, 25, 0.9);
    });
  }
  c.restore();
  reactor(f);
}
// Short-lived ballistic debris. Age is relative to a shot, not the render frame.
function impact(x, y, a, age, spread, metal = false) {
  if (age < 0 || age > 0.54) return;
  const q = age / 0.54;
  seed = 870;
  fade(1 - q * q, () =>
    place(x, y, a, () => {
      fade(1 - ease(0, 0.23, age), () => {
        glow(0, 0, 99, 74, '#ff521998');
        glow(0, 0, 37, 29, '#ff9b4096');
        dot(0, 0, 8 * (1 - q), '#ffebb0');
      });
      for (let n = 0; n < 51; n++) {
        const theta = rand(-1.7, 1.7),
          v = rand(0.17, 1.4) * spread;
        const dx = v * cos(theta),
          dy = v * sin(theta);
        const px = dx * q,
          py = dy * q + 39 * q * q;
        if (n % 4) {
          const len = (1 - q) * 0.17;
          line([px, py, px + dx * len, py + dy * len], n % 3 ? '#ff7d2d' : '#ffe994', rand(0.5, 1.8));
          dot(px, py, 1.05, '#fff8b5');
        } else
          place(
            px,
            py,
            theta + q * 16,
            () => {
              poly([-5, -1, 0, -4, 6, 1, 2, 3], metal ? '#564233' : '#852835', '#0a0a10');
              line([-5, -1, 0, -4, 6, 1], metal ? '#ffe4b0' : '#ff6752', 1.25);
            },
            rand(0.4, 1.4),
          );
      }
    }),
  );
}
function air(f) {
  if (f.black === 1) return;
  seed = 851;
  fade(1 - f.black, () => {
    if (f.speed > 0)
      for (const d of sides) {
        for (let j = 0; j < 38; j++) {
          const life = (f.t * 1.5 + j * 0.137) % 1;
          const x = CX + d * (284 + rand(-20, 24) + life * 65);
          const y = CY + (j % 2 ? 222 : 62) + life * 135;
          fade(f.speed * (1 - life), () => {
            if (j % 2) fade(0.23, () => place(x, y, life, () => soot(), 0.3 + 0.46 * life));
            const r = rand(0.85, 2.8);
            oval(x, y, r, r * 0.61, '#101519');
            line([x - r, y, x, y - r * 0.63], '#988876', 1);
          });
        }
      }
    if (f.siege) {
      for (let j = 0; j < 120; j++) {
        const life = (f.t * 0.47 + j * 0.0763) % 1;
        const x = rand(790, 920) + life * rand(60, 301);
        const y = rand(147, 608) - life * 146 + sin(j + f.t) * 23;
        const u = rand(0.35, 1.65);
        fade(sin(life * PI) * rand(0.26, 0.98), () => {
          line([x, y, x + 1.9 * u, y - u * 1.6], j % 4 ? '#ffa14c' : '#fff2a8', u);
          if (j % 3 === 1) glow(x, y, 7, 7, '#ff531882');
        });
      }
      for (let i of [2, 3]) {
        const { a, x, y, range, age } = f.guns[i];
        if (age > 0.78) continue;
        const r = range - 30;
        const time = age - 0.065;
        impact(x + r * cos(a), y + r * sin(a), a, time < 0.4 ? time % 0.2 : time - 0.4, 125);
      }
    }
    if (f.escape) impact(CX + 243, CY, 0, f.t - 1.1, 188, true);
  });
}
