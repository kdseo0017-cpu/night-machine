// Background events (round 6): things that happen to the WORLD, for looks only. No rule changes, nothing is hit,
// no ghost and nothing supernatural: a far explosion, a failing light in the sky, the shadow of something vast.
// An event is a script over time; at(t) returns plain numbers the view turns into light, dust and shadow.
//
//   grandA   thunder and lightning: a far flash from beyond the edge of the screen, a few seconds of silence,
//            then the shock front arrives and sweeps dust across the ground
//   grandB   a variable star, or a failing fluorescent tube: the light of the outside flickers irregularly
//            (never more than three changes a second), then a long stillness in which the dust hangs
//   horror   something far too large passes: its shadow crosses the ground very slowly
import { BLAST, FAR_DIR } from '../core/blast.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const DT = 1 / 60;

/** [test values] When each event starts, and its beats, in seconds after the scene starts. */
export const EVENT = {
  grandA: { flash: 3.0, second: 0.55, silence: 4.5, frontSpeed: 24, dustLife: 3.4, glowEnd: 20, azimuth: -2.62 /* direction to the light: it stands beyond the upper left of the picture */ },
  grandB: { start: 2.5, flicker: 4.6, still: 9.0, gapMin: 0.36, gapMax: 0.95 },
  horror: { start: 2.0, rise: 3.0, speed: 4.5, radius: 260, azimuth: -0.62 /* direction the shadow comes from: the upper right */, hold: 40 },
};

/** The flicker of grandB: levels 0..1 held for irregular times; at most one change every gapMin seconds. */
function flickerPlan(seed) {
  let h = seed >>> 0;
  const r = () => { h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return h / 4294967296; };
  const B = EVENT.grandB, out = [];
  let t = 0, high = true;
  while (t < B.flicker) {
    // a tube that will not start: mostly bright or mostly dark, never the same twice
    out.push({ t, level: high ? 0.7 + r() * 0.3 : r() * r() * 0.3 });
    t += B.gapMin + r() * r() * (B.gapMax - B.gapMin);
    high = !high;
  }
  return out;
}

export function createEvents(cfg) {
  const kind = cfg.event || null, night = cfg.tier === 'night', dark = cfg.tier === 'dark';
  const plan = kind === 'grandB' ? flickerPlan(77123) : null;
  const E = {
    kind, age: 0,
    sky: 1, // multiplier on the light of the sky (sun and hemisphere)
    glow: 0, // cold light added to the sky (a night has no sky light to dim, so the event brings its own)
    far: { x: 0, y: 1, z: 0, level: 0, warm: 0 }, // a distant light beyond the screen: unit direction TO it, level 0..1, 0 = white flash .. 1 = orange afterglow
    front: { x: 1, y: 0, pos: 0, level: 0, speed: 1, life: 1 }, // a dust front: unit direction of travel (map coordinates), distance of the line from the camera along it, its speed, and how long the dust it lifts hangs
    wind: { x: 0, y: 0 }, // how far smoke leans over, in tiles per tile of height
    air: 0, still: 0, // the clock the hanging dust runs on, and how still the air is (1 = it hangs)
    shade: { x: 1, y: 0, pos: 0, radius: 260, soft: 2.5, level: 0 }, // the edge of a vast shadow: direction of travel, where its edge is, how dark
  };
  let safe = !!cfg.safe, clock = 0, air = 0;

  const flicker = (a) => {
    // level at `a` seconds into the flicker: ramps between the held levels (slower and shallower when flashes are reduced)
    const ramp = safe ? 0.34 : 0.1;
    let v = 1;
    for (let i = 0; i < plan.length; i++) {
      const p = plan[i];
      if (a < p.t) break;
      const from = i ? plan[i - 1].level : 1;
      v = from + (p.level - from) * smooth((a - p.t) / ramp);
    }
    return safe ? 0.5 + (v - 0.5) * 0.45 : v;
  };
  const stillAt = (t) => {
    if (kind === 'grandB') { const B = EVENT.grandB, a = t - B.start - B.flicker; return smooth(a / 0.6) * (1 - smooth((a - B.still) / 2)); }
    if (kind === 'horror') { const H = EVENT.horror, a = t - H.start; return 0.7 * smooth(a / H.rise) * (1 - smooth((a - H.rise - H.hold) / 4)); }
    return 0;
  };

  function at(t) {
    if (!kind) return null;
    // the air clock: it runs with time and stops in a stillness (fixed steps, so the same t always gives the same value)
    while (clock + DT <= t + 1e-9) { air += DT * (1 - stillAt(clock)); clock += DT; }
    E.air = air; E.still = stillAt(t);
    E.sky = 1; E.glow = 0; E.far.level = 0; E.front.level = 0; E.wind.x = 0; E.wind.y = 0; E.shade.level = 0;
    const hx = 26.7 / (cfg.camera.zoom || 1), reach = hx * 1.35 + 6;
    if (kind === 'blast') {
      // round 7: one far flash in every turn of the script, and the shock front that follows it. Smooth on purpose:
      // up once, down once. What is left of the last turn (its dust) is still there when the next one starts.
      const n = Math.floor(t / BLAST.period + 1e-9), u = t - n * BLAST.period, a = u - BLAST.far;
      E.age = a; E.turn = n; E.clock = u;
      if (a >= 0) {
        const rise = safe ? smooth(a / 0.55) : smooth(a / 0.09), flash = (safe ? 0.3 : 0.92) * rise * Math.exp(-Math.max(0, a - 0.12) / (safe ? 1.0 : 0.62));
        const after = (safe ? 0.42 : 0.6) * smooth(a / 0.9) * Math.exp(-a / 6) * (1 - smooth((a - 3.6) / 1.8)); // what burns behind the horizon: it lights the late front from the side
        E.far.level = flash + after;
        E.far.warm = after / Math.max(1e-6, flash + after);
        const elev = (9 + 8 * (1 - Math.exp(-a / 2.5))) * (Math.PI / 180);
        E.far.x = -FAR_DIR.x * Math.cos(elev); E.far.z = -FAR_DIR.y * Math.cos(elev); E.far.y = Math.sin(elev);
      }
      // the front: this turn's, or the one of the last turn while its dust still hangs
      const cam = cfg.camera, corner = (BLAST.front.x - cam.x) * FAR_DIR.x + (BLAST.front.y - cam.y) * FAR_DIR.y;
      const f = u >= BLAST.far ? u : n > 0 ? u + BLAST.period : -1, LIFE = 3.4;
      E.front.x = FAR_DIR.x; E.front.y = FAR_DIR.y; E.front.speed = BLAST.front.speed; E.front.life = LIFE;
      E.front.pos = corner + BLAST.front.speed * (f - BLAST.front.at);
      E.front.level = f >= 0 && E.front.pos > -reach && E.front.pos < reach + BLAST.front.speed * LIFE ? 1 : 0;
      const since = f - BLAST.front.at;
      const gust = f < 0 || since <= 0 ? 0 : (2.6 * Math.exp(-since / 1.6)) * Math.min(1, since / 0.25);
      E.wind.x = FAR_DIR.x * gust; E.wind.y = FAR_DIR.y * gust;
    } else if (kind === 'grandA') {
      const A = EVENT.grandA, a = t - A.flash;
      E.age = a;
      if (a >= 0) {
        // one hard flash, a weaker second one, then the far fireball glows on for seconds and climbs a little
        const p1 = Math.min(1, a / (safe ? 0.3 : 0.05)) * Math.exp(-Math.max(0, a - 0.05) / (safe ? 0.7 : 0.3));
        const b = a - A.second, p2 = b < 0 ? 0 : 0.42 * Math.min(1, b / (safe ? 0.3 : 0.06)) * Math.exp(-Math.max(0, b - 0.06) / (safe ? 0.7 : 0.3));
        // (it is out after glowEnd seconds: the far light and its shadow map are then switched off again)
        const after = 0.22 * Math.exp(-a / 14) * Math.min(1, a / 0.3) * (1 - smooth((a - A.glowEnd + 6) / 6));
        const flash = (safe ? 0.4 : 1) * Math.max(p1, p2);
        E.far.level = flash + after;
        E.far.warm = after / Math.max(1e-6, flash + after);
        const elev = (7 + 11 * (1 - Math.exp(-a / 2.5))) * (Math.PI / 180);
        E.far.x = Math.cos(A.azimuth) * Math.cos(elev); E.far.z = Math.sin(A.azimuth) * Math.cos(elev); E.far.y = Math.sin(elev);
        // the front comes from where the light was
        const fx = -Math.cos(A.azimuth), fy = -Math.sin(A.azimuth), f = a - A.silence;
        E.front.x = fx; E.front.y = fy;
        E.front.pos = -reach + A.frontSpeed * f;
        E.front.speed = A.frontSpeed; E.front.life = A.dustLife;
        // the front stays "on" until the last dust it lifted has settled, not just until its line has left the picture
        E.front.level = f >= 0 && E.front.pos < reach + A.frontSpeed * A.dustLife ? 1 : 0;
        const since = (E.front.pos + 0) / A.frontSpeed; // seconds since the front passed the middle of the picture
        const gust = since <= 0 ? 0 : (2.6 * Math.exp(-since / 2.2) + 0.35 * Math.exp(-since / 9)) * Math.min(1, since / 0.25);
        E.wind.x = fx * gust; E.wind.y = fy * gust;
      }
    } else if (kind === 'grandB') {
      const B = EVENT.grandB, a = t - B.start;
      E.age = a;
      if (a >= 0) {
        const end = B.flicker, rest = 0.2; // the level the light settles on for the stillness
        const v = a < end ? flicker(a) : rest + (flicker(end) - rest) * (1 - smooth((a - end) / 0.5));
        const back = smooth((a - end - B.still) / 2.5); // and after the stillness everything is as before
        if (night) E.glow = (v * 0.8) * (1 - back) * smooth(a / 0.5); // a night has no sky light: the first one comes up softly
        else if (dark) E.sky = 1 + ((0.4 + 0.8 * v) - 1) * (1 - back);
        else E.sky = 1 + ((0.22 + 0.78 * v) - 1) * (1 - back);
      }
    } else if (kind === 'horror') {
      const H = EVENT.horror, a = t - H.start;
      E.age = a;
      if (a >= 0) {
        // first the land takes a little cold light it never had (night only); then the edge of the shadow comes
        const up = smooth(a / H.rise), gone = smooth((a - H.rise - H.hold) / 6);
        if (night) E.glow = 0.85 * up * (1 - gone);
        const dx = -Math.cos(H.azimuth), dy = -Math.sin(H.azimuth);
        E.shade.x = dx; E.shade.y = dy;
        E.shade.pos = -reach + H.speed * Math.max(0, a - H.rise);
        E.shade.radius = H.radius;
        E.shade.level = up * (1 - gone);
      }
    }
    return E;
  }

  return { at, setSafe(on) { safe = !!on; }, kind };
}

export const EVENT_KINDS = ['grandA', 'grandB', 'horror'];
