// All distances are in screen pixels. z is the top of each part.
export function build(f) {
  const { raid, mini, night, cells, id } = f;
  const parts = [],
    lamps = [],
    enemies = [];
  let seed = 199;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ink = 0x17151a,
    iron = 0x605959,
    edge = 0xa49b8d,
    brass = 0xb2773b,
    wood = 0x955732,
    strip = 0xe7a731,
    cream = 0xffe4ba;
  const box = (x, y, z, w, h, c, a = 0, d = 2, k = 0) =>
    parts.push({ x, y, z, w, h, c, a, d, k });
  const disc = (x, y, z, r, c, d = 2) => box(x, y, z, 2 * r, 2 * r, c, 0, d, 1);
  const ball = (x, y, z, w, h, c, a = 0, d = 5) =>
    box(x, y, z, w, h, c, a, d, 2);
  const line = (x, y, X, Y, z, w, c) =>
    box(
      (x + X) / 2,
      (y + Y) / 2,
      z,
      Math.hypot(Y - y, X - x) + 1,
      w,
      c,
      Math.atan2(Y - y, X - x),
    );
  const lamp = (x, y, z, r, power = 1, col = 0xff9a43) =>
    lamps.push({ x, y, z, r, power, col });
  const gx = mini ? 144 : 468,
    gy = mini ? 180 : 360,
    right = mini ? 288 : 828,
    top = mini ? 0 : 36,
    end = mini ? 288 : 684;
  for (const sx of [-54, right + 54]) {
    box(sx, (top + end) / 2, -6, 71, end - top + 36, ink, 0, 12);
    for (let y = top - 10; y < end + 18; y += 14) {
      box(sx, y, -4, 64, 13, 0x484344);
      box(sx, y, -3, 44, 10, 0x28272a);
      for (let i of [-1, 1]) {
        box(sx + i * 26, y, -2, 10, 10, iron);
        disc(sx + i * 24, y, 0, 2.3, edge);
        line(sx + i * 2, y + 3, sx + i * 18, y - 2, -1, 4, iron);
      }
    }
  }
  for (const { x, y, i, j, c } of cells) {
    const bed = !mini && i < 10 && j < 7,
      med = !mini && i > 14 && i < 21 && j < 8,
      farm = !mini && i < 8 && j > 7 && j < 13;
    let base = bed
      ? 0x885336
      : med
        ? 0x537b90
        : farm
          ? 0x475331
          : j >= 14 && i < 11
            ? 0x72503c
            : 0x534c48;
    box(x, y, 0, 35.8, 35.8, base, 0, 6);
    if (bed)
      for (let u = -12; u <= 12; u += 12)
        box(x + u, y, 1, 11.7, 35.7, rnd() < 0.5 ? 0x855333 : 0x9a6947);
    else if (!"#TMD".includes(c)) {
      for (let u of [-14, 14]) disc(x + u, y + 14, 1, 1, 0x282629);
      if (rnd() < 0.12)
        for (let s = -8; s <= 8; s += 4) box(x, y + s, 1, 16, 2, ink);
    }
  }
  // Power trunk and conduit
  const wire = (x, y, X, Y) => {
    line(x, y, X, Y, 2, 8, ink);
    line(x, y, X, Y, 3, 5, raid ? brass : iron);
    if (raid) line(x, y, X, Y, 4, 2.4, 0xff9122);
  };
  for (const sx of [0, right]) {
    let y = mini ? gy : 468;
    wire(gx, gy, gx, y);
    wire(gx, y, sx, y);
    if (sx === right && id === "breach") {
      wire(sx, top, sx, 306);
      wire(sx, 342, sx, end);
    } else wire(sx, top, sx, end);
  }
  for (const { x, y, i, j, c } of cells) {
    if ("#TMD".includes(c)) {
      box(x, y, 19, 36, 36, ink, 0, 19);
      if (c === "D") {
        const horiz = f.grid[j][i - 1] === "#";
        for (const s of [-1, 1]) {
          box(
            x + (horiz ? 8 * s : 0),
            y + (horiz ? 0 : 8 * s),
            21,
            15,
            29,
            0xad7643,
            horiz ? 0 : 1.571,
          );
          box(
            x + (horiz ? 11 * s : 0),
            y + (horiz ? 0 : 11 * s),
            23,
            4,
            26,
            iron,
            horiz ? 0 : 1.571,
          );
        }
      } else {
        box(x, y, 21, 34, 34, 0x514a45);
        box(
          x,
          y - 1,
          23,
          31,
          29,
          [0x837a70, 0x756e69, 0x92877b, 0x7e7875][Math.floor(rnd() * 4)],
        );
        for (let u of [-12, 12]) disc(x + u, y + u * 0.9, 24, 1.4, 0x433e3b);
        if ((i === 0 || x === right) && raid)
          line(x, y - 18, x, y + 18, 25, 2, 0xff9122);
        if (j === 13 && raid) line(x - 18, y, x + 18, y, 25, 2, 0xff9122);
      }
      if (c === "T" || c === "M") {
        const m = c === "M",
          a = m
            ? -0.8
            : x === 0
              ? Math.PI
              : raid
                ? y === top
                  ? 0.34
                  : -0.38
                : 0;
        disc(x, y, 27, 16, ink, 4);
        disc(x, y, 29, 14, edge);
        disc(x, y, 32, 11, iron, 3);
        for (let s of m ? [0] : [-4, 4]) {
          const u = x - Math.sin(a) * s,
            v = y + Math.cos(a) * s;
          line(
            u,
            v,
            u + Math.cos(a) * 16,
            v + Math.sin(a) * 16,
            35,
            m ? 14 : 6,
            ink,
          );
          line(
            u,
            v - 1,
            u + Math.cos(a) * 15,
            v - 1 + Math.sin(a) * 15,
            37,
            m ? 10 : 3,
            edge,
          );
        }
        if (m) {
          disc(x + 8, y - 9, 39, 8, brass);
          disc(x + 8, y - 9, 40, 5, ink);
        }
        disc(x, y, 38, 5, raid ? strip : iron);
      }
    }
    if (c === "s") {
      box(x, y, 5, 35, 35, ink, 0, 5);
      box(x, y, 6, 31, 31, 0x847155);
      for (let s of [-13, 13])
        for (let t = -10; t <= 10; t += 7)
          box(x + t, y + s, 7, 4, 6, strip, 0.45);
      for (let t = -8; t <= 8; t += 4) box(x, y + t, 7, 22, 2, iron);
    }
    if ((c === "b" || c === "m") && j === 2) {
      box(x, y + 18, 6, 30, 68, ink, 0, 6);
      box(x, y + 18, 8, 26, 64, cream);
      ball(x, y - 4, 11, 24, 16, 0xfff1d2);
      box(x, y + 29, 11, 27, 42, c === "m" ? 0x419ab1 : 0xa24d31);
      for (const a of [12, 44]) box(x, y + a, 12, 26, 3, cream);
      if (c === "b") {
        for (let t of [-9, 9]) box(x + t, y + 28, 12, 1.5, 40, 0xd19354);
        for (let t of [18, 25, 32, 39]) box(x, y + t, 12, 24, 1.2, 0x783c28);
      }
      if (c === "m")
        for (let a of [0, 1.57]) box(x, y + 29, 13, 14, 4, cream, a);
    }
    if (c === "x" || c === "R") {
      const rack = c === "R";
      box(x, y, 8, 35, 34, ink, 0, 8);
      box(x, y, 10, 31, 31, rack ? 0x999080 : wood);
      box(x, y, 11, 25, 26, rack ? 0x57585a : 0x674329);
      if (rack) {
        for (let u = -9; u <= -4; u += 3) box(x, y + u, 12, 16, 1, ink);
        box(x + 8, y + 5, 14, 3, 9, strip);
        for (let t of [-8, 8]) box(x - 13, y + t, 14, 3, 5, edge);
        box(x - 4, y + 4, 13, 9, 4, cream);
      } else for (let a of [-0.78, 0.78]) box(x, y, 13, 33, 4, 0xb1814a, a);
    }
    if ("twr".includes(c)) {
      box(x, y, 8, 36, 31, ink, 0, 8);
      box(x, y, 10, 35, 28, c === "r" ? 0x47718a : 0xae7040);
      if (c === "t") {
        disc(x, y, 12, 10, cream);
        disc(x, y, 13, 7, 0x9c4c18);
        disc(x + 10, y - 9, 14, 4, edge);
      } else if (c === "r") {
        box(x, y - 4, 12, 27, 17, ink);
        box(x, y - 4, 13, 23, 13, 0x5cc8ed);
        for (let u = -7; u < 8; u += 4) box(x + u, y + 9, 12, 3, 4, cream);
      } else {
        disc(x - 6, y, 13, 8, iron);
        disc(x - 6, y, 14, 4, ink);
        box(x + 6, y, 14, 4, 22, edge, 0.4);
        box(x + 10, y - 9, 15, 11, 6, iron, 0.4);
      }
    }
    if (c === "k") {
      box(x, y, 9, 33, 33, iron, 0, 9);
      disc(x, y, 10, 14, ink);
      disc(x, y, 13, 11, edge);
      disc(x, y, 14, 8, 0x82401d);
    }
    if (c === "f") {
      box(x, y, 5, 36, 31, brass, 0, 5);
      box(x, y, 6, 35, 26, 0x392316);
      for (let u of [-8, 8])
        for (let v of [-6, 6])
          for (let a = 0; a < 6; a += 2) {
            ball(
              x + u + 4 * Math.cos(a),
              y + v + 4 * Math.sin(a),
              9 + a,
              12,
              7,
              [0x418432, 0x81ab37, 0xb6d845][a / 2],
              a,
            );
          }
    }
    if (c === "L") {
      const knob = mini ? x - 8 : x + 12;
      for (let t = mini ? -12 : -20; t <= (mini ? 12 : 20); t += 8)
        for (let s of [-1, 1]) box(x + t, y + s * 23, 4, 5, 9, strip, 0.48);
      for (let r of [23, 20, 15, 12])
        disc(
          x,
          y,
          30 - r,
          mini ? r * 0.69 : r,
          [ink, edge, ink, iron][[23, 20, 15, 12].indexOf(r)],
          5,
        );
      const Y = y + (raid ? 28 : -28);
      line(x, y, knob, Y, 20, 9, ink);
      line(x, y, knob, Y, 22, 5, edge);
      ball(knob, Y, 29, 16, 16, 0xf02d22, 0, 9);
    }
  }
  // Insulated return pipes on both sides of the flywheel
  if (!mini)
    for (let sign of [-1, 1])
      for (let offset of [-5, 5]) {
        let u = gx + sign * 45,
          v = gx + sign * (67 + offset),
          w = gx + sign * 93;
        for (let [z, width, color] of [
          [4, 9, ink],
          [6, 6, 0x85543e],
          [7, 1.6, 0xd89d6b],
        ]) {
          line(u, gy + offset, v, gy + offset, z, width, color);
          line(v, gy + offset, v, gy + 24 + offset, z, width, color);
          line(v, gy + 24 + offset, w, gy + 24 + offset, z, width, color);
        }
        box(w, gy + 24 + offset, 9, 7, 11, iron);
      }
  // Flywheel
  for (let a = Math.PI / 8; a < 6.28; a += Math.PI / 4) {
    let u = gx + 41 * Math.cos(a),
      v = gy + 41 * Math.sin(a);
    box(u, v, 11, 20, 28, ink, a, 10);
    box(u, v, 13, 17, 25, 0x965333, a);
    for (let t of [-5, 0, 5])
      box(u + t * Math.cos(a), v + t * Math.sin(a), 15, 3, 24, edge, a);
  }
  [40, 36, 32, 28, 24, 20].forEach((r, i) =>
    disc(
      gx,
      gy,
      16 + i * 2,
      r,
      [ink, 0xb46a42, ink, brass, 0x531704, 0xff7420][i],
      4,
    ),
  );
  for (let u = -14; u <= 14; u += 7)
    box(gx + u, gy, 28, 4, Math.sqrt(420 - u * u) * 2, 0xffec8a);
  for (let a = 0; a < 6.28; a += Math.PI / 4)
    disc(gx + 34 * Math.cos(a), gy + 34 * Math.sin(a), 24, 2.4, edge);
  lamp(gx, gy, 43, 160, 1.25, 0xff7626);
  if (raid) {
    for (let p of parts)
      if (
        p.z <= 14 &&
        p.x > 0 &&
        p.x < right &&
        p.y > top &&
        p.y < end &&
        p.c !== 0xff9122
      ) {
        let v = p.c;
        p.c =
          (((v >> 16) * 0.66) << 16) |
          ((((v >> 8) & 255) * 0.69) << 8) |
          (((v & 255) * 0.75) | 0);
      }
  }
  if (!raid) {
    for (let [i, j] of [
      [1, 2],
      [8, 5],
      [11, 2],
      [19, 4],
      [1, 9],
      [7, 12],
      [10, 9],
      [15, 12],
      [1, 15],
      [7, 17],
      [13, 17],
      [17, 15],
      [21, 17],
      [22, 5],
      [19, 12],
    ]) {
      let x =
          i * 36 + (i === 1 || i === 11 || i === 17 ? -11 : i === 22 ? 10 : 0),
        y = j * 36 + (j === 2 || j === 9 || j === 15 ? -11 : 10);
      disc(x, y, 12, 8, ink, 12);
      disc(x, y, 15, 6, brass);
      disc(x, y, 17, 4, 0xffec8a);
      lamp(x, y, 24, 132, 0.65, i === 19 ? 0x95e6ff : 0xffb452);
    }
    for (let x of [126, 702]) {
      box(x, 29, 26, 32, 21, ink);
      box(x, 25, 29, 23, 12, cream);
      box(x, 699, 29, 34, 24, iron);
      box(x, 705, 31, 26, 10, ink);
    }
  }
  actors();
  return { parts, lamps, enemies, gx, gy, right, top, end };
  function actors() {
    const crew = mini
      ? [
          [7, 3],
          [7, 5],
          [1, 4],
        ]
      : raid
        ? [3, 7, 11, 16].map((j) => [22, j])
        : [
            [3, 5],
            [4, 10],
            [18, 3],
            [6, 15],
          ];
    for (let [i, j] of crew) {
      const x = i * 36,
        y = j * 36,
        s = mini && i === 1 ? -1 : 1;
      const fur = 0xa46239,
        suit = raid ? 0x99a767 : 0x429394;
      ball(x - s * 9, y + 10, 12, 15, 7, fur, -s * 0.6);
      ball(x - 3 * s, y + 5, 18, 22, 20, suit);
      for (let t of [-1, 1]) ball(x + t * 8, y + 8, 20, 9, 10, fur);
      if (raid) {
        line(x, y + 5, x + 29 * s, y + 5, 24, 6, ink);
        line(x + 10 * s, y + 4, x + 29 * s, y + 4, 25, 3, edge);
      }
      ball(x, y - 4, 27, 23, 20, fur, 0, 10);
      for (let t of [-1, 1]) disc(x + t * 9, y - 10, 28, 4, fur);
      ball(x + 5 * s, y, 30, 18, 11, cream);
      for (let t of [-1, 1]) {
        disc(x + (4 + 6 * t) * s, y - 5, 32, 2.3, ink);
        disc(x + (4 + 6 * t) * s - 0.7, y - 6, 33, 0.7, cream);
      }
      disc(x + 9 * s, y - 1, 33, 2.7, ink);
      if (!raid) {
        if (j === 10) {
          ball(x + 14, y + 9, 22, 14, 12, 0x98c4bb);
          line(x + 17, y + 11, x + 28, y + 17, 23, 5, edge);
          for (let t = 0; t < 5; t++)
            ball(x + 29 + t * 2, y + 19 + t * 2, 24, 3, 5, 0xa2e5ff);
        }
        if (j === 15 || j === 3) {
          line(x - 8, y, x - 9, y - 16, 30, 6, suit);
          disc(x - 9, y - 17, 31, 4, fur);
          if (j === 15) line(x - 8, y - 18, x - 2, y - 31, 32, 3, wood);
        }
        if (j === 5) disc(x + 12, y + 5, 35, 5, cream);
      }
      if (raid) {
        ball(x, y - 10, 34, 27, 15, suit);
        box(x, y - 6, 35, 28, 4, 0x535437);
        box(x, y - 11, 36, 7, 4, strip);
      }
    }
    const seen = new Set();
    function bug(i, j, a = 0) {
      if (seen.has(i + "," + j)) return;
      seen.add(i + "," + j);
      enemies.push([i, j]);
      const x = i * 36,
        y = j * 36,
        hue = night ? 0x7e899e : 0x403343;
      const clamp = (n) => Math.max(-15.6, Math.min(15.6, n));
      const pt = (u, v) => [
        x + clamp(Math.cos(a) * u - Math.sin(a) * v),
        y + clamp(Math.sin(a) * u + Math.cos(a) * v),
      ];
      for (let s of [-1, 1])
        for (let t of [-1, 0, 1]) {
          let knee = pt(t * 9, s * (10 + rnd() * 3));
          line(...pt(t * 5, s * 2), ...knee, 7, 4, 0x464257);
          line(...knee, ...pt(t * 10 - 4, s * 15), 8, 2.7, hue);
        }
      ball(x, y, 12, 25, 16, 0x120f18, a);
      ball(...pt(5, 0), 15, 15, 14, hue, a);
      for (let u of [2, 6]) line(...pt(u, -5), ...pt(u, 5), 16, 1.6, 0x242331);
      ball(...pt(-6, 0), 16, 13, 14, 0x403846, a);
      for (let s of [-1, 1]) disc(...pt(-10, s * 3), 18, 1.9, 0xffc578);
    }
    if (raid) {
      for (let y of [top, end]) lamp(right + 23, y, 42, 84, 0.52);
      for (let [i, j] of crew)
        if (i !== 1) lamp(i * 36 + 44, j * 36 + 5, 36, 63, 0.3);
      if (!mini) lamp(936, 468, 40, 135, 1.6, 0xff5420);
    }
    if (id === "breach") {
      for (let t = 0; t < 33; t++) {
        let u = rnd() * 2 - 1,
          v = rnd() * 2 - 1;
        box(
          right + u * 28,
          324 + v * 19,
          3 + t * 0.25,
          4 + rnd() * 11,
          4 + rnd() * 9,
          t % 2 ? iron : edge,
          rnd() * 3,
          5,
        );
      }
      bug(22, 9, 1.57);
      bug(22, 10, -1.57);
    }
    if (mini) {
      for (let j of [2, 5]) {
        bug(9, j);
        for (let t of [-1, 0, 1]) bug(10, j + t, 0.24 * t);
      }
      for (let [i, j] of [
        [11, 1],
        [11, 4],
        [12, 6],
        [15, 3],
        [14, 0],
        [17, 5],
        [13, 8],
      ])
        bug(i, j);
    }
    if (raid && !mini) {
      for (let j of [3, 9, 13, 16]) {
        bug(24, j);
        for (let t of [-1, 0, 1]) bug(25, j + t, t * 0.22);
        for (let t of [-2, -1, 0, 1, 2])
          if ((j === 9 || t !== 1) && !(j === 16 && t === -2))
            bug(26, j + t, t * 0.21);
      }
      bug(24, 19);
      bug(23, 20, 1.57);
      for (let i of [22, 23, 24]) bug(i, 21, 1.57);
      for (let i of [21, 23, 25]) bug(i, 22, 1.57);
      for (let [i, j] of [
        [28, 3],
        [31, 2],
        [29, 6],
        [33, 8],
        [28, 10],
        [30, 11],
        [32, 15],
        [28, 17],
        [30, 19],
        [36, 16],
      ])
        bug(i, j, (j - 10) * 0.045);
    }
  }
}
