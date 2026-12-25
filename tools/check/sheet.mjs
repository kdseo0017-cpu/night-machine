// Compares two pictures, and puts what differs on one sheet. A page of the browser does it: nothing else here reads a png.

/** A pixel differs when one of its colours is this much of 255 apart: less is not seen, and drawing in parallel may give it. */
const APART = 8;

const data = (png) => `data:image/png;base64,${png.toString('base64')}`;

/** Runs in the page: the pixels of both, and which differ. */
const measure = `async ([a, b, apart]) => {
  const read = async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(image, 0, 0);
    return { image, c, g, w: image.width, h: image.height, px: g.getImageData(0, 0, image.width, image.height).data };
  };
  const [then, now] = [await read(a), await read(b)];
  const marks = new Uint8Array(now.w * now.h);
  const lights = new Uint32Array(256);
  let [pixels, most, l, t, r, u] = [0, 0, now.w, now.h, -1, -1];
  for (let i = 0; i < marks.length; i++) {
    const k = i * 4;
    lights[Math.max(now.px[k], now.px[k + 1], now.px[k + 2])]++;
    const d = Math.max(Math.abs(now.px[k] - then.px[k]), Math.abs(now.px[k + 1] - then.px[k + 1]), Math.abs(now.px[k + 2] - then.px[k + 2]));
    most = Math.max(most, d);
    if (d <= apart) continue;
    marks[i] = 1;
    pixels++;
    const [x, y] = [i % now.w, Math.floor(i / now.w)];
    [l, t, r, u] = [Math.min(l, x), Math.min(t, y), Math.max(r, x), Math.max(u, y)];
  }
  // How bright the brightest twentieth of the picture is at least.
  let [bright, left] = [255, marks.length / 20];
  while (bright > 0 && (left -= lights[bright]) > 0) bright--;
  return { then, now, marks, pixels, most, bright, box: [l, t, r, u] };
}`;

/** `bright`: how bright the brightest twentieth of the later picture is; `box`: around all that differs. */
export async function compare(b, then, now) {
  const page = await b.newPage();
  try {
    return await page.evaluate(`(${measure})(${JSON.stringify([data(then), data(now), APART])}).then(({ marks, pixels, most, bright, box }) => ({ pixels, share: pixels / marks.length, most, bright, box }))`);
  } finally {
    await page.close();
  }
}

/** One row for each: before, after, and where it differs. When that is a small part, before and after show it from near. */
export async function sheet(b, rows, commit) {
  const page = await b.newPage({ viewport: { width: 1560, height: 400 } });
  try {
    await page.setContent('<style>body{margin:0;background:#1b1d20;color:#eee;font:15px sans-serif}div{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:4px 6px}p{grid-column:1/4;margin:6px 0 0}canvas{width:100%}</style>');
    for (const { name, then, now, share, most } of rows) {
      await page.evaluate(`(async () => {
        const { then, now, marks, box: [l, t, r, u] } = await (${measure})(${JSON.stringify([data(then), data(now), APART])});
        const row = document.body.appendChild(document.createElement('div'));
        row.appendChild(document.createElement('p')).textContent = ${JSON.stringify(`${name}: ${(share * 100).toFixed(2)} % differs, by ${most} of 255 at most. Before (${commit}), after, where`)};
        const { w, h } = now;
        // The part that differs with some room around it, in the shape of the whole.
        const k = Math.min(1, Math.max(0.2, ((r - l) * 1.25) / w, ((u - t) * 1.25) / h));
        const [cw, ch] = [w * k, h * k];
        const [x, y] = [Math.max(0, Math.min(w - cw, (l + r - cw) / 2)), Math.max(0, Math.min(h - ch, (t + u - ch) / 2))];
        for (const { image } of [then, now]) {
          const c = row.appendChild(Object.assign(document.createElement('canvas'), { width: 510, height: Math.round((510 * h) / w) }));
          const g = c.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(image, x, y, cw, ch, 0, 0, c.width, c.height);
        }
        const c = row.appendChild(Object.assign(document.createElement('canvas'), { width: 510, height: Math.round((510 * h) / w) }));
        const g = c.getContext('2d');
        g.filter = 'grayscale(1) brightness(0.6)';
        g.drawImage(now.image, 0, 0, c.width, c.height);
        g.filter = 'none';
        g.fillStyle = '#ff2fd0';
        for (let i = 0; i < marks.length; i++) if (marks[i]) g.fillRect(((i % w) * c.width) / w, (Math.floor(i / w) * c.height) / h, 1.2, 1.2);
        g.strokeStyle = '#ffe14a';
        if (k < 1) g.strokeRect((x * c.width) / w, (y * c.height) / h, (cw * c.width) / w, (ch * c.height) / h);
      })()`);
    }
    return await page.screenshot({ fullPage: true });
  } finally {
    await page.close();
  }
}
