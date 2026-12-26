/**
 * The shape of a burnt place on the ground: no disc, but tongues. They follow the plates and the cracks of the ground and
 * lie longer on the side the wind blows to. Nothing here has a colour or a light: a weapon asks how much a spot is burnt.
 *
 * It needs only the place, its radius, the wind and the state of the ground, so that a ground shared by all weapons can
 * take its part. The shader that uses it brings `fb` (noise 0-1) and `plate` (edge, number and middle of a plate).
 */

/** Where the wind carries soot, in tiles east and south; how much longer a tongue is on that side. [Claude, for testing] */
export const WIND = { x: 0.86, y: -0.51, pull: 0.3 };

export const SCAR = /* glsl */ `
  // 0-1: how much is burnt at this spot. at = tiles from the middle, g = the same spot on the map of the ground, q = the same in radii, deep = 0-1 how near a crack of the ground is, full = 0-1 how far it has spread
  float scar(vec2 at, vec2 g, float q, float deep, float full) {
    const vec2 wind = vec2(${WIND.x.toFixed(2)}, ${WIND.y.toFixed(2)});
    // the spot is read from beside itself, more so farther out: so the edge runs out in bent tongues and bays, never in rays
    vec2 way = at / max(length(at), 0.3), bent = at + (1.6 + 1.5 * q) * (vec2(fb(g * 0.3 + 4.0), fb(g * 0.3 + 44.0)) - 0.5) * 2.0 + 1.7 * (vec2(fb(g * 1.1 + 14.0), fb(g * 1.1 + 34.0)) - 0.5);
    float down = dot(way, wind), unit = q / max(length(at), 0.01), far = mix(q, length(bent) * unit, 0.8);
    // whole plates are burnt or spared: here and there the edge runs along their joints
    vec4 pl = plate(g * 0.8 + 1.2 * (vec2(fb(g * 0.6 + 2.0), fb(g * 0.6 + 32.0)) - 0.5) + 5.0);
    float reach = 1.46 + ${WIND.pull.toFixed(2)} * down + 0.6 * (pl.y - 0.5) * smoothstep(0.0, 0.3, pl.x) + 0.45 * deep + 0.9 * (fb(g * 0.75 + 71.0) - 0.5);
    reach *= 0.4 + 0.6 * full;
    return smoothstep(-0.05, 0.42, reach - far) * smoothstep(2.08, 1.7, q) * full;
  }`;
