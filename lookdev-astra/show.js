'use strict';
const screenCanvas = document.getElementById('view'),
  hud = document.getElementById('hud');

const grain = surface(W, H);
into(grain, () => {
  const data = c.createImageData(W, H);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = rand(0, 255);
    data.data.set([v, v, v, 255], i);
  }
  c.putImageData(data, 0, 0);
});
const readyTimes = [5.56, 6.63, 6.8, 5.47];
const brake = { start: null, lost: 0 };
function frame(n, t) {
  const day = n === 1,
    lever = n === 2,
    siege = n === 3,
    escape = n === 4;
  const black = escape ? ease(5.4, 7, t) : 0,
    broken = siege || (escape && t > 1.1);
  const power = siege ? 1 : lever ? ease(0.9, 1.55, t) : 0;
  const anchor = lever ? ease(1.2, 5.9, t) : power;
  const stopped = escape && brake.start !== null;
  const stalled = stopped ? t - brake.start : 0;
  const speed = stopped ? 0 : lever ? 1 - ease(0.9, 1.6, t) : 1 - power;
  // Integrate the deceleration so the links and the road stop at the same instant.
  const q = clamp((t - 0.9) / 0.7);
  const travel =
    (lever ? min(0.9, t) + 0.7 * (q - q ** 3 + 0.5 * q ** 4) : t - brake.lost - stalled) *
    83 *
    (siege ? 0 : 1);
  const light = siege ? 1 : lever ? ease(5.9, 6.16, t) : 0;
  const home = rooms.map((_, i) => (lever ? 1 - ease(0.93 + i * 0.131, 1.01 + i * 0.131, t) : 1 - power));
  const armed = readyTimes.map((ready) => siege || (lever && t >= ready));
  const f = {
    day,
    stopped,
    stalled,
    lever,
    siege,
    escape,
    black,
    broken,
    power,
    anchor,
    speed,
    travel,
    t,
    home,
    armed,
    beasts: [],
    lamps: [],
    leak: escape && broken ? 1 - black : 0,
    pulse: 0.55 + 0.3 * sin(t * 4) + 0.14 * cos(t * 6),
  };
  f.guns = gunPositions.map(([u, v], i) => {
    const a0 = v < 0 ? -PI / 2 : PI / 2;
    const scan = [-2.77, 2.68, 0.39, -0.425][i] + sin(t * 0.71 + i * 3.6) * (siege ? 0.116 : 0.32);
    const x = CX + u,
      y = CY + v,
      level = light;
    const age = (t + (i === 2 ? 0 : 0.34)) % 1.36;
    const recoil = age < 0.6 ? 1 - ease(0.02, 0.19, age % 0.2) : 0;
    const range = 181 + 65 * ease(0.04, 0.64, age) * ease(1.36, 0.64, age) + recoil * 5;
    const a = mix(a0, scan, siege ? 1 : lever ? ease(4.4, 6, t) : 0);
    const k = siege && i >= 2 && age < 0.6 ? 1 - ease(0.045, 0.14, age % 0.2) : 0;
    f.lamps.push({ x: x + 32 * cos(a), y: y + 32 * sin(a), a, level, size: i < 2 ? 0.9 : 1 });
    return { x, y, a, k, level, age, range };
  });
  if (siege) {
    const add = (x, y, a, s, p, g = false) => f.beasts.push(creature(x, y, a, s, t, p, g));
    add(133 + 31 * sin(t * 1.7), 65 + 9 * cos(t), 3.55 + 0.16 * cos(t * 2), 0.98, 3);
    add(1188 + 38 * cos(t * 1.33), 249 + 34 * sin(t), 0.55 + 0.3 * cos(t), 1.48, 0);
    add(1124 + 43 * sin(t * 1.44), 118 + 11 * sin(t * 4), -0.66 + 0.16 * sin(t * 3), 0.91, 4);
    add(1044 + 31 * sin(t * 2), 343 + 13 * cos(3 * t), -0.23 + 0.24 * sin(t * 2), 1.19, 1);
    add(1203 + 36 * sin(t * 1.14), 446 + 18 * cos(t * 3), 0.22 + 0.18 * sin(t * 2), 1.27, 4);
    add(1122 + 29 * cos(t), 592 + 9 * cos(4 * t), 0.54, 0.86, 3);
    for (let i of [2, 3]) {
      const g = f.guns[i],
        d = i === 2 ? 1 : -1;
      add(g.x + g.range * cos(g.a), g.y + g.range * sin(g.a), -d * 0.33 + 0.13 * sin(t * 6), 1.07, i);
    }
    const bite = 11 * cos(t * 5);
    add(917 + bite, 265, 0.45 + 0.1 * sin(t * 5), 1, 1, true);
    add(841 - 43 * sin(t * 1.24) + 5 * cos(t * 5), 342, -0.06, 0.96, 2, true);
    add(929 - bite, 435, -0.61 + 0.08 * cos(t * 5), 1.1, 4, true);
  }
  if (escape && black < 1) f.beasts.push(creature(876 - 132 * ease(1.1, 5, t), 342, 0.04, 1, t, 0, true));
  return f;
}
function crew(f) {
  const t = f.t;
  const posts = [
    [-120, 89],
    [-126, -66],
    [123, -69],
    [113, 65],
  ];
  const defense = [
    [-133, 4],
    [131, -54],
    [115, 3],
    [84, 92],
  ];
  posts.forEach(([x, y], i) => {
    let dx = x,
      dy = y,
      walk = 0,
      dir = i === 0 ? -1 : 1;
    if (f.siege) [dx, dy] = defense[i];
    if (f.lever) {
      const slot = -61 + 61 * i;
      const ready = readyTimes[i];
      const across = ready - [4.45, 4.76, 4.42, 4.08][i];
      const faceRack = ease(0.9, across, t);
      const arrive = ease(across, ready - 4, t);
      const leave = ease(ready + 0.03, ready + 0.5, t);
      const deploy = ease(ready + 0.5, ready + 1.42, t);
      dx = mix(mix(x, slot, arrive), defense[i][0], leave);
      dy = mix(mix(y, 106, faceRack), defense[i][1], deploy);
      walk = sin((faceRack + arrive + leave + deploy) * PI) ** 2;
      if (t > across && t < ready) dir = i < 2 ? 1 : -1;
      if (t >= ready - 4 && t < ready) {
        const progress = (t - ready + 4) / 4;
        box(slot - 18, 139, 36, 3, '#152730');
        box(slot - 18, 139, progress * 36, 3, '#9aeeef');
      }
    } else if (f.day || f.escape) {
      dx += sin(t * 1.57 + i) * 3;
      dy += cos(t * 2 + i) * 2;
      if (f.escape && t > 1.1 && t < 5.5) dx -= ease(2, 4, t) * max(0, x) * 0.18;
    }
    const shot = f.siege && i > 0 && (t + [0, 0.6, 0, 0.29][i]) % 1.03 < 0.1 ? 1 : 0;
    otter(f, i, dx, dy, dir, walk, shot);
  });
}
function render(n, t) {
  const f = frame(n, t);
  into(screenCanvas, () => {
    box(0, 0, W, H, '#000');
    drawWaste(f);
    place(CX, CY, 0, () => {
      exhaust(f);
      drawShip(f);
      crew(f);
    });
    for (const m of f.beasts) {
      if (f.black > 0) {
        c.save();
        c.beginPath();
        c.rect(0, 0, m.x + 110 - f.black * 199, H);
        c.clip();
        drawBeast(f, m);
        c.restore();
      } else drawBeast(f, m);
    }
    if (f.siege) {
      sparks(878, 243, t, 34, 1, -0.44);
      sparks(809, 349, t, 53, 1.1, 0.25);
      sparks(886, 456, t, 24);
      glow(807, 349, 67, 66, '#fa370f88');
    }
    place(CX, CY, 0, () => gunEffects(f));
    air(f);
    if (f.stopped) {
      const radius = mix(540, 1, ease(0, 15, f.stalled));
      box(0, 0, W, H, radial(CX, CY, radius, '#00000000', '#00000000', '#000000'));
      if (f.stalled >= 15) box(0, 0, W, H, '#000');
    }
    box(0, 0, W, H, radial(CX, CY, 762, '#00000000', '#00000000', '#0000003d', '#000000b9'));
    fade(0.07, () => blend('overlay', () => c.drawImage(grain, 0, 0)));
  });
  display(f);
}
const buttons = [...document.querySelectorAll('nav button')];
const handle = document.getElementById('handle');
handle.onclick = () => {
  select(2);
  handle.blur();
};
let mode = 3,
  startTime = 0,
  paused = false,
  elapsed = 0;
function select(n) {
  brake.start = null;
  brake.lost = 0;
  handle.disabled = n === 4;
  mode = n;
  elapsed = 0;
  paused = false;
  startTime = performance.now();
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === n - 1));
}
buttons.forEach(
  (b, i) =>
    (b.onclick = () => {
      select(i + 1);
      b.blur();
    }),
);
onkeydown = (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if ('1234'.includes(e.key)) select(+e.key);
  if (e.key.toLowerCase() === 'h') {
    document.body.classList.toggle('clean');
    if (paused) render(mode, elapsed);
  }
  if (e.code === 'KeyS' && mode === 4 && elapsed >= 7 && brake.start === null && !paused)
    brake.start = elapsed;
  if (e.code === 'Space') {
    e.preventDefault();
    paused = !paused;
    startTime = performance.now() - elapsed * 1000;
    render(mode, elapsed);
  }
};
function releaseBrake() {
  if (brake.start === null || elapsed - brake.start >= 15) return;
  brake.lost += elapsed - brake.start;
  brake.start = null;
  if (paused) render(mode, elapsed);
}
onkeyup = (e) => {
  if (e.code === 'KeyS') releaseBrake();
};
onblur = releaseBrake;
function tick(now) {
  if (!paused) {
    elapsed = max(0, (now - startTime) * 0.001);
    render(mode, elapsed);
  }
  requestAnimationFrame(tick);
}
select(3);
requestAnimationFrame(tick);
