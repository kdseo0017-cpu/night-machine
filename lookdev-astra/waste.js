'use strict';
// Tileable basalt. Finite differences give the exposed, flaking faces a common grazing light.
function weather(w, h, octaves) {
  const map = new Float32Array(w * h);
  for (const [n, strength] of octaves) {
    const nx = Math.ceil(w / n),
      ny = Math.ceil(h / n);
    const grid = Float32Array.from({ length: nx * ny }, () => rand(-1, 1));
    for (let j = 0, i = 0; j < h; j++) {
      const v = (j * ny) / h,
        y = floor(v) * nx,
        y2 = (y + nx) % grid.length,
        b = ease(0, 1, v % 1);
      for (let k = 0; k < w; k++, i++) {
        const u = (k * nx) / w,
          x = floor(u),
          x2 = (x + 1) % nx,
          a = ease(0, 1, u % 1);
        map[i] += strength * mix(mix(grid[x + y], grid[x2 + y], a), mix(grid[x + y2], grid[x2 + y2], a), b);
      }
    }
  }
  return map;
}
function basalt() {
  const w = W,
    h = 1024;
  const s = surface(w, h);
  into(s, () => {
    const field = weather(w, h, [
      [205, 1],
      [72, 0.44],
      [28, 0.22],
      [11, 0.09],
      [5, 0.05],
      [2, 0.02],
    ]);
    const grit = weather(w, h, [
      [87, 0.5],
      [32, 0.26],
      [13, 0.16],
      [7, 0.12],
      [3, 0.08],
      [1, 0.04],
    ]);
    const heights = field.map((f, i) => abs(f + 0.15 * grit[i]) ** 0.48 * 42 + grit[i] * 9);
    const pixels = c.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const d = heights[i] - heights[(i + w + 1) % (w * h)],
        g = grit[i];
      const light = 108 + g * 58 + field[i] * 29 + rand(-14, 14) + max(-70, min(89, d * 27));
      const k = light * (0.39 + 0.61 * ease(0, 12, heights[i]));
      pixels.data.set([k * 0.92 + g * 22, k, k * 1.04 - g * 22, 255], 4 * i);
    }
    c.putImageData(pixels, 0, 0);
    for (const x of [CX - 279, CX + 279]) {
      box(x - 42, 0, 84, h, grad(x - 42, 0, x + 42, 0, '#08111600', '#09162465', '#0b181e88', '#0d182200'));
      for (let y = 0; y < h; y += 16) {
        for (let j = 0; j < 5; j++) {
          const a = x - 30 + j * 12,
            b = y - abs(j - 2) * 2;
          box(a, b, 10, 5, '#10182044');
          box(a, b, 10, 1, '#e8e9d62a');
        }
      }
    }
    for (let i = 0; i < 4900; i++) {
      const x = rand(0, w),
        y = rand(0, h),
        r = rand(0.4, 1.95);
      oval(x, y, r * 1.6, r, '#040e18aa');
      oval(x, y - r, r, r * 0.6, '#bab6a9aa');
    }
    for (let i = 0; i < 155; i++) {
      const x = rand(0, w),
        y = rand(20, h - 20),
        r = rand(2, 16) * (abs(x - CX) < 320 ? 0.37 : 1);
      for (let j = 0; j < 9; j++) {
        place(
          x + rand(-2, 2) * r,
          y + rand(-1, 1) * r,
          rand(-0.9, 0.7),
          () => {
            const a = rand(-0.45, 0.3);
            shadow(1, 1, 2.2, 1.4, 0.7);
            poly([-1, 0, -0.6, -0.61, 0.53, -0.64, 1, -0.15, 0.66, 0.44, -0.51, 0.68], '#28313a');
            poly(
              [-1, 0, -0.6, -0.61, 0.53, -0.64, a, 0.16, -0.52, 0.37],
              pick(['#868982', '#686f70', '#a09f99']),
            );
            poly([a, 0.16, 0.53, -0.64, 1, -0.15, 0.66, 0.44], '#4c5355');
            line([-1, 0, -0.6, -0.61, 0.5, -0.64], '#dadad788', 0.07);
          },
          rand(0.25, 1) * r,
        );
      }
    }
  });
  return s;
}
const stones = basalt();
const lightField = surface(W, H, 0.5);
const beamLength = 552;
// A soft penumbra around a hard core, with streaks in the scattering medium.
function cone(fog) {
  const s = surface(beamLength, 400);
  into(s, () => {
    const data = c.createImageData(s.width, s.height);
    for (let y = 0, i = 0; y < 400; y++)
      for (let x = 0; x < beamLength; x++, i += 4) {
        const slope = (y - 200) / (x + 24);
        const cosFall = ease(0.313, 0.287, abs(slope)) * 0.77 + 0.23 * ease(0.5, 0.25, abs(slope));
        const fall = ease(552, 210, x);
        let a = cosFall * fall * (1 + sin(slope * 40) * 0.048 + sin(slope * 127) * 0.021);
        if (fog) a *= 0.16 + 0.7 * ease(185, 0, x);
        data.data.set(fog ? [255, 249, 218, a * 215] : [246, 241, 204, a * 237], i);
      }
    c.putImageData(data, 0, 0);
  });
  return s;
}
const coneLight = cone(false),
  coneMist = cone(true);
const rayLayer = surface(W, H, 0.5);
function drawWaste(f) {
  if (f.black === 1) return;
  const dy = f.travel % 1024;
  c.drawImage(stones, 0, dy);
  c.drawImage(stones, 0, dy - 1024);
  into(lightField, () => {
    box(0, 0, W, H, f.day ? '#99adb9' : '#010206');
    pool(CX, CY, 607, 474, f.day ? '#b7c6cd' : '#2e4f68');
    for (const lamp of f.lamps) {
      const { x, y, a, level, size } = lamp;
      if (level <= 0) continue;
      into(rayLayer, () => {
        box(0, 0, W, H, '#000');
        place(x, y, a, () => c.drawImage(coneLight, 0, -200), size);
        // Project the animated silhouette away from each individual emitter.
        for (const m of f.beasts) {
          const dx = m.x - x,
            dy = m.y - y,
            dist = hypot(dx, dy);
          if (dist < 30 || dist > beamLength * size || cos(a - atan2(dy, dx)) < 0.76) continue;
          const projection = (u, v, r, len) => {
            const angle = atan2(v - y, u - x),
              spread = 1 + (len / dist) * 0.58;
            place(u, v, angle, () => {
              poly(
                [-2, -r, len, -r * spread, len, r * spread, -2, r],
                grad(0, 0, len, 0, '#000000', '#000000ee', '#00000000'),
              );
            });
          };
          projection(m.x, m.y, 22 * m.s, 407 * m.s);
          for (const [u, v] of m.joints) projection(u, v, 3 * m.s, 135 * m.s);
        }
      });
      fade(level, () => blend('lighter', () => c.drawImage(rayLayer, 0, 0, W, H)));
    }
    if (f.leak) {
      fade(f.leak, () =>
        place(CX + 205, CY, 0, () => {
          const k = grad(0, 0, 330, 0, '#ffd67a', '#ffa336', '#9e3a0000');
          poly([0, -18, 320, -134, 320, 150, 0, 20], k);
          poly([35, -14, 320, -81, 320, -30, 62, -3], '#02070cd6');
          poly([29, 12, 320, 91, 320, 110, 68, 25], '#050c1578');
          poly([10, 0, 278, 25, 278, 42, 24, 10], '#050b12aa');
        }),
      );
    }
  });
  blend('multiply', () => c.drawImage(lightField, 0, 0, W, H));
  for (const l of f.lamps)
    fade(l.level, () =>
      place(
        l.x,
        l.y,
        l.a,
        () => {
          blend('lighter', () => c.drawImage(coneMist, 0, -200));
        },
        l.size,
      ),
    );
  if (f.leak)
    fade(f.leak, () =>
      place(CX + 220, CY, 0, () => {
        blend('lighter', () =>
          poly(
            [0, -18, 295, -112, 295, 133, 0, 22],
            grad(0, 0, 295, 0, '#ffbd43cc', '#ff802f78', '#801b0000'),
          ),
        );
      }),
    );
  // Atmospheric particles travel with the ground, with extra scatter at the treads.
  seed = 79;
  for (let i = 0; i < 380; i++) {
    const x = (rand(0, W) + f.t * 5) % W,
      y = (rand(0, H) + f.travel * 0.9 + f.t * 14) % H;
    let strength = 0.13;
    for (const l of f.lamps) {
      const a = atan2(y - l.y, x - l.x);
      strength += l.level * ease(0.945, 0.975, cos(a - l.a)) * ease(500, 80, hypot(x - l.x, y - l.y));
    }
    const r = rand(0.45, 1.3);
    fade(rand(0.1, 0.9) * strength, () =>
      line([x, y, x + 0.75 * r, y + r * (1.4 + f.speed * 2)], '#fff4cb', r),
    );
  }
  if (f.black > 0) box(0, 0, W, H, 'rgba(0,0,0,' + f.black + ')');
}
