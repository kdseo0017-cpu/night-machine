// From what the game knows to what the dark does. The game hands over four things and nothing else:
//   front   seconds until the edge of the dark reaches the middle of the base (negative: it has passed); for the end of
//           the dark era the same number for the edge of the light
//   speed   how fast the machine drives, as a share of its full speed
//   grace   how long it has been standing, out of how long it may stand at a stretch
//   lost    seconds since the grace ran out (-1: it did not); caught: seconds since the engine came back (-1: it did not)
// Out comes list.dark, the only thing the view reads about the dark. Looks only: nothing here decides anything.
// Every number is a value to try, chosen by Claude for this mock-up [Claude, for testing].
export const DARK = {
  speed: 8, // tiles per second the edge travels over the land
  dir: Math.atan2(0.5, 0.866), // it comes from the upper left and leaves to the lower right
  keep: { ahead: 5.0, beside: 3.1, behind: 2.7 }, // how far a machine at full speed keeps the edge off its hull (tiles)
  tight: 0.12, // what is left of that when the grace has run out
  wave: 3.0, // height of the front (tiles)
  rearRun: 0.62, rearStand: 1.55, // height of the edge round the hull: while driving, when the grace runs out
  lid: 3.4, // seconds the edge takes from the outer wall to the heart
  still: 1.3, sink: 3.0, // then the shape of the base stands under the sheet for so long, and sinks for so long
  eyes: 11.6, come: 14.2, // the host: seconds of standing after which the eyes open, after which they come
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/** The share of its distance the edge keeps while the machine has been standing for `share` (0..1) of its grace. */
export const openAt = (share) => Math.pow(1 - clamp01(share), 1.45);

export function createDark(mid) {
  const D = {
    on: true, mid, front: { x: Math.cos(DARK.dir), z: Math.sin(DARK.dir), pos: 0, side: 0 },
    hold: { ahead: 0, beside: 0, behind: 0 }, wave: DARK.wave, rear: 0, scallop: 1, lid: 0, sink: 0,
    lumps: [], host: { open: 0, close: 0 },
    surge: 0, // the home's light on the folds the moment the engine catches again (0..1)
    sky: 1, // how far the light of the sky is gone over the base (0..1): for smoke and dust, which are not lit place by place
  };
  let open = 1; // eased: how far the edge is kept off
  return {
    D,
    set open(v) { open = v; },
    /** g: { front, side, speed, stood, may, lost, caught, host } once per step */
    step(dt, g) {
      const F = D.front;
      F.side = g.side; F.pos = -g.front * DARK.speed;
      const run = g.speed > 0.03, want = run ? mix(openAt(g.stood / g.may), 1, smooth(g.speed)) : openAt(g.stood / g.may);
      // it lets go quickly when the engine comes back, and creeps in slowly
      open += (want * (g.caught >= 0 && g.caught < 3 ? 1.08 : 1) - open) * Math.min(1, dt * (want > open ? 2.6 : 1.5));
      D.hold.ahead = mix(DARK.tight, DARK.keep.ahead, open); D.hold.beside = mix(DARK.tight, DARK.keep.beside, open); D.hold.behind = mix(DARK.tight, DARK.keep.behind, open);
      const l = g.lost, late = g.host ? 0.5 : 0;
      D.lid = l < 0 ? 0 : smooth((l - late) / DARK.lid);
      D.sink = l < 0 ? 0 : smooth((l - late - DARK.lid - DARK.still) / DARK.sink);
      D.rear = mix(mix(DARK.rearStand, DARK.rearRun, clamp01(open)), 0.12, l < 0 ? 0 : smooth((l - late - DARK.lid * 0.7) / 2.2));
      D.scallop = 1;
      const H = D.host;
      if (g.host) {
        const shut = l < 0 ? 0 : smooth((l - DARK.lid - 0.5) / 1.6);
        H.open = clamp01((g.stood + Math.max(0, l) - DARK.eyes) / 1.5) * (1 - shut);
        H.close = clamp01((g.stood + Math.max(0, l) - DARK.come) / 4.4);
      }
      D.surge = g.caught < 0 ? 0 : smooth(g.caught / 0.7) * (1 - smooth((g.caught - 1.1) / 1.8));
      const past = F.side === 0 ? 1 : smooth(((F.side * F.pos) + 10) / 20);
      D.sky = past;
      return D;
    },
  };
}
