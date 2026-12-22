// The ten seconds of round 7 (scene=blast): one script that the stage (who is hit, when) and the view (where the
// light and the air are) both read. Every number here is a look-dev test value, not a game rule.
//
//   0.5 s   the thermobaric round lands about ten tiles west of the base
//   1.4 s   the fuel mist catches: fireball, pressure wave
//   4.5 s   a far flash from beyond the upper left, then silence
//   7.0 s   its late shock front reaches the base and crosses it
//   10 s    the script starts again; what still hangs in the air keeps settling
export const BLAST = {
  period: 10,
  land: 0.5, ignite: 1.4, far: 4.5,
  x: -9.5, y: 10.5, // where the round lands (map tiles); the bakes were made for this spot next to this wall
  azimuth: -2.62, // direction to the far flash: beyond the upper left of the picture
  front: { at: 7.0, speed: 24, x: 0, y: 1 }, // when its shock front touches the corner (x, y) of the base, tiles per second
  wave: { r0: 4.5, reach: 34 }, // the near pressure wave: where it starts, how far it is felt
};
export const FAR_DIR = { x: -Math.cos(BLAST.azimuth), y: -Math.sin(BLAST.azimuth) }; // the way the far front travels

/** How far the near pressure wave has run `s` seconds after ignition: far faster than sound at first, then slowing. */
export const waveRadius = (s) => (s <= 0 ? 0 : BLAST.wave.r0 + 27 * s + 7 * (1 - Math.exp(-s * 9)));
/** When it passes a point `d` tiles away (the inverse, by a few steps of bisection). */
export function waveArrival(d) {
  let a = 0, b = 4;
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (waveRadius(m) < d) a = m; else b = m; }
  return b;
}
/** Seconds since the far front passed the point (x, y), at `t` seconds of the script (negative: not yet). */
export const sinceFront = (x, y, t) => t - BLAST.front.at - ((x - BLAST.front.x) * FAR_DIR.x + (y - BLAST.front.y) * FAR_DIR.y) / BLAST.front.speed;
