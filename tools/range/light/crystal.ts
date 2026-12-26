/**
 * The glass of the prism tower as a thick clear crystal: one looks into it. Its surface is one closed body of flat facets;
 * for every point of it the shader follows the eye's way through the glass, bent once where it enters, to where it leaves
 * again: there it sees the wing behind, the edges of the far facets, or what lies beyond the tower. While the beam goes
 * through, the way of the light stands in it. White and grey only. One draw call for each tower. On trial, for looking
 * only; all numbers: [Claude, for testing].
 */
import * as THREE from 'three';
import { BLOCK, block } from './gates';

type Vec = readonly [number, number, number];

/** The flat faces of the crystal about its middle: for the drawing, and as planes (outward, how far from the middle). */
function cut(): { geometry: THREE.BufferGeometry; planes: THREE.Vector4[] } {
  const loops = block(0).map((l) => l.map(([x, y, z]) => new THREE.Vector3(x, y, z))), faces: THREE.Vector3[][] = [loops[0] as THREE.Vector3[], loops[loops.length - 1] as THREE.Vector3[]];
  for (let k = 0; k + 1 < loops.length; k++) for (let i = 0; i < 8; i++) {
    const [a, b] = [loops[k] as THREE.Vector3[], loops[k + 1] as THREE.Vector3[]], n = (i + 1) % 8;
    faces.push([a[i], a[n], b[n], b[i]] as THREE.Vector3[]);
  }
  const P: number[] = [], of: number[] = [], planes: THREE.Vector4[] = [];
  faces.forEach((f, at) => {
    const [a, b, c] = f as [THREE.Vector3, THREE.Vector3, THREE.Vector3], n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), out = n.dot(a) > 0;
    if (!out) n.negate();
    planes.push(new THREE.Vector4(n.x, n.y, n.z, n.dot(a)));
    for (let i = 1; i + 1 < f.length; i++) for (const v of out ? [a, f[i], f[i + 1]] : [a, f[i + 1], f[i]]) {
      P.push(...(v as THREE.Vector3).toArray());
      of.push(at);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geometry.setAttribute('aFace', new THREE.Float32BufferAttribute(of, 1));
  return { geometry, planes };
}

const VERT = /* glsl */ `
  attribute float aFace; varying vec3 vP; varying vec3 vW; varying float vFace;
  void main() { vP = position; vFace = aFace; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const frag = (faces: number): string => /* glsl */ `
  uniform vec4 uFace[${faces}]; uniform vec2 uTurn; uniform float uLevel; uniform float uOut; uniform float uNear; uniform vec3 uCome; uniform vec3 uGo;
  varying vec3 vP; varying vec3 vW; varying float vFace;
  // what stands round it, in greys: light from above, dim from below, one large soft window
  float around(vec3 d) { return mix(0.05, 0.7, smoothstep(-0.2, 0.9, d.y)) + 0.45 * smoothstep(0.72, 0.86, dot(d, vec3(0.51, 0.62, 0.6))); }
  // how near a point of face f is to its next edge
  float edge(vec3 p, int f) {
    float near = 9.0; vec3 n = uFace[f].xyz;
    for (int i = 0; i < ${faces}; i++) if (i != f) { float c = dot(n, uFace[i].xyz); near = min(near, (uFace[i].w - dot(uFace[i].xyz, p)) / sqrt(max(1.0 - c * c, 1e-4))); }
    return near;
  }
  // how near the eye's way p + d t, 0..far, comes to the light's way b * (0..1)
  float gap(vec3 p, vec3 d, float far, vec3 b) {
    float bb = dot(b, b), db = dot(d, b), s = clamp((dot(p, b) - dot(p, d) * db) / max(bb - db * db, 1e-3), 0.0, 1.0), t = clamp(dot(b * s - p, d), 0.0, far);
    s = clamp(dot(p + d * t, b) / bb, 0.0, 1.0);
    return length(p + d * t - b * s);
  }
  void main() {
    vec3 eye = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - vW);
    eye = vec3(uTurn.x * eye.x - uTurn.y * eye.z, eye.y, uTurn.y * eye.x + uTurn.x * eye.z);
    int f = int(vFace + 0.5); vec3 n = uFace[f].xyz, d = refract(-eye, n, 1.0 / 1.45);
    float far = 9.0; int at = f;
    for (int i = 0; i < ${faces}; i++) { float c = dot(uFace[i].xyz, d); if (c > 1e-4 && i != f) { float t = (uFace[i].w - dot(uFace[i].xyz, vP)) / c; if (t < far) { far = t; at = i; } } }
    vec3 q = vP + d * far, m = uFace[at].xyz, o = refract(d, -m, 1.45);
    // where it leaves: thrown back inside, against a wing, or out into the open
    float seen, solid;
    if (dot(o, o) < 0.5) { seen = 0.4 * around(reflect(d, m)); solid = 0.8; }
    else {
      float s = (sign(o.z) * ${BLOCK.gap.toFixed(3)} - q.z) / (abs(o.z) < 1e-3 ? 1e-3 : o.z); vec3 w = q + o * s;
      bool wing = s > 0.0 && abs(w.x) < 0.56 && abs(w.y) < 1.05;
      seen = wing ? 0.1 + 0.05 * step(abs(w.x), 0.39) : 0.3; solid = wing ? 0.82 : 0.34;
    }
    // thick: the longer the way, the paler
    float thick = 1.0 - exp(-0.75 * far), c = max(dot(n, eye), 0.0), shine = 0.06 + 0.94 * pow(1.0 - c, 5.0);
    // every pair of facets, near and far, turns the light its own way: that is what makes a cut stone
    float turned = 0.5 + 0.5 * sin(dot(m, vec3(5.1, 2.3, 3.7)) + 2.0 * dot(n, vec3(1.9, 3.1, 2.7)));
    float col = mix(seen * (solid < 0.5 ? solid : 1.0), mix(0.015, 0.5, turned * turned * turned) + 0.3 * smoothstep(0.7, 1.7, far), 0.22 + 0.45 * thick), a = mix(solid, 1.0, 0.22 + 0.45 * thick);
    col = mix(col, around(reflect(-eye, n)), shine + 0.1); a = mix(a, 1.0, shine + 0.1);
    float px = max(length(fwidth(vP)), 1e-4), front = edge(vP, f), back = edge(q, at), high = smoothstep(0.003, 0.008, px); // from the game's height its body counts, not its lines
    float line = 1.0 - smoothstep(0.001, 0.001 + max(px * 1.2, 0.007), front), inner = 1.0 - smoothstep(0.003, 0.003 + max(px * 1.5, 0.012), back);
    line *= 1.0 - 0.6 * high; inner *= 1.0 - 0.8 * high;
    col = mix(col, 0.75, 0.3 * inner); a = mix(a, 1.0, 0.3 * inner);
    col = mix(col, 0.95, 0.34 * line); a = mix(a, 1.0, 0.34 * line);
    col *= uLevel;
    // the light in it: its way is the brightest, the rest of the glass is filled and keeps its facets
    float k = uOut + 0.1 * uNear;
    if (k > 0.001) {
      float r = gap(vP, d, far, -uCome), g = gap(vP, d, far, uGo), way = max(exp(-r * r / 0.0045), exp(-g * g / 0.011)), halo = max(exp(-r * r / 0.05), exp(-g * g / 0.09));
      float fill = mix(0.1, 0.62, turned) * (0.45 + 0.9 * halo) + 0.3 * line + 0.14 * inner;
      col = mix(col, fill, min(k, 1.0) * 0.9) + k * 3.6 * way * uOut + 0.5 * uNear * way * (1.0 - uOut); a = mix(a, 1.0, min(1.0, k * (0.55 + 0.45 * max(way, halo))));
    }
    gl_FragColor = vec4(vec3(col), a);
  }`;

export class Crystal {
  readonly group = new THREE.Group();
  private readonly body = cut();
  private n = 0;

  begin(): void {
    this.n = 0;
    for (const m of this.group.children) m.visible = false;
  }
  /** `turn`: how the head stands about the upright; `come`, `go`: which way the light comes and leaves, one long; `level`: how light it is round it. */
  put(s: { x: number; y: number; z: number; turn: number; come: Vec; go: Vec; near: number; out: number; level: number }): void {
    let mesh = this.group.children[this.n++] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined;
    if (!mesh) {
      const { geometry, planes } = this.body;
      mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        name: 'crystal', vertexShader: VERT, fragmentShader: frag(planes.length), transparent: true, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uFace: { value: planes }, uTurn: { value: new THREE.Vector2() }, uLevel: { value: 1 }, uOut: { value: 0 }, uNear: { value: 0 }, uCome: { value: new THREE.Vector3() }, uGo: { value: new THREE.Vector3() } },
      }));
      this.group.add(mesh);
    }
    mesh.visible = true;
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.y = s.turn;
    const u = mesh.material.uniforms as Record<string, { value: never }>, back = new THREE.Matrix4().makeRotationY(-s.turn);
    (u.uTurn as { value: THREE.Vector2 } | undefined)?.value.set(Math.cos(s.turn), Math.sin(s.turn));
    (u.uCome as { value: THREE.Vector3 } | undefined)?.value.set(...s.come).applyMatrix4(back);
    (u.uGo as { value: THREE.Vector3 } | undefined)?.value.set(...s.go).applyMatrix4(back);
    for (const [name, v] of [['uLevel', s.level], ['uOut', s.out], ['uNear', s.near]] as const) (u[name] as { value: number }).value = v;
  }
  dispose(): void {
    this.group.removeFromParent();
    this.body.geometry.dispose();
    for (const m of this.group.children) ((m as THREE.Mesh).material as THREE.Material).dispose();
  }
}
