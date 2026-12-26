/**
 * The shadow that smoke throws by day: soft, broken, and as far from the smoke as the smoke stands high.
 *
 * Every cloud is drawn once more, very small, into ONE map of the ground (how much smoke the sun has to get through to
 * reach a spot); one draw then darkens the finished picture by that map, sand, monsters and wall alike. So clouds that
 * lie over each other make no blacker shadow than thick smoke does, and thin smoke makes a thin one. What still burns
 * throws none.
 *
 * For any weapon: `lay` the ground it covers, `takes` each Plumes once, `show` once a picture, after their `end`.
 * Without sun nothing is drawn. [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import { GROUND_Y, TILT } from '../dims';
import { HULL_PARS, sharedUniforms } from '../gl/lit';

/** Spots of the map from side to side: few, the shadow is soft anyhow. */
const SIZE = { high: 176, low: 136, light: 96 } as const;
/** Of the width of a cloud: how high the smoke stands that throws the shadow. How dark the thickest is at most; how far it reaches in over the wall, and how much lower the lower parts of the smoke stand (tiles); how much more ground than the smoke it is given. */
const LOOK = { high: 0.38, dark: 1.05, over: 1.1, lower: 0.9, room: 1.35 } as const;
const A = (TILT * Math.PI) / 180;

/** What a set of clouds hands over: its copies' numbers and its pictures (Plumes.casts). */
export interface Casts {
  geometry: THREE.InstancedBufferGeometry;
  tB: THREE.Texture;
  aspect: number;
}

export class SmokeShade {
  private readonly map: THREE.WebGLRenderTarget;
  private readonly flat = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly seen: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly box = new THREE.Vector3(0, 0, 40);
  private readonly shared = sharedUniforms('uAmbient', 'uSunDir', 'uSunCol', 'uHull');
  readonly bytes: number;
  /** Whether the map was drawn for the last picture. */
  private fresh = false;

  constructor(scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, quality: 'high' | 'low' | 'light', order: number) {
    const size = SIZE[quality];
    this.map = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.bytes = 2 * size * size;
    this.flat.matrixWorldAutoUpdate = false;
    this.seen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      name: 'smoke shade', transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...this.shared, tMap: { value: this.map.texture }, uBox: { value: this.box }, uStep: { value: 0.9 / size } },
      vertexShader: /* glsl */ `
        uniform vec3 uBox; uniform vec3 uAmbient; uniform vec3 uSunCol; uniform vec3 uSunDir; varying vec2 vAt; varying vec2 vW; varying float vSun; varying vec2 vLow;
        void main() {
          vAt = position.xy + 0.5; vW = uBox.xy + vAt * uBox.z;
          float sun = dot(uSunCol, vec3(0.2126, 0.7152, 0.0722)) * max(uSunDir.y, 0.0), sky = dot(uAmbient, vec3(0.2126, 0.7152, 0.0722)) * 0.7;
          vLow = -uSunDir.xz / max(uSunDir.y, 0.2) * ${LOOK.lower.toFixed(2)} / uBox.z;
          vSun = sun / max(sun + sky, 1e-4);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, ${GROUND_Y.toFixed(2)}, vW.y, 1.0); gl_Position.z = 0.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap; uniform float uStep; varying vec2 vAt; varying vec2 vW; varying float vSun; varying vec2 vLow;
        ${HULL_PARS}
        float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          // smoke is no board: its lower parts throw theirs nearer to it, so the shadow hangs together with the smoke
          vec2 at = vAt + (vec2(n2(vW * 1.3), n2(vW * 1.3 + 19.0)) - 0.5) * uStep * 3.0; float s = uStep;
          float d = 0.32 * texture2D(tMap, at).r + 0.17 * (texture2D(tMap, at + vec2(s, 0.4 * s)).r + texture2D(tMap, at + vec2(-0.4 * s, s)).r + texture2D(tMap, at + vec2(-s, -0.4 * s)).r + texture2D(tMap, at + vec2(0.4 * s, -s)).r);
          d = max(d, max(0.9 * texture2D(tMap, at + vLow).r, 0.75 * texture2D(tMap, at + 2.0 * vLow).r));
          if (d < 0.004) discard;
          // it falls on the wall too, but fades out before the rooms
          float a = (1.0 - exp(-2.4 * d)) * ${LOOK.dark.toFixed(2)} * vSun * smoothstep(-${LOOK.over.toFixed(2)}, -0.3, nmBeside(vW));
          vec2 rim = min(vAt, 1.0 - vAt); a *= smoothstep(0.0, 0.07, min(rim.x, rim.y));
          a *= 0.86 + 0.28 * (n2(vW * 0.9 + 4.0) - 0.5);
          gl_FragColor = vec4(vec3(0.012, 0.016, 0.024) * a, a);
        }`,
    }));
    this.seen.name = 'smoke shade';
    this.seen.frustumCulled = false;
    this.seen.renderOrder = order;
    this.seen.visible = false;
    scene.add(this.seen);
  }

  /** Which part of the ground may lie in shadow: middle, and tiles from side to side. */
  lay(x: number, y: number, across: number): void {
    // The shadow lies beside its smoke, so it needs more ground than that.
    const wide = across * LOOK.room;
    this.box.set(x - wide / 2, y - wide / 2, wide);
  }

  takes({ geometry, tB, aspect }: Casts): void {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      name: 'smoke cast', transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uSunDir: this.shared.uSunDir as THREE.IUniform, tB: { value: tB }, uAspect: { value: aspect }, uBox: { value: this.box } },
      vertexShader: /* glsl */ `
        attribute vec4 iOrigin; attribute vec4 iWinA; attribute vec4 iWinB; attribute vec4 iMix; attribute vec4 iBox; attribute vec4 iLook; attribute vec4 iMore; attribute vec4 iLate;
        uniform vec3 uSunDir; uniform vec3 uBox;
        varying vec2 vP; flat varying vec4 vWinA; flat varying vec4 vWinB; flat varying vec4 vMix; flat varying float vFade;
        void main() {
          vP = iBox.xy + (position.xy + 0.5) * iBox.zw; vWinA = iWinA; vWinB = iWinB; vMix = iMix; vFade = iLook.z * pow(1.0 - fract(iLate.w) / 0.98, 1.5);
          float high = ${LOOK.high.toFixed(2)} * mix(iWinA.z, iWinB.z, iMix.x);
          vec2 t = vec2(cos(iMore.w), sin(iMore.w)), q = vec2(vP.x * iLook.y, vP.y); q = vec2(q.x * t.x - q.y * t.y, q.x * t.y + q.y * t.x);
          // where this bit of the picture stands on the ground, and from there away from the sun
          vec2 at = iOrigin.xz + (vec2(q.x, (q.y + high * ${Math.cos(A).toFixed(5)}) / ${Math.sin(A).toFixed(5)}) - uSunDir.xz / max(uSunDir.y, 0.2) * high) * iLook.x;
          gl_Position = vec4((at - uBox.xy) / uBox.z * 2.0 - 1.0, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp sampler2DArray;
        uniform sampler2DArray tB; uniform float uAspect;
        varying vec2 vP; flat varying vec4 vWinA; flat varying vec4 vWinB; flat varying vec4 vMix; flat varying float vFade;
        float smoke(vec4 win) {
          vec2 uv = (vP - win.xy) / (win.z * vec2(1.0, uAspect)) + 0.5, e = step(vec2(0.0), uv) * step(uv, vec2(1.0));
          vec4 b = texture(tB, vec3(uv, win.w)); float fire = (exp2(b.w * 8.588715) - 1.0) / 6.0 * vMix.z;
          return e.x * e.y * b.z / (1.0 + 1.5 * fire);
        }
        void main() { float d = mix(smoke(vWinA), smoke(vWinB), vMix.x) * vFade; gl_FragColor = vec4(d, 0.0, 0.0, d); }`,
    }));
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    this.flat.add(mesh);
  }

  show(): void {
    const { renderer, seen } = this;
    const sun = this.shared.uSunCol?.value as THREE.Vector3;
    const any = sun.y > 0.05 && this.flat.children.some((m) => ((m as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount > 0);
    seen.visible = any;
    // Smoke is slow: every other picture its shadow is drawn anew.
    this.fresh = any && !this.fresh;
    if (!this.fresh) return;
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(this.map);
    renderer.render(this.flat, this.cam);
    renderer.setRenderTarget(was);
  }

  dispose(): void {
    this.map.dispose();
    for (const m of this.flat.children) ((m as THREE.Mesh).material as THREE.Material).dispose();
    this.seen.removeFromParent();
    this.seen.geometry.dispose();
    this.seen.material.dispose();
  }
}
