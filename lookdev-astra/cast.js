'use strict';
function rifle(firing) {
  plate(-18, -4, 14, 9, 2, ['#cf8051', '#884225', '#502516'], 1);
  plate(-7, -5, 20, 9, 1, dark, 1);
  poly([0, 4, 6, 4, 8, 11, 2, 12], '#262e35', '#0b0f10', 1.5);
  plate(10, -3, 15, 5, 1, steel, 1);
  plate(23, -4, 6, 7, 1, dark, 0);
  box(9, -3, 7, 4, '#b66334');
  box(-2, -8, 9, 3, '#17222e');
  box(-1, -8, 6, 1, '#d6d0af');
  if (firing) flash(29, 0, 0.64);
}
const furColors = [
  ['#be7c49', '#924e2b', '#4a291f'],
  ['#ca905c', '#986543', '#5f3624'],
  ['#956949', '#613c30', '#3f2320'],
  ['#db9654', '#a05d38', '#582d1c'],
];
const scarves = ['#fb5531', '#efaf3c', '#3ce1cb', '#ec663d'];
function otterFace(id, combat, blink) {
  const fur = furColors[id],
    outline = '#1b1113';
  for (let s of sides) {
    dot(13 * s, -9, 5.2, fur[0], outline, 1.6);
    dot(13 * s, -9, 2.9, '#663325');
  }
  oval(0, 0, 17, 15, radial(6, -10, 25, ...fur), outline, 1.9);
  oval(2, 5, 14.7, 9.8, vertical(-3, 18, '#eda865', '#ffe7b0', '#b57c54'));
  for (let s of sides) {
    const x = s * 9 + 3;
    if (!blink) {
      oval(x, -1, 2.45, 3.05, '#110f16', '#3e2218', 0.6);
      dot(x + 0.67, -2.2, 0.91, '#fff');
    } else arc(x, -2, 2.3, 0.3, PI - 0.3, outline, 1.3);
    oval(x - 1, 4, 2.9, 1.35, '#d16b45aa');
  }
  for (let s of sides) {
    oval(5 + s * 3.4, 5, 5.6, 4.3, '#fff1ce');
    arc(5 + s * 2.1, 6.1, 2.14, 0, PI, '#49261d', 1);
    for (let i = 0; i < 3; i++) {
      const v = 4 + i * 2;
      line([5 + s * 7, v, 5 + s * (17 - i), v - 2 + i * 1.9], '#211119', 1.45);
      line([5 + s * 7, v, 5 + s * (17 - i), v - 2 + i * 1.9], '#f5e8bb', 0.75);
    }
  }
  oval(5, 3, 3.7, 2.5, '#211921');
  oval(5.6, 2, 1.5, 0.7, '#e3bf9f');
  if (combat) {
    // Ear cut-outs leave the silhouette and eyes clear.
    poly(
      [-17, -5, -15, -14, -8, -19, 4, -20, 13, -17, 17, -10, 16, -5, 6, -7, -8, -5, -12, 1, -17, 1],
      vertical(-20, 20, '#a6b6b4', '#465e70', '#1a2934'),
      '#0c111a',
      1.7,
    );
    line([-14, -13, -6, -18, 5, -18, 12, -15], '#d6d9c6', 1.1);
    poly([-1, -19, 4, -19, 6, -7, 1, -7], scarves[id]);
    line([-11, -6, 6, -8, 18, -6], '#0c111a', 3.2);
    line([-11, -7, 6, -9, 18, -7], '#b6c3b8', 1);
    round(-19, -9, 7, 13, 3, '#4f6370', '#101518', 1.6);
    box(-18, -5, 5, 3, scarves[id]);
  } else {
    arc(0, 0, 14, 3.44, 5.76, fur[0], 2);
    if (id === 0 || id === 3) {
      line([-16, -6, 4, -11, 16, -7], '#38251f', 3.6);
      for (let x of [-3, 8]) {
        round(x - 5, -15, 10, 8, 3, vertical(-15, 8, '#7db7ba', '#182935'), '#392319', 2);
        line([x - 3, -12, x + 1, -14], '#b3f7ff', 1);
      }
    }
  }
}
const heads = furColors.map((_, id) =>
  [false, true].map((b) => [false, true].map((k) => bake(55, 48, () => otterFace(id, b, k)))),
);
function otter(f, id, x, y, dir, walk, shot) {
  const battle = f.armed[id],
    t = f.t * 4 + id * 1.7,
    step = sin(t * 3) * walk;
  const fur = furColors[id],
    cloth = battle ? steel : ochre,
    accent = scarves[id];
  const a = atan2(y, x);
  place(x, y + 11, a, () => {
    shadow(17, 0, 47, 19, 0.85);
    shadow(32, 0, 52, 15, 0.42);
  });
  shadow(x, y + 18, 32, 12);
  place(
    x,
    y,
    0,
    () => {
      const dy = 3 * sin(t) + step * 4;
      c.beginPath();
      c.moveTo(-3, 16);
      c.bezierCurveTo(-18, 24, -32, 20 + dy, -35, 9 + dy);
      c.bezierCurveTo(-22, 15 + dy, -18, 6, -8, 3);
      c.closePath();
      ink(vertical(9, 14, ...fur), '#170f10', 1.7);
      for (let a of sides) oval(7 * a, 19 + a * step * 4, 6, 5, fur[2], '#18171a', 1.6);
      place(0, sin(t) * 0.9 - abs(step) * 3, 0, () => {
        round(-18, 0, 13, 17, 3, '#68432a', '#160f13', 1.7);
        round(-13, -5, 26, 25, 8, vertical(-4, 24, ...cloth), '#10151d', 2);
        line([-8, 6, -8, 16, 9, 16, 9, 5], '#273943', 3);
        line([-10, 2, 0, 5, 12, 1], accent, 5);
        poly([-8, 1, -20, 5, -24, 12, -17, 10, -18, 14, -8, 10], accent, '#2c1b1d', 1.2);
        for (let s of sides) {
          oval(s * 12, 9, 5, 7, cloth[1], '#1a1519', 1.6);
          dot(s * 12, 14, 4.6, fur[1], '#180f13', 1.6);
        }
        place(0, -10, walk * 0.045 * sin(t * 3) - 0.06, () => {
          heads[id][+battle][+(t % 15 < 0.43)]();
        });
        if (battle) {
          place(14 - shot * 3, 10, [-0.73, 0.31, -0.12, -0.48][id] + sin(t) * 0.04, () => {
            rifle(false);
            for (let s of [-8, 11]) dot(s, 4, 4.3, '#573427', '#111318', 1.5);
            if (shot) flash(29, 0, 0.7);
          });
        } else {
          box(-4, 9, 8, 7, '#405364');
          bolt(0, 10, 1);
        }
      });
      glow(-7, -4, 24, 27, f.power ? '#ff91311d' : '#ffae3830');
    },
    dir * 1.04,
    1.04,
  );
}
// A body is a series of overlapping bony shields around exposed red muscle.
// Each hooked leg has its own contact point and a matching shadow caster.
function creature(x, y, a, s, t, phase, grip = false) {
  const legs = [],
    joints = [];
  const stride = t * 5 + phase;
  for (let i = 0; i < 4; i++)
    for (let d of sides) {
      const k = stride + i * 2.1 + d * 1.5;
      const fx = i * 13 - 17;
      const knee = [fx + (i - 1.65) * 13 + sin(k) * 5, d * ([28, 41, 39, 24][i] + 4 * cos(k))];
      const toe = [
        grip && i === 0 ? -54 : fx + (i - 1.7) * 22 + sin(k) * 12,
        d * ([17, 26, 31, 18][i] + cos(k) * 9),
      ];
      legs.push({ base: [fx, d * 7], knee, toe, d, i });
      joints.push([
        x + s * (knee[0] * cos(a) - knee[1] * sin(a)),
        y + s * (knee[1] * cos(a) + knee[0] * sin(a)),
      ]);
    }
  return { x, y, a, s, stride, legs, joints, grip };
}
function claw(x, y, u, v, w, ivory = false) {
  const len = hypot(u - x, v - y);
  place(x, y, atan2(v - y, u - x), () => {
    poly(
      [-w * 0.45, 0, w, -w, len * 0.79, -w * 0.36, len, 0, len * 0.68, w * 0.58, 0, w * 0.84],
      ivory ? '#b9a996' : '#34252f',
      '#080812',
      1.55,
    );
    poly([1, 0, w, -w, len * 0.79, -w * 0.36, len, 0, len * 0.23, -w * 0.18], ivory ? '#fff4c8' : '#a69387');
    poly([0, w * 0.6, w * 0.6, 0, len, 0, len * 0.68, w * 0.58], ivory ? '#683c39' : '#14121d');
  });
}
function anatomy(m) {
  const t = m.stride;
  for (const { base, knee, toe, d, i } of m.legs) {
    claw(...base, ...knee, 5 - i * 0.5);
    claw(...knee, ...toe, 3.8 - i * 0.5, i === 0);
    dot(...knee, 3.1, '#551b27', '#15111b', 1.4);
    dot(knee[0], knee[1] - 1.5, 1.4, '#d4ad86');
    line([...base, knee[0], knee[1] - 4 * d, toe[0], toe[1] + d * 6], '#ac3535', 1);
    claw(knee[0], knee[1], knee[0] + 8, knee[1] + d * 9, 2.4);
  }
  for (let d of sides)
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(15, d * 5);
      c.bezierCurveTo(
        44,
        d * (24 - i * 7),
        63,
        d * (-16 + i * 9) + 15 * sin(t * 0.4),
        85 + i * 7,
        d * (11 - i * 11) + 23 * cos(i + t * 0.35),
      );
      ink(null, '#140f19', 3.6 - i);
      ink(null, i === 0 ? '#b74b41' : '#805453', 1);
    }
  oval(2, 0, 39, 15, '#360e1d', '#0a0a12', 3);
  for (let i = 6; i >= 0; i--) {
    const x = i * 9 - 14,
      r = 18 - i * 1.88,
      y = sin(t + i) * i * 1.3;
    place(x, y, 0.14 * cos(t * 0.54 + i), () => {
      oval(0, 0, 10, r, vertical(-r, r * 2, '#260e1b', '#a33135', '#631729', '#170e19'), '#120a14', 1.6);
      for (let d of sides)
        place(
          0,
          0,
          0,
          () => {
            poly(
              [-8, 0, -7, -r * 0.61, 0, -r, 12, -r * 1.19, 4, -r * 0.52, 3, -1],
              vertical(-r, r, '#eee0bf', '#786c72', '#231e2b'),
              '#120d17',
              1.3,
            );
            line([-7, -r * 0.6, 1, -r * 0.94, 9, -r * 1.12], '#eddbc2', 1);
            line([-5, -r * 0.35, -1, -r * 0.68, 4, -r * 0.79], '#271627', 1.5);
            poly([-5, -r * 0.7, 0, -r * 0.89, 7, -r * 1.05, -1, -r * 0.61], '#e5d3b6a3');
            poly([-6, -r * 0.2, -7, -r * 0.59, -3, -r * 0.56, 0, -r * 0.07], '#1b101d88');
            dot(-3, -r * 0.54, 0.95, '#e69268');
          },
          1,
          d,
        );
      poly([-9, 0, -4, -4, 8, 0, -4, 4], '#d9c39c', '#2b1118', 1.5);
      dot(-3, 0, 1.7, '#74262a');
    });
  }
  place(-24 + 2 * sin(t * 1.7), 0, 0, () => {
    oval(-3, 0, 16, 16, '#4b1223', '#100b10', 2);
    oval(-9, 0, 11, 13, '#0a070e', '#dc4339', 2.5);
    for (let d of sides)
      place(
        0,
        0,
        0,
        () => {
          const open = sin(t * 2) * 5;
          poly(
            [9, 0, 10, -11, 15, -19, -2, -16, -12, -11, 1, -8],
            vertical(-19, 15, '#f6dfac', '#8b6964', '#32192b'),
            '#120c12',
            1.6,
          );
          claw(-6, -11, -24, -16 + open, 4.5, true);
          claw(-24, -16 + open, -32, -2, 2.7, true);
          for (let i = 0; i < 6; i++) {
            const x = -20 + i * 3.5;
            poly([x, -11, x + 4, -10, x + 1, -2 - (i % 2) * 4], '#ffeecc', '#4c1b21', 0.8);
          }
          for (let j = 0; j < 3; j++) {
            const x = -1 + j * 3.6,
              y = -5 - j * 2;
            dot(x, y, 2.4, '#100912');
            dot(x, y, 1.65, '#ff4736');
            dot(x - 0.4, y, 0.8, '#fff1a3');
          }
        },
        1,
        d,
      );
    line([-10, -6, -5, 0, -10, 6], '#720c15', 1.5);
    glow(2, 0, 17, 17, '#ff131950');
  });
}
// Store paired albedo and shadow sprites. Interpolate the illumination, never the opacity of a creature.
const cycle = 24,
  atlas = new Map();
function pose(m) {
  const phase = Math.round((m.stride / TAU) * cycle) % cycle;
  const key = phase + (m.grip ? cycle : 0);
  if (!atlas.has(key)) {
    const body = creature(0, 0, 0, 1, 0, (phase * TAU) / cycle, m.grip);
    const normal = bake(222, 126, () => anatomy(body));
    const darkBody = bake(222, 126, () => {
      normal();
      blend('source-atop', () => {
        box(-111, -63, 222, 126, grad(-60, 0, 85, 0, '#0a0a15aa', '#030810dd', '#03050cef'));
        for (let j = 0; j < 6; j++)
          for (let a of sides)
            line([j * 9 - 19, a * (11 - j), j * 9 - 12, a * (17 - j * 1.8)], '#86454b', 0.72);
      });
    });
    atlas.set(key, { normal, darkBody });
  }
  return atlas.get(key);
}
function drawBeast(f, m) {
  let lit = m.grip ? 0.51 : 0.015;
  for (const l of f.lamps) {
    const dx = m.x - l.x,
      dy = m.y - l.y;
    lit = max(lit, ease(0.89, 0.982, cos(atan2(dy, dx) - l.a)) * ease(530, 155, hypot(dx, dy)) * l.level);
  }
  place(
    m.x,
    m.y,
    m.a,
    () => {
      shadow(5, 6, 67, 29);
      for (const { knee, toe } of m.legs) line([0, 3, knee[0], knee[1] + 5, ...toe], '#00040ba0', 6);
      const { normal, darkBody } = pose(m);
      darkBody();
      fade(lit, () => normal());
      if (m.grip) glow(-34, 0, 50, 40, '#ff522743');
      for (let d of sides) {
        dot(-25, d * 5, 1.55, '#ff3c26');
        glow(-25, d * 5, 9, 9, '#ff171472');
      }
    },
    m.s,
  );
}
