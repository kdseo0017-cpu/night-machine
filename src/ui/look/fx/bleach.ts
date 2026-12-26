/**
 * What the great white beam does to the picture around it. Its light has no colour: near it everything loses its own and
 * turns to pale greys. And the pressure of the blow, which is only bent air: a front behind which the picture is read a
 * little beside its place. Nothing here shines. A flat piece, laid over the finished picture before the smoke.
 */
import * as THREE from 'three';
import { firm } from '../gl/firm';
import { HULL_PARS, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';

/** Tiles: how far the piece reaches, and how far colour is lost (never in the rooms); how thick the front is, how far it moves what lies behind it. [Claude, for testing] */
const FAR = 44, REACH = 12;
const FRONT = { thick: 0.8, shift: 0.55, shade: 0.22 };
/** Fronts under way at once; how dark the picture gets round the light while the eye is dazzled. */
export const FRONTS = 3;
const DUSK = 0.15;

const VERT = /* glsl */ `
  uniform vec3 uAt;
  varying vec2 vP; varying vec2 vAt; varying vec2 vX; varying vec2 vZ;
  vec4 seen(vec3 p) { return projectionMatrix * viewMatrix * vec4(p, 1.0); }
  void main() {
    vP = position.xy * ${(FAR * 2).toFixed(1)}; vec3 at = vec3(uAt.x + vP.x, 0.0, uAt.y + vP.y);
    gl_Position = seen(at); vAt = at.xz;
    vX = (seen(at + vec3(1, 0, 0)) - gl_Position).xy * 0.5; vZ = (seen(at + vec3(0, 0, 1)) - gl_Position).xy * 0.5;
    gl_Position.z = 0.0;
  }`;
/** How far a front may change the light of a place it passes over, up and down, of 1. [Claude, for testing] */
const GUST = { up: 0.03, down: 0.045 };
const FRAG = /* glsl */ `
  uniform sampler2D tUnder; uniform vec2 uScreen; uniform vec3 uAt; uniform vec3 uWave[${FRONTS}]; uniform float uDusk; uniform float uGrow;
  ${HULL_PARS}
  varying vec2 vP; varying vec2 vAt; varying vec2 vX; varying vec2 vZ;
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  const vec3 GREY = vec3(0.3, 0.59, 0.11);
  /** Colour lost near the light, and what it falls on over-lit; whatever stands in a shadow stays dark. */
  vec3 paled(vec3 c, float k, float r) {
    // what glows of itself keeps its colour: far brighter in red than sunlit sand ever is
    k *= 1.0 - smoothstep(0.85, 1.4, c.r - c.b) * smoothstep(0.52, 0.4, c.g / max(c.r, 1e-3));
    float grey = dot(c, GREY), glare = k * smoothstep(5.0 + 4.5 * uGrow, 1.5 + 3.0 * uGrow, r);
    grey = mix(grey, (1.0 - exp(-grey * grey * 22.0 - grey * 1.2)) * (0.72 + 0.28 * uGrow), glare);
    return mix(c, vec3(grey) * vec3(1.0, 1.0, 1.015), k);
  }
  void main() {
    float r = length(vP); vec2 way = vP / max(r, 0.01);
    // the air ahead of it was not even, so the front is no drawn circle
    float push = 0.0, dust = 0.0, ash = 0.0;
    for (int i = 0; i < ${FRONTS}; i++) {
      vec3 w = uWave[i]; if (w.y < 0.01) continue; float thick = ${FRONT.thick.toFixed(2)} * (0.7 + 0.5 * w.y), x = (r - w.x - (n2(way * 2.6 + w.z) - 0.5) * 2.4 - (n2(way * 7.0 + w.z) - 0.5) * 0.7) / thick;
      push += x * exp(-x * x) * w.y * (0.55 + 0.9 * n2(way * 2.1 + w.z + 5.0)) * smoothstep(3.8, 6.0, r);
      // What it tears off the ground: gusts of dust and ash behind it, a few bunches of unequal reach with nothing between
      // them, that curl as they lose their speed. Every front is stronger on another side.
      float side = 0.65 + 0.5 * dot(way, vec2(cos(w.z * 2.4), sin(w.z * 2.4))), reach = 3.0 + 13.0 * side * smoothstep(0.25, 0.8, n2(way * 1.5 + w.z * 1.9) * 0.6 + n2(way * 4.3 + w.z * 0.7 + 3.0) * 0.4) * 1.3;
      float d = w.x - r + (n2(way * 3.3 + w.z) - 0.5) * 3.6, spent = r / reach, turn = (n2(way * 2.2 + w.z + 60.0) - 0.5) * 1.5 * spent * spent;
      vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vP, at = q / max(r, 0.01);
      q += 0.9 * (vec2(n2(q * 0.55 + w.z), n2(q * 0.55 + w.z + 20.0)) - 0.5) * spent;
      float band = smoothstep(-0.3, 0.7, d) * smoothstep(4.8, 1.2, d) * smoothstep(2.0, 3.4, r) * smoothstep(1.05, 0.7, spent) * min(w.y * 1.4, 1.6);
      // stretched along its way while it is fast, lumps when it is spent
      float lump = n2(q * 0.9 - way * w.x * 0.5) * 0.5 + n2(q * 2.3 - way * w.x * 1.1 + 11.0) * 0.5, thread = n2(at * 7.0 + w.z + d * 0.16) * 0.6 + n2(at * 19.0 - w.z + d * 0.3) * 0.4, stuff = mix(thread, lump, 0.35 + 0.5 * smoothstep(0.2, 0.9, spent));
      dust += band * smoothstep(0.3, 0.8, stuff) * 1.25; ash += band * smoothstep(0.34, 0.74, mix(n2(at * 9.0 + w.z + 40.0 - d * 0.2), n2(q * 1.4 - way * w.x * 0.7 + 30.0), 0.5));
    }
    if (uGrow < 0.0) { dust = 0.0; ash = 0.0; } // there the ground itself sends out its dust (fx/torn.ts)
    float open = smoothstep(0.2, 0.7, nmBeside(vAt)); push *= open; dust = min(dust * open, 1.0); ash = min(ash * open, 1.0);
    vec2 to = way * push * -${FRONT.shift.toFixed(2)};
    vec3 c = texture2D(tUnder, gl_FragCoord.xy / uScreen + vX * to.x + vZ * to.y).rgb;
    float k = uAt.z * smoothstep(${REACH.toFixed(1)} + 1.5 * n2(vP * 0.4), 5.5, r) * smoothstep(0.0, 0.6, nmBeside(vAt));
    float all = k + abs(push) + dust + ash, dim = ${DUSK.toFixed(2)} * uDusk * smoothstep(3.0, 8.0, r) * smoothstep(${(FAR - 1).toFixed(1)}, ${(FAR - 9).toFixed(1)}, r);
    if (all + uDusk < 0.004) discard;
    #ifdef ROOM
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - (1.0 - smoothstep(0.0, 0.05, all)) * (1.0 - dim)); return;
    #endif
    vec3 bare = paled(texture2D(tUnder, gl_FragCoord.xy / uScreen).rgb, k, r);
    if (dust + ash + abs(push) > 0.004) {
      // it takes its light from the foot alone: bright close to it, soon dark; and dark where the ground lies in a shadow
      c *= 1.0 + push * ${FRONT.shade.toFixed(2)}; float grey = dot(c, GREY), near = 1.0 / (1.0 + r * r * 0.018);
      vec3 dusty = paled(mix(c * (1.0 - 0.75 * ash), vec3(grey / (grey + 0.1) * 0.95 * near + grey * 0.2) * vec3(1.0, 0.98, 0.95), 0.85 * dust), k, r);
      // Several fronts a second pass over a place, and none of them may flash: a gust shows by its colour and its grain, bent
      // air by what it moves on the dim sand. White-hot ground and outlines before the glare stay nearly in their places,
      // for every place keeps its light to within less than a tenth, which is where a flash begins.
      float was = pow(dot(bare, GREY), 2.2), is = pow(dot(dusty, GREY), 2.2), by = is - was, most = by > 0.0 ? ${GUST.up.toFixed(3)} : ${GUST.down.toFixed(3)};
      by *= most / (most + abs(by)); bare = dusty * pow((was + by) / max(is, 1e-4), 1.0 / 2.2);
    }
    gl_FragColor = vec4(bare * (1.0 - dim), 1.0);
  }`;

export class Bleach {
  private readonly at = { value: new THREE.Vector3() };
  private readonly wave = { value: Array.from({ length: FRONTS }, () => new THREE.Vector3()) };
  private readonly dusk = { value: 0 };
  private readonly grow = { value: 0 };
  private readonly room: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene) {
    const uniforms = { ...sharedUniforms('uHull'), tUnder: CLOUD_FRAME.tUnder, uScreen: CLOUD_FRAME.uScreen, uAt: this.at, uWave: this.wave, uDusk: this.dusk, uGrow: this.grow };
    // `tUnder` is older than what other weapons may have lit in the picture since. So it is laid on in two goes: the first
    // makes room only where colour or air really change and darkens the rest, the second puts the altered copy there and
    // everywhere else leaves whichever is brighter. So their light stays, and the beam alone looks as it did.
    const shared = { uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }, plane = new THREE.PlaneGeometry(1, 1);
    this.room = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...shared, name: 'bleachRoom', defines: { ROOM: 1 } }));
    this.mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...shared, name: 'bleach', blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    for (const [m, order] of [[this.room, -3], [this.mesh, -2]] as const) {
      m.frustumCulled = m.visible = false;
      m.renderOrder = order;
      firm(m.material);
      scene.add(m);
    }
  }
  /** `k` = 0-1 how much colour is lost; of every front the tiles it has run, how hard it still is, and a number of its own; `dusk` = 0-1 how far the eye is closed; `grow` = 0-1 how far the over-lit ground has spread, below 0 = hardly beyond the middle. */
  show(x: number, y: number, k: number, fronts: readonly { far: number; push: number; seed: number }[], dusk: number, grow: number): boolean {
    this.mesh.visible = this.room.visible = k > 0.004 || dusk > 0.004 || fronts.some((f) => f.push > 0.01);
    this.at.value.set(x, y, k);
    this.wave.value.forEach((v, i) => v.set(fronts[i]?.far ?? 0, fronts[i]?.push ?? 0, fronts[i]?.seed ?? 0));
    this.dusk.value = dusk;
    this.grow.value = grow;
    return this.mesh.visible;
  }
  hide(): void {
    this.mesh.visible = this.room.visible = false;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.room.removeFromParent();
    this.room.material.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
