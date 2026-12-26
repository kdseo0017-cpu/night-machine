/**
 * What cannot be seen, read or clicked on the page as it stands. Runs inside the page (it is sent there as text), and asks
 * the page itself what lies where: it knows no panel by name, so it holds for any arrangement of them.
 *
 * - a control (a button, a field, whatever a click is meant for) that is outside the window, cut off where nothing says
 *   that one can scroll, under something else, or in small windows below 26 pixels wide or 28 high
 * - words that run out of their button, are cut off, lie under something else or in small windows are below 12 pixels
 * - two boxes over each other, or a box beyond the edge
 *
 * While a window lies over the game (`covers`) only what is in it counts. `lively` comes and goes over the rest by design.
 */
export function survey({ covers, lively, roomy }) {
  const bad = new Set();
  const [W, H] = [innerWidth, innerHeight];
  /** Larger windows keep the sizes they always had. */
  const tight = W < roomy.width || H < roomy.height;
  const box = (e) => e.getBoundingClientRect();
  const styles = new Map();
  const css = (e) => {
    let s = styles.get(e);
    if (!s) styles.set(e, (s = getComputedStyle(e)));
    return s;
  };
  const seen = (e) => {
    const q = box(e);
    return q.width > 0.5 && q.height > 0.5 && e.checkVisibility({ visibilityProperty: true });
  };
  const name = (e) => {
    if (!e) return 'nothing';
    const { id, drawer, ask, speed, chip, close, tab, product, course, load } = e.dataset;
    const own = Object.entries({ id, drawer, speed, chip, close, tab, course, load, product, ask }).find(([, v]) => v !== undefined);
    const home = e.id ? null : e.closest('[id]');
    if (!e.id && !own && e.matches('button') && e.textContent.trim()) return `#${home?.id} button "${e.textContent.trim().slice(0, 24)}"`;
    return `${home ? `#${home.id} ` : ''}${e.id ? `#${e.id}` : own ? `[${own[0]}=${own[1]}]` : typeof e.className === 'string' && e.className ? `.${e.className.trim().split(/\s+/)[0]}` : e.tagName.toLowerCase()}`;
  };
  const clear = (color) => color === 'transparent' || /,\s*0\)$/.test(color);
  /** Has it a face or an edge of its own? */
  const painted = (e) => {
    const s = css(e);
    return !clear(s.backgroundColor) || s.backgroundImage !== 'none' || (parseFloat(s.borderTopWidth) > 0 && !clear(s.borderTopColor) && parseFloat(s.borderLeftWidth) > 0);
  };
  /** Only down and up: what one would have to look for sideways counts as cut off. */
  const flows = (s) => /auto|scroll/.test(s.overflowY);
  const clips = (s) => s.overflowY !== 'visible' || s.overflowX !== 'visible';
  /** What clips a thing, outward; what is fixed stands on its own. */
  const clippers = (e) => {
    const out = [];
    for (let p = e; p && p !== document.body && css(p).position !== 'fixed'; p = p.parentElement) if (p.parentElement && p.parentElement !== document.body && clips(css(p.parentElement))) out.push(p.parentElement);
    return out;
  };
  /** The part of a thing that is not clipped away. */
  const visible = (e) => {
    const q = box(e);
    const r = { left: q.left, top: q.top, right: q.right, bottom: q.bottom };
    for (const p of clippers(e)) {
      const f = box(p);
      [r.left, r.top, r.right, r.bottom] = [Math.max(r.left, f.left), Math.max(r.top, f.top), Math.min(r.right, f.right), Math.min(r.bottom, f.bottom)];
    }
    return r.right - r.left > 1 && r.bottom - r.top > 1 ? r : null;
  };

  const windows = [...document.querySelectorAll(covers)].filter(seen);
  const front = windows.find((e) => {
    const q = box(e);
    return e.contains(document.elementFromPoint((q.left + q.right) / 2, (q.top + q.bottom) / 2));
  }) ?? null;
  const area = front ?? document.body;

  // ---- what a click is meant for
  const acts = 'button, input:not([type=file]), select, textarea, a[href], [role=button], [data-send], [data-chip], [data-otter], [data-product], [data-close], [data-load], [data-drop]';
  const controls = [...area.querySelectorAll('*')].filter((e) => e.matches(acts) || (css(e).cursor === 'pointer' && css(e.parentElement).cursor !== 'pointer')).filter(seen);
  /** Controls that are found out already: their words are not told once more. */
  const blamed = new Set();
  const blame = (e, what) => {
    blamed.add(e);
    bad.add(what);
  };
  const check = (e) => {
    const q = box(e);
    if (q.left < -1 || q.top < -1 || q.right > W + 1 || q.bottom > H + 1) return blame(e, `${name(e)} is outside the window`);
    const hit = (x, y) => {
      const at = document.elementFromPoint(x, y);
      return at && (at === e || e.contains(at) || at.contains(e)) ? null : (at ?? document.body);
    };
    const [dx, dy] = [Math.min(5, q.width / 4), Math.min(5, q.height / 4)];
    const mid = [(q.left + q.right) / 2, (q.top + q.bottom) / 2];
    const spots = [mid, [q.left + dx, q.top + dy], [q.right - dx, q.top + dy], [q.left + dx, q.bottom - dy], [q.right - dx, q.bottom - dy]];
    const hits = spots.map(([x, y]) => hit(x, y));
    // Another control in the corner of a mere line of words, like the cross beside a title, takes nothing from it.
    const corner = !painted(e) && !hits[0] && hits.every((x) => !x || controls.some((c) => c !== e && c.contains(x) && c.parentElement.contains(e)));
    const over = corner ? [] : [...new Set(hits.filter(Boolean).map((x) => name(x.closest('[id]') ?? x)))];
    if (over.length > 0) return blame(e, `${name(e)} is under ${over.join(', ')}`);
    if (!tight || e.disabled || !e.matches('button, .opens, [data-chip], [role=button]')) return;
    const takes = (x, y) => {
      const at = document.elementFromPoint(x, y);
      return at !== null && (at === e || e.contains(at));
    };
    const [wide, high] = [q.width >= 26 || (takes(mid[0] - 13, mid[1]) && takes(mid[0] + 13, mid[1])), q.height >= 27.9 || (takes(mid[0], mid[1] - 13.9) && takes(mid[0], mid[1] + 13.9))];
    if (!wide || !high) bad.add(`${name(e)} is small to the mouse (${Math.round(q.width)} x ${Math.round(q.height)})`);
  };
  for (const e of controls) {
    const cut = clippers(e).filter((p) => {
      const [q, f] = [box(e), box(p)];
      return q.bottom > f.bottom + 1 || q.top < f.top - 1 || q.right > f.right + 1 || q.left < f.left - 1;
    });
    // A list without a bar does not say that it goes on.
    const mute = cut.find((p) => !flows(css(p)) || css(p).scrollbarWidth === 'none' || box(e).right > box(p).right + 1 || box(e).left < box(p).left - 1);
    if (mute) blame(e, `${name(e)} is cut off by ${name(mute)}`);
    else if (cut.length > 0) {
      const were = cut.map((p) => [p, p.scrollLeft, p.scrollTop]);
      e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      check(e);
      for (const [p, x, y] of were) [p.scrollLeft, p.scrollTop] = [x, y];
    } else {
      // Half under a row that stays while the rest scrolls: scrolling brings it out.
      const scroller = clippers(e).find((p) => p.scrollHeight > p.clientHeight + 1);
      const top = scroller?.scrollTop;
      const q = box(e);
      const over = scroller && document.elementFromPoint((q.left + q.right) / 2, q.bottom - 2);
      if (over && scroller.contains(over) && !e.contains(over) && !over.contains(e)) e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      check(e);
      if (scroller) scroller.scrollTop = top;
    }
  }

  // ---- words. Whatever lets the mouse through still hides them, so for this part nothing does.
  const solid = document.createElement('style');
  solid.textContent = '*, *::before, *::after { pointer-events: auto !important; }';
  document.head.append(solid);
  const passes = [...document.querySelectorAll(lively)];
  const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const e = n.parentElement;
    const text = n.data.trim();
    if (!text || ['SCRIPT', 'STYLE'].includes(e.tagName) || !seen(e) || passes.some((p) => p.contains(e))) continue;
    const says = `${name(e)}: "${text.slice(0, 24)}"`;
    const size = parseFloat(css(e).fontSize);
    if (tight && size < 12 && text !== '✕') bad.add(`${name(e)}: letters of ${size} px`);
    const range = document.createRange();
    range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5);
    if (rects.length === 0) continue;
    const q = range.getBoundingClientRect();
    if ([...blamed].some((c) => c.contains(e))) continue;
    if (q.left < -1 || q.right > W + 1) bad.add(`${says} is cut off at the side`);
    const holders = clippers(e);
    if (clips(css(e))) holders.unshift(e);
    const short = holders.find((p) => css(p).textOverflow !== 'ellipsis' && (q.right > box(p).right + 1 || q.left < box(p).left - 1 || (!flows(css(p)) && (q.bottom > box(p).bottom + 3 || q.top < box(p).top - 3))));
    if (short) bad.add(`${says} is cut off by ${name(short)}`);
    // The nearest face behind them has to be large enough.
    let face = e;
    while (face && face !== area && !painted(face)) face = face.parentElement;
    if (face && face !== document.body && !clips(css(face)) && rects.some((r) => { const f = box(face); return r.left < f.left - 1 || r.right > f.right + 1 || r.top < f.top - 2 || r.bottom > f.bottom + 2; })) bad.add(`${says} runs out of ${name(face)}`);
    const part = visible(e);
    for (const r of rects) {
      const [x, y] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
      if (!part || x < part.left || x > part.right || y < part.top || y > part.bottom || x < 0 || y < 0 || x > W || y > H) continue;
      const top = document.elementsFromPoint(x, y).find((o) => !passes.some((p) => p.contains(o)) && (o === e || o.contains(e) || e.contains(o) || painted(o) || /^(img|svg|canvas)$/i.test(o.tagName)));
      if (top && top !== e && !top.contains(e) && !e.contains(top)) {
        // In a list that scrolls, words may be on their way out.
        if (clippers(e).some((p) => p.contains(top) && p.scrollHeight > p.clientHeight + 1)) continue;
        bad.add(`${says} is under ${name(top.closest('[id]') ?? top)}`);
        break;
      }
    }
  }
  solid.remove();

  // ---- boxes: the outermost things with a face, and what reaches out of them
  if (!front) {
    const boxes = [];
    const walk = (e, outer) => {
      for (const c of e.children) {
        if (c.id === 'view' || c.matches(covers) || c.matches(lively) || ['SCRIPT', 'STYLE'].includes(c.tagName) || !e.checkVisibility()) continue;
        const r = c instanceof HTMLElement && seen(c) && painted(c) ? visible(c) : null;
        const f = outer && box(outer);
        const own = r && (!f || r.left < f.left - 1 || r.top < f.top - 1 || r.right > f.right + 1 || r.bottom > f.bottom + 1);
        if (own) boxes.push([c, r]);
        if (c instanceof HTMLElement) walk(c, own ? c : outer);
      }
    };
    walk(document.body, null);
    boxes.forEach(([a, p], i) => {
      if (p.left < -1 || p.top < -1 || p.right > W + 1 || p.bottom > H + 1) bad.add(`${name(a)} reaches over the edge of the window`);
      for (const [b, q] of boxes.slice(i + 1)) if (!a.contains(b) && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) bad.add(`${name(a)} and ${name(b)} lie over each other`);
    });
  }

  // How much of the window shows the game.
  let [free, all] = [0, 0];
  for (let y = 20; y < H; y += 40) for (let x = 20; x < W; x += 40, all++) if (document.elementFromPoint(x, y)?.closest('#view')) free++;
  return { bad: [...bad], free: Math.round((100 * free) / all), controls: controls.length };
}
