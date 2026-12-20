'use strict';
const sides = [-1, 1];
const gunPositions = [
  [-242, -218],
  [-242, 218],
  [242, -218],
  [242, 218],
];
function ribs(x, y, w, h, n) {
  for (let i = 0; i < n; i++) plate(x + (i * w) / n, y, w / n - 1, h, 1, steel, 1);
}
function fan(x, y, r) {
  dot(x, y, r + 3, '#101722', '#77848a', 1.5);
  dot(x, y, r, '#08121c', '#070d14', 3);
  for (let j = 0; j < 9; j++)
    place(x, y, (j * TAU) / 9, () => {
      poly(
        [0, 0, -3, -r * 0.75, 1, -r, 6, -r * 0.83, 2, 0],
        grad(-3, 0, 5, 0, '#101922', '#67757a', '#1f2d3b'),
      );
    });
  dot(x, y, r * 0.8, null, '#111920', 1.3);
  dot(x, y, r * 0.45, null, '#101a22', 1.6);
  bolt(x, y, r * 0.19);
}
function can(x, y, w, h, colors = ochre) {
  round(x, y, w, h, 3, grad(x, y, x + w, y, colors[2], colors[0], colors[1], colors[2]), '#060e15', 1.5);
  oval(x + w / 2, y + 1, w * 0.46, 2.4, colors[1], colors[0], 0.7);
  for (let i of [5, h - 6]) {
    box(x, y + i, w, 2, '#101d26');
    box(x + 1, y + i, w - 2, 0.6, '#b9bda8');
  }
}
function tread() {
  plate(-25, -8, 50, 15, 3, ['#51616a', '#2c3943', '#10181e'], 1);
  plate(-17, -5, 34, 9, 1, dark, 0);
  for (const d of sides) {
    line([d * 2, 2, d * 14, -1], '#6d7271', 2.3);
    bolt(d * 21, -1, 1.8);
  }
}
const link = bake(54, 22, tread);
function crawler(f, d, j, linksOnly = false) {
  place(d * 279, j * 141, 0, () => {
    if (linksOnly) {
      c.save();
      c.beginPath();
      c.rect(-15, -65, 30, 130);
      c.clip();
      for (let i = -5; i <= 4; i++) link(0, i * 16 + (f.travel % 16));
      box(-15, -65, 30, 130, vertical(-65, 130, '#050911cc', '#03091425', '#030914cd'));
      c.restore();
      return;
    }
    if (f.black !== 1) shadow(0, 10, 61, 160);
    plate(-25, -109, 50, 218, 12, dark, 4);
    c.save();
    c.beginPath();
    c.roundRect(-27, -108, 54, 216, 11);
    c.clip();
    for (let i = -8; i <= 7; i++) link(0, i * 16 + (f.travel % 16));
    box(-27, -108, 54, 216, vertical(-108, 216, '#02060be3', '#05091000', '#101c2500', '#010407ea'));
    c.restore();
    for (const s of sides) {
      plate(s * 20 - 5, -72, 10, 144, 3, dark);
      for (let i = -66; i < 72; i += 22) bolt(s * 20, i, 2.3);
    }
    for (const s of sides)
      place(0, 81 * s, 0, () => {
        plate(-29, -16, 58, 31, 7, steel, 4);
        plate(-26, -14, 52, 23, 5, ochre, 2);
        stripe(-17, -7, 34, 8);
        for (const z of sides) bolt(z * 21, -4, 2);
      });
  });
}
function driveEnd() {
  // The bow has two articulated dozer blades and a striped towing point.
  for (const d of sides)
    place(
      0,
      0,
      0,
      () => {
        plate(22, -269, 175, 52, 11, dark, 4);
        for (let j = 0; j < 6; j++) plate(45 + j * 23, -272, 18, 33, 3, steel);
        pipe([30, -258, 97, -258, 109, -247, 207, -247], 9);
        poly([10, -245, 14, -276, 151, -269, 206, -250, 196, -235, 26, -231], '#121d28', '#070c12', 3);
        poly(
          [14, -252, 16, -275, 150, -268, 205, -250, 196, -243, 146, -255],
          vertical(-275, 24, ...pale),
          '#080e12',
          2,
        );
        line([17, -274, 149, -267, 201, -250], '#fcf4cc', 1.5);
        for (let j = 0; j < 5; j++) {
          const x = 23 + j * 26,
            y = -274 + j * 1.37;
          line([x, y, x - 2, y + 18], '#13212f', 2);
          bolt(x + 6, y + 4, 1.45);
          bolt(x + 17, y + 5, 1.45);
        }
        plate(139, -265, 33, 19, 4, ochre);
        grill(145, -262, 21, 12, 3);
        plate(22, 223, 173, 49, 8, dark, 6);
        for (let i = 0; i < 3; i++) {
          can(28 + i * 20, 239, 18, 37, steel);
          grill(29 + i * 20, 259, 16, 14, 4);
        }
        fan(113, 255, 19);
        for (let i = 0; i < 2; i++) {
          const x = 147 + i * 27;
          plate(x - 1, 234, 25, 45, 5, steel, 4);
          ribs(x, 246, 23, 12, 5);
          plate(x + 1, 261, 21, 23, 4, dark);
          grill(x + 3, 267, 17, 15, 3);
        }
      },
      d,
      1,
    );
  plate(-34, -282, 68, 52, 9, steel, 6);
  plate(-24, -278, 48, 36, 6, ochre);
  for (let j = 0; j < 2; j++) line([-14, -259 + j * 9, 0, -267 + j * 9, 14, -259 + j * 9], '#27303a', 5);
  plate(-28, 224, 56, 50, 8, steel, 6);
  grill(-22, 240, 44, 26);
}
function tile(x, y, i, j) {
  const warm = rand() < 0.25;
  plate(
    x - 30,
    y - 27,
    60,
    54,
    2,
    warm ? ['#5d6873', '#4d5961', '#3c4851'] : ['#576975', '#435663', '#354753'],
    0,
  );
  const inset = chamfer(x - 26, y - 23, 52, 46, 5);
  poly(inset, '#080f1419', '#1d28344f', 1);
  for (const a of sides) for (const b of sides) bolt(x + a * 25, y + b * 21, 1.05);
  if ((abs(j) == 1 && abs(i) >= 2) || (abs(i) == 1 && abs(j) >= 2)) {
    grill(x - 17, y - 18, 34, 36, 12);
    for (let d of sides) box(x + d * 7, y - 18, 1, 36, '#182631');
  }
  for (let k = 0; k < 14; k++) {
    const u = rand(-27, 23),
      v = rand(-25, 23);
    line(
      [x + u, y + v, x + u + rand(-1, 6), y + v - rand(0, 6)],
      pick(['#d6ebf625', '#0a0f2038']),
      rand(0.25, 1.1),
    );
  }
}
function floorPlan() {
  box(-222, -198, 444, 396, '#0b141f');
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) tile(61 * i, 55 * j, i, j);
  // The four protected electrical conduits.
  for (let a of sides)
    for (let b of sides)
      place(
        0,
        0,
        0,
        () => {
          line([25, 25, 68, 68, 68, 104, 93, 129, 192, 129, 221, 158], '#040a10', 15);
          pipe([25, 25, 68, 68, 68, 104, 93, 129, 192, 129, 221, 158], 10, ['#0d1a22', '#425462', '#889497']);
          for (let i = 0; i < 4; i++) plate(103 + i * 24, 120, 6, 17, 1, steel, 1);
          plate(59, 78, 18, 10, 2, steel, 2);
        },
        a,
        b,
      );
  for (const d of sides) {
    pipe([-212, 187 * d, 212, 187 * d], 7);
    for (const s of sides) pipe([d * 208, 29 * s, d * 208, 185 * s], 7);
    line([-212, d * 23, -120, d * 23, -96, d * 47, -48, d * 47], '#dfab557d', 2);
    for (let i = 0; i < 6; i++) box(93 + i * 18, d * 25, 10, 2, '#ffcd8099');
    box(
      -217,
      d === 1 ? 132 : -194,
      434,
      62,
      vertical(
        d === 1 ? 132 : -194,
        62,
        ...(d === 1 ? ['#02081300', '#000711ef'] : ['#000711ef', '#02081300']),
      ),
    );
    for (const j of sides) shadow(d * 210, 110 * j, 58, 197, 0.85);
  }
  for (let j = 0; j < 3; j++) line([-166 + j * 15, -9, -158 + j * 15, 0, -166 + j * 15, 9], '#d9ce9d73', 3);
}
function bulkhead(x, y, w) {
  shadow(x + w / 2, y + 7, w * 0.78, 19);
  plate(x, y - 6, w, 13, 2, dark, 7);
  plate(x + 1, y - 6, w - 2, 8, 2, steel, 3);
  for (let j = 0; j < w; j += 33) plate(x + j, y - 7, 6, 11, 1, pale, 2);
}
function bunk(x, y, color) {
  shadow(x, y + 9, 37, 57);
  plate(x - 21, y - 42, 42, 83, 5, dark, 5);
  round(x - 17, y - 38, 34, 68, 5, '#b9b6a3', '#18202a', 1.3);
  round(x - 15, y - 38, 30, 17, 4, vertical(y - 38, 17, '#eee2c5', '#cfc4a9', '#726858'), '#5b5145');
  round(
    x - 18,
    y - 17,
    36,
    51,
    4,
    grad(x - 20, y, x + 18, y, '#16232c', ...color, '#182b37'),
    '#182129',
    1.5,
  );
  for (let a of sides)
    for (let i = 0; i < 5; i++) {
      const v = y - 12 + i * 8;
      line([x + 16 * a, v, x + rand(4, 13) * a, v + rand(-5, 5)], '#0f243a60', 1.2);
    }
  round(x - 18, y - 20, 36, 8, 3, color[0], '#23343e');
  plate(x - 20, y + 29, 40, 10, 2, steel);
  for (let a of sides) bolt(x + a * 15, y + 33);
}
function crate(x, y, w = 32, h = 26, metal = ochre) {
  shadow(x, y + 6, w * 0.9, h);
  plate(x - w / 2, y - h / 2, w, h, 4, metal, 5);
  for (let a of sides) box(x + a * w * 0.29 - 1.6, y - h / 2, 3.5, h + 3, '#21252bd8');
  box(x - w * 0.17, y - 2, w * 0.33, 5, '#151d27');
  box(x - w * 0.1, y - 1, w * 0.2, 1, '#eab567');
}
function fern(x, y) {
  shadow(x, y, 20, 18);
  for (let j = 0; j < 12; j++)
    place(x, y, rand(0, TAU), () => {
      const r = rand(8, 19);
      poly(
        [0, 0, 2, -r * 0.85, -3, -r, -6, -r * 0.7, -5, -r * 0.42],
        pick(['#33876a', '#76a246', '#a9c351', '#258261', '#6f963e']),
        '#0f3020',
        0.8,
      );
      line([0, 0, -2, -r * 0.88], '#edffb351', 1.3);
    });
}
function cabin() {
  // Bunks, greenhouse, galley and machine shop.
  bulkhead(-214, -44, 69);
  bulkhead(-94, -44, 17);
  place(-81, -176, PI / 2, () => bulkhead(0, 0, 132));
  bunk(-178, -118, ['#769795', '#396869', '#245058']);
  bunk(-125, -118, ['#8797a5', '#4c677c', '#324153']);
  bulkhead(-214, 45, 68);
  bulkhead(-94, 45, 16);
  place(-81, 45, PI / 2, () => bulkhead(0, 0, 84));
  plate(-204, 62, 47, 116, 4, dark, 6);
  for (let i = 0; i < 3; i++) {
    plate(-200, 67 + i * 35, 39, 31, 4, steel);
    for (let j = 0; j < 4; j++) fern(-181 + rand(-11, 11), 81 + i * 35 + rand(-10, 10));
  }
  crate(-128, 152, 30, 33, steel);
  can(-108, 138, 18, 31);
  bulkhead(77, -44, 18);
  bulkhead(147, -44, 67);
  place(81, -176, PI / 2, () => bulkhead(0, 0, 132));
  plate(94, -181, 108, 37, 3, pale, 6);
  for (let i = 0; i < 2; i++) can(100 + i * 17, -178, 15, 26, steel);
  grill(137, -175, 25, 21);
  dot(180, -163, 13, '#182027', '#7c7775', 2);
  dot(180, -163, 9, '#583223', '#df9d58', 1);
  for (let i = 0; i < 8; i++) dot(rand(175, 185), rand(-169, -158), 1.75, '#ce7447');
  for (let y of [-125, -64]) for (let x of [127, 169]) crate(x, y, 24, 19, steel);
  shadow(148, -88, 77, 42);
  plate(103, -116, 91, 41, 7, ['#bc925f', '#9a6344', '#68402a'], 5);
  for (let i = 0; i < 4; i++) line([109, -110 + i * 9, 189, -110 + i * 9], '#361f1a88', 1);
  for (let i of [123, 173]) {
    dot(i, -98, 10, '#332620', '#efe2c3', 2);
    dot(i, -98, 7, '#d48842');
    dot(i + 11, -86, 4, '#442219', '#f8e0ab', 2);
  }
  box(144, -112, 7, 12, '#c1c9b8');
  box(146, -111, 6, 6, '#73312b');
  bulkhead(148, 51, 67);
  plate(155, 64, 48, 112, 4, steel, 5);
  grill(162, 70, 33, 27);
  crate(178, 152, 44, 37);
  for (let j = 0; j < 3; j++) can(160 + j * 13, 103, 13, 26, j === 0 ? ochre : steel);
  // Exposed drive train above the rotor.
  for (const a of sides)
    place(
      0,
      0,
      0,
      () => {
        pipe([19, -66, 19, -115, 37, -132, 37, -176], 9);
        pipe([9, -68, 9, -119, 26, -133, 26, -176], 6);
        for (let i = 0; i < 2; i++) plate(2, -92 - i * 25, 25, 7, 1, steel, 2);
      },
      a,
      1,
    );
  plate(-22, -160, 44, 38, 5, dark);
  grill(-17, -154, 34, 25, 8);
  rack();
}
function rack() {
  shadow(25, 171, 187, 49);
  plate(-92, 141, 244, 47, 4, dark, 6);
  for (let i = 0; i < 4; i++) {
    const x = -61 + 61 * i;
    plate(x - 27, 144, 54, 40, 3, steel);
    plate(x - 24, 147, 48, 33, 3, dark, 0);
    grill(x - 19, 150, 38, 27, 7);
    for (let a of sides) bolt(x + a * 24, 164);
  }
  stripe(-90, 183, 240, 4);
}
function rackItems(f) {
  for (let i = 0; i < 4; i++) {
    const x = -61 + i * 61;
    if (!f.armed[i]) {
      plate(x - 18, 150, 19, 25, 4, steel);
      dot(x - 8, 159, 10, vertical(149, 20, ...pale), '#121d26', 1.7);
      round(x - 17, 159, 18, 5, 2, '#172731');
      box(x - 10, 149, 4, 9, '#ba351b');
      place(x + 12, 163, -PI / 2, () => rifle(false), 0.78);
    } else box(x - 16, 160, 32, 5, '#070f15');
    box(x - 6, 178, 12, 2, f.armed[i] ? '#dd6232' : '#93e4bb');
  }
}
function wall(x, y, w, i) {
  plate(x - w / 2, y - 21, w, 42, 5, dark, 8);
  plate(x - w / 2 + 2, y - 22, w - 4, 34, 4, steel, 5);
  plate(x - w / 2 + 5, y - 18, w - 10, 22, 3, i % 3 === 0 ? pale : steel, 2);
  for (let a of sides) {
    bolt(x + a * (w / 2 - 7), y + 8);
    bolt(x + a * (w / 2 - 9), y - 15);
  }
  if (i % 3 === 1) grill(x - 14, y - 16, 28, 17, 5);
  else if (i % 3 === 2) {
    box(x - 11, y - 17, 22, 17, '#1a2731');
    stripe(x - 10, y - 13, 20, 8, '#ca843b');
  } else {
    round(x - 10, y - 11, 20, 7, 1, '#2a3641');
    for (let j = 0; j < 3; j++) box(x - 8 + j * 6, y - 10, 4, 4, '#050d14');
  }
  line([x - w / 2 + 6, y + 15, x + w / 2 - 6, y + 15], '#80868b', 1);
}
function stronghold() {
  driveEnd();
  c.save();
  c.beginPath();
  c.rect(-222, -198, 444, 396);
  c.clip();
  floorPlan();
  c.restore();
  cabin();
  for (let d of sides) {
    for (let i = -3; i <= 3; i++) {
      wall(i * 61, d * 215, 61, i + 4);
      if (!(i === 0 && d === 1)) place(d * 238, i * 55, (d * PI) / 2, () => wall(0, 0, 55, i + 3));
    }
    for (let j of sides) {
      plate(d * 212 - 20, j * 207 - 24, 40, 48, 6, steel);
      can(d * 187 - 11, j * 218 - 20, 22, 40, ochre);
      pipe([d * 249, j * 184, d * 250, j * 157, d * 261, j * 146], 6);
      plate(d * 227 - 9, j * 167 - 12, 18, 24, 2, ochre);
      place(d * 270, j * 142, PI / 2, () => {
        plate(-49, -18, 98, 15, 5, pale, 3);
        stripe(-39, -13, 30, 6);
        for (let i of [-44, 42]) bolt(i, -10, 2.3);
      });
      for (let a of [46, 92, 138]) bolt(d * 257, j * a, 2.7);
      place(165 * d, 225 * j, 0, () => plate(-9, -14, 18, 28, 3, ochre, 4));
      pipe([d * 162, j * 228, d * 163, j * 240, d * 186, j * 240, d * 196, j * 224], 5);
      place(d * 221, j * 105, PI / 2, () => {
        plate(-40, -6, 80, 12, 2, dark);
        can(-36, -5, 14, 8, ochre);
        pipe([-30, 0, 32, 0], 6);
      });
      pipe([d * 82, j * 211, d * 82, j * 191, d * 141, j * 191, d * 152, j * 209], 6);
    }
  }
}
const shell = bake(600, 596, stronghold);
const intact = bake(70, 67, () => place(0, 0, PI / 2, () => wall(0, 0, 55, 3)));
const ruined = bake(104, 98, () => {
  box(-23, -28, 39, 56, '#202a32');
  for (const d of sides)
    place(
      0,
      0,
      0,
      () => {
        poly([-24, 32, -21, 13, -15, 18, -10, 7, -5, 18, 2, 13, 11, 19, 26, 8, 20, 31], '#0a0f16');
        poly(
          [-21, 30, -20, 17, -17, 24, -12, 19, -6, 28, 0, 19, 12, 26, 22, 14, 21, 30],
          '#766259',
          '#130d0c',
          1.7,
        );
        pipe([-10, 36, -12, 19, -4, 11, -4, 4], 4);
        for (let i = 0; i < 14; i++)
          place(rand(-30, 31), rand(9, 32), rand(-3, 3), () =>
            plate(-4, -3, rand(4, 14), rand(3, 10), 1, pick([steel, dark, ochre]), 2),
          );
      },
      1,
      d,
    );
});
function outrigger(x, y, level) {
  const a = atan2(Math.sign(y) * 1.37, Math.sign(x));
  place(x, y, a, () => {
    plate(10, -14, 35 + level * 46, 28, 4, steel, 6);
    can(30, -10, 14, 20, pale);
    for (let d of sides) pipe([13, d * 8, 45 + level * 34, d * 8], 5);
    const p = 23 + level * 66;
    if (level > 0) shadow(p, 6, 39, 35);
    plate(p - 19, -22, 37, 44, 6, dark, 6);
    plate(p - 13, -17, 27, 34, 4, steel);
    bolt(p, -6, 4);
    bolt(p, 7, 4);
    place(p + 13, 0, PI / 2, () => stripe(-14, -3, 28, 6));
  });
}
function mount() {
  plate(-40, -37, 80, 78, 13, dark, 9);
  plate(-37, -36, 74, 71, 12, steel, 4);
  for (let a of sides) for (let b of sides) bolt(a * 29, b * 28, 3.3);
  dot(0, 0, 35, '#111c24', '#0c161e', 2);
  for (let i = 0; i < 32; i++)
    place(0, 0, (i * TAU) / 32, () => box(-2, -35, 4, 9, i % 8 < 4 ? '#c3893c' : '#58626c'));
  dot(0, 0, 30, vertical(-30, 60, ...steel), '#101921', 2);
  dot(0, 0, 26, '#101922', '#8a9794', 1.2);
}
const pivot = bake(140, 140, mount);
function cannon() {
  for (let b of [-9, 6]) {
    plate(10, b - 5, 51, 10, 2, dark, 2);
    plate(20, b - 5, 21, 10, 1, steel, 2);
    box(41, b - 3, 17, 2, '#909a9b');
    plate(55, b - 6, 11, 12, 1, steel, 1);
    box(58, b - 5, 3, 9, '#cf7231');
    for (let i = 0; i < 4; i++) box(25 + 4 * i, b - 4, 1, 7, '#111b20');
  }
  plate(-26, -21, 45, 42, 8, dark, 5);
  plate(-23, -23, 44, 39, 7, pale, 5);
  box(-11, -22, 8, 37, '#c35a26');
  plate(-28, -15, 16, 26, 4, ochre, 3);
  grill(-24, -11, 10, 18, 6);
  for (let b of [-21, 8]) {
    plate(5, b, 22, 11, 3, steel, 3);
    bolt(20, b + 4, 2);
  }
  dot(0, -3, 13, '#111e27', '#a3b2ae', 1);
  dot(0, -3, 10, vertical(-13, 20, ...steel), '#050910', 2);
  line([0, -11, 0, 5], '#b4c0b6', 2);
  line([-5, -4, 5, -4], '#c09d55', 2);
  plate(17, -9, 15, 14, 2, ochre);
  box(28, -8, 6, 12, '#b4c9c6');
}
const gun = bake(148, 75, cannon);
function coreBase() {
  shadow(0, 10, 120, 113);
  for (let n = 0; n < 4; n++)
    place(0, 0, (n * PI) / 2, () => {
      for (let a of sides) {
        pipe([a * 18, -38, a * 18, -62, a * 45, -62, a * 58, -49], 7);
        plate(a * 28 - 5, -68, 10, 12, 2, steel, 2);
      }
      plate(-14, -73, 28, 36, 5, steel, 4);
      grill(-10, -68, 20, 16, 5);
    });
  plate(-56, -55, 112, 110, 20, dark, 7);
  for (let i = 0; i < 8; i++)
    place(0, 0, ((i + 0.5) * PI) / 4, () => {
      plate(-11, -58, 22, 20, 5, steel, 4);
      bolt(0, -52, 3);
    });
  dot(0, 2, 52, '#0d1720', '#020408', 4);
  dot(0, 0, 50, vertical(-50, 100, ...pale), '#091422', 2);
  dot(0, 0, 46, vertical(-46, 92, ...steel), '#0b1319', 2);
  dot(0, 0, 41, '#150f15', '#0a0c10', 2);
  for (let i = 0; i < 48; i++)
    place(0, 0, (i * TAU) / 48, () => {
      box(-1.6, -41, 3.2, 9, '#98481d');
      box(-1.6, -41, 0.9, 9, '#eeaa67');
    });
  for (let n = 0; n < 4; n++)
    place(0, 0, ((n + 0.5) * PI) / 2, () => {
      plate(-13, -74, 26, 45, 5, dark, 4);
      can(-9, -71, 18, 37, ochre);
      for (let j = 0; j < 6; j++) box(-8, -64 + j * 4, 16, 2, '#412021');
      plate(-13, -47, 26, 17, 4, steel, 3);
      for (let j of sides) bolt(8 * j, -40, 2.4);
    });
  dot(0, 0, 32, vertical(-32, 64, ...ochre), '#2c1310', 2);
  dot(0, 0, 28, '#130f16', '#fff3b9', 1);
}
const flywheel = bake(254, 254, coreBase);
function reactor(f) {
  const t = f.t,
    pulse = f.pulse;
  flywheel();
  place(0, 0, t * 0.36 + f.power * max(t - 1, 0) * 0.32, () => {
    for (let i = 0; i < 12; i++) {
      arc(0, 0, 25, (i * TAU) / 12, (i * TAU) / 12 + 0.36, '#ffb02e', 3.7);
      if (i % 3 === 0) arc(0, 0, 25, (i * TAU) / 12, (i * TAU) / 12 + 0.36, '#fffb9e', 3.7);
    }
  });
  for (let i = 0; i < 4; i++) {
    arc(0, 0, 43, (i * PI) / 2 - 0.34, (i * PI) / 2 + 0.34, '#ffa023', 2);
    arc(0, 0, 43, (i * PI) / 2 - 0.19, (i * PI) / 2 + 0.19, '#ffe491', 2);
  }
  dot(0, 0, 20, radial(0, 0, 20, '#fffde5', '#fffba6', '#ff970e', '#ea3210'), '#fff6bb', 1.8);
  dot(0, 0, 10 + pulse * 4, '#fffce8');
  glow(0, 0, 48, 48, '#ff7028be');
  glow(0, 0, 89, 92, '#ff540060');
  glow(0, 0, 170, 144, '#ff690936');
  fade(pulse, () => glow(0, 0, 125, 108, '#fa6a1660'));
  if (f.lever)
    fade(ease(0.92, 1.74, t) * ease(3.14, 1.75, t), () => {
      glow(0, 0, 179, 171, '#ff6019be');
      glow(0, 0, 206, 9, '#fffaa466');
    });
  for (let i = 0; i < 15; i++) {
    const a = (i * TAU) / 15 + t * 0.1,
      r = 22 + ((i * 9.3 + t * 9) % 44);
    fade(ease(66, 30, r), () => dot(cos(a) * r, sin(a) * r, 0.92, '#ffde64'));
  }
  glow(0, 0, 99, 4, '#ffb02977');
}
