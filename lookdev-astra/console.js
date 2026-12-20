'use strict';
// Custom cut-steel lettering. Each path is in the same ten-unit cap height.
const letters = {
  N: [7, 'M0 10V0H2L5 5.7V0H7V10H5L2 4.3V10Z'],
  I: [2.1, 'M0 0H2.1V10H0Z'],
  G: [7, 'M1.6 0H5.6L7 1.4V3.1H4.8V2H2.2V8H4.8V6H3.4V4.2H7V8.6L5.6 10H1.5L0 8.5V1.5Z'],
  H: [7, 'M0 10V0H2.2V4H4.8V0H7V10H4.8V6H2.2V10Z'],
  T: [7, 'M0 0H7V2H4.6V10H2.4V2H0Z'],
  M: [8.7, 'M0 10V0H2.3L4.35 4.8L6.4 0H8.7V10H6.6V4.8L4.35 9.4L2.1 4.8V10Z'],
  A: [7.7, 'M0 10L2.2 0H5.5L7.7 10H5.4L5.04 8H2.6L2.2 10Z M2.94 6H4.7L3.82 1.9Z'],
  C: [7, 'M1.6 0H5.6L7 1.4V3.5H4.8V2H2.2V8H4.8V6.5H7V8.6L5.6 10H1.5L0 8.5V1.5Z'],
  E: [6.4, 'M0 0H6.4V2H2.2V4H5.7V6H2.2V8H6.4V10H0Z'],
};
function word(s, x, y, w, h) {
  const width = [...s].reduce((n, ch) => n + letters[ch][0] + 1.03, -1.03);
  place(
    x,
    y,
    0,
    () => {
      for (const ch of s) {
        const [n, p] = letters[ch];
        c.fillStyle = '#e9e5d6';
        c.fill(new Path2D(p), 'evenodd');
        c.translate(n + 1.03, 0);
      }
    },
    w / width,
    h / 10,
  );
}
const badge = bake(200, 96, () => {
  word('NIGHT', -88, -36, 115, 33);
  word('MACHINE', -88, 2, 176, 33);
  const amber = '#ffab50';
  place(70, -20, 0, () => {
    dot(0, 0, 17, amber);
    blend('destination-out', () => dot(-5, -3, 14, '#000'));
    for (let j = 0; j < 3; j++) box(-38 + 5 * j, -5 + j * 5, 46 - j * 8, 2, amber);
  });
  seed = 41;
  blend('destination-out', () => {
    for (let i = 0; i < 1250; i++)
      box(rand(-88, 88), rand(-36, 36), rand(0.2, 1.5), rand(0.2, 1), '#00000066');
  });
});
function switchgear(down, alarm) {
  const y = mix(-22, 22, down);
  plate(-21, -39, 42, 75, 5, dark, 4);
  plate(-18, -36, 36, 69, 4, steel, 2);
  round(-9, -32, 18, 62, 5, '#070a0f', '#0b121a', 2.5);
  for (let i = 0; i < 9; i++) for (let d of sides) box(d * 13 - 2, -26 + i * 6.3, 4, 2, '#97a39f');
  plate(-5, min(y, 0) - 4, 10, abs(y) + 8, 2, pale, 1);
  shadow(0, y + 7, 34, 16);
  round(-24, y - 8, 48, 16, 3, vertical(y - 8, 16, '#ffa95d', '#de4d25', '#802119', '#3e1412'), '#130d0e', 2);
  for (let j of sides) plate(j * 21 - 4, y - 9, 8, 18, 2, pale, 1);
  for (let k = -14; k <= 14; k += 4) box(k, y - 6, 1.5, 12, '#390d09a1');
  glow(0, y, 47, 32, '#fd431a50');
  if (alarm) glow(0, y, 46, 43, '#ff491c66');
}
function display(f) {
  if (document.body.classList.contains('clean')) return;
  into(hud, () => {
    c.scale(2, 2);
    c.clearRect(0, 0, W, H);
    box(0, 0, 300, H, grad(0, 0, 300, 0, '#0000008c', '#0000005c', '#00000000'));
    if (f.day) pool(80, 351, 235, 369, '#000407ee');
    const alert = f.lever && f.t < 0.96;
    const red = '#ff6f46',
      amber = '#ffba64',
      cool = '#9edbe8';
    const color = f.stopped ? red : f.black === 1 ? amber : f.broken || alert ? red : f.power ? cool : amber;
    badge(121, 261);
    box(34, 315, 174, 1, '#94999a6b');
    const status =
      f.stalled >= 15
        ? 'SWALLOWED'
        : f.stopped
          ? 'STALL  /  ' + Math.ceil(15 - f.stalled) + ' S'
          : alert
            ? 'RAID ALARM'
            : f.black === 1
              ? 'TOTAL ECLIPSE'
              : f.broken
                ? 'HULL BREACH'
                : f.day
                  ? 'IN TRANSIT'
                  : f.lever && f.t < 5.9
                    ? 'ANCHORING'
                    : 'ANCHORED';
    c.letterSpacing = '2.2px';
    label(54, 335, status, 12.5, color, 'left', 'Arial,sans-serif');
    dot(38, 334, 3.3, color);
    glow(38, 334, 11, 11, color + '99');
    c.letterSpacing = '1.4px';
    place(58, 406, 0, () => switchgear(f.lever ? ease(0.67, 0.93, f.t) : f.power, alert));
    const avg = f.home.reduce((a, b) => a + b, 0) / rooms.length;
    for (const [i, s] of ['ENGINE', 'HOME', 'DEFENSE'].entries()) {
      const k = [f.speed, avg, f.power][i],
        col = [cool, amber, red][i],
        y = 373 + i * 28;
      label(98, y, s, 10, k > 0 ? '#e1e5dd' : '#94a3ac', 'left', 'Arial,sans-serif');
      for (let j = 0; j < 11; j++) box(98 + j * 10, y + 8, 8, 4, j < Math.round(k * 11) ? col : '#35414b');
    }
    if (f.black === 1)
      label(
        34,
        470,
        f.stalled >= 15 ? '4   REPLAY' : f.stopped ? 'RELEASE S TO RUN' : 'HOLD S   /   BRAKE',
        10,
        '#b2bbbe',
        'left',
      );
    if (paused && elapsed > 0) label(640, 26, 'Ⅱ   PAUSED', 11, '#ffffe8');
    c.letterSpacing = '0px';
  });
}
