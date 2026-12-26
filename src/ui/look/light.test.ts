import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Cells } from './gl/cells';
import { lit, shared, style } from './gl/lit';
import { Still } from './gl/still';
import { Uploads } from './gl/uploads';
import { LightRig } from './lights';
import { FIGHT_SHADE, shadeAt, tierAt } from './tiers';

describe('what the light picture leaves out', () => {
  /** A flat sheet of `n` x `n` tiles, two triangles each. */
  const sheet = (n: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(n, n, n, n).rotateX(-Math.PI / 2).translate(n / 2, 0, n / 2);
    return g;
  };
  /** The middles of all triangles that are drawn. */
  const drawn = (g: THREE.BufferGeometry): [number, number][] => {
    const [at, index] = [g.getAttribute('position'), g.getIndex() as THREE.BufferAttribute];
    return Array.from({ length: g.drawRange.count / 3 }, (_, i) => {
      const v = [0, 1, 2].map((k) => index.getX(i * 3 + k));
      const mean = (get: (p: number) => number): number => v.reduce((s, p) => s + get(p), 0) / 3;
      return [mean((p) => at.getX(p)), mean((p) => at.getZ(p))];
    });
  };
  const within = ([x, z]: [number, number], [x0, x1, z0, z1]: readonly number[]): boolean => x > (x0 as number) && x < (x1 as number) && z > (z0 as number) && z < (z1 as number);

  it('draws every triangle in view, over the edge of a copy too, and few others', () => {
    const n = 32;
    const all = sheet(n);
    const cells = new Cells(all, [{ x: 0, z: 0 }, { x: n, z: 0 }]);
    const view = [27, 38, 3, 12] as const;
    cells.view(...view);
    const seen = drawn(all);
    const [w, h] = [view[1] - view[0], view[3] - view[2]];
    expect(seen.filter((p) => within(p, view)).length).toBe(w * h * 2);
    expect(seen.length).toBeLessThan((w + 8) * (h + 8) * 2);
    cells.view(-1, 2 * n + 1, -1, n + 1);
    expect(drawn(all).length).toBe(n * n * 2 * 2);
    // In the order of the mesh, copy after copy: of two that lie equally high, it decides which one is seen.
    const one = sheet(n);
    one.setDrawRange(0, n * n * 6);
    const plain = drawn(one);
    const thirds = (all: [number, number][]): number[] => all.flat().map((v) => Math.round(v * 3));
    expect(thirds(drawn(all))).toEqual(thirds([...plain, ...plain.map(([x, z]): [number, number] => [x + n, z])]));
  });

  it('has the shadow of the sun ready before the sun first shines: a picture that begins by night reads it too', () => {
    const ready: THREE.WebGLRenderTarget[] = [];
    const rig = new LightRig(new THREE.Scene(), 'light', { initRenderTarget: (target) => void ready.push(target as THREE.WebGLRenderTarget) });
    expect(ready.map((target) => target.depthTexture)).toEqual([shared.uSunMap.value]);
    expect(shared.uSunMap.value).toBeInstanceOf(THREE.DepthTexture);
    rig.dispose();
  });

  it('draws the shadow of the sun with every picture while the machine drives, and its raster rests with the ground', () => {
    const scene = new THREE.Scene();
    const rig = new LightRig(scene, 'light');
    const sun = scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight) as THREE.DirectionalLight;
    /** One picture: is the shadow drawn anew, and where on the ground is the middle of its raster? */
    const picture = (view: { x: number; y: number }, driven: { x: number; y: number }, rest: { x: number; y: number }) => {
      sun.shadow.needsUpdate = false;
      rig.begin();
      rig.apply(tierAt(1, 0), view, { x: 20, y: 10 }, [], 1, 1, 0, driven, rest);
      return { anew: sun.shadow.needsUpdate, x: sun.target.position.x + driven.x, y: sun.target.position.z + driven.y };
    };
    const stands = Array.from({ length: 6 }, () => picture({ x: 50, y: 40 }, { x: 0, y: 0 }, { x: 0, y: 0 }).anew);
    expect(stands).toEqual([true, false, true, false, true, false]);
    // By day: the view goes with the ground, in uneven steps.
    let far = 0;
    const from = picture({ x: 50, y: 40 }, { x: 0, y: 0 }, { x: 0, y: 0 });
    for (let i = 0; i < 40; i++) {
      const went = 0.013 + 0.017 * (i % 3);
      far += went;
      const { anew, x, y } = picture({ x: 50 - far, y: 40 - far / 2 }, { x: far, y: far / 2 }, { x: -went, y: -went / 2 });
      expect(anew).toBe(true);
      expect(x).toBeCloseTo(from.x, 9);
      expect(y).toBeCloseTo(from.y, 9);
    }
    rig.dispose();
  });

  it('sends a list of numbers to a shader only when it is new to it', () => {
    const lamps = { value: [new THREE.Vector3(1, 2, 3), new THREE.Vector3()] };
    const count = { value: 1 };
    const uploads = new Uploads({ lamps, count });
    let sent = 0;
    const slot = { id: 'lamps', setValue: () => void sent++ };
    const other = { id: 'count', setValue: () => void sent++ };
    const program = { getUniforms: () => ({ seq: [slot, other] }) };
    const renderer = { info: { programs: [program] } } as unknown as THREE.WebGLRenderer;
    const draw = (): number => {
      sent = 0;
      uploads.look();
      for (let k = 0; k < 3; k++) (slot.setValue as (gl: unknown, v: unknown) => void)(null, lamps.value);
      uploads.teach(renderer);
      return sent;
    };
    expect(draw()).toBe(3); // three.js as it is
    expect(draw()).toBe(1);
    expect(draw()).toBe(0);
    (lamps.value[1] as THREE.Vector3).set(4, 5, 6);
    expect(draw()).toBe(1);
    // A list of its own under the same name is always sent.
    sent = 0;
    (slot.setValue as (gl: unknown, v: unknown) => void)(null, []);
    expect(sent).toBe(1);
  });
});

describe('a pause', () => {
  it('draws a picture again only when something in it has changed, whatever that is', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera();
    const lamp = new THREE.SpotLight();
    const crowd = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 4);
    const parts = new Float32Array(4 * 2 * 4);
    Object.assign(crowd, { tex: new THREE.DataTexture(parts, 2, 4, THREE.RGBAFormat, THREE.FloatType) });
    crowd.count = 3;
    // As the light of a planned thing has it (stamp.ts): the same table is a number of its shader, too.
    crowd.material = new THREE.ShaderMaterial({ uniforms: { uRigTex: { value: (crowd as unknown as { tex: THREE.Texture }).tex } } });
    const sign = new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.ShaderMaterial({ uniforms: { uK: { value: 1 } } }));
    const at = new THREE.InstancedBufferAttribute(new Float32Array(8), 4);
    sign.geometry.setAttribute('iA', at);
    (sign.geometry as THREE.InstancedBufferGeometry).instanceCount = 1;
    scene.add(lamp, crowd, sign);
    const uniforms = { uList: { value: [new THREE.Vector4(), new THREE.Vector4()] } };
    const still = new Still();
    const more = [1, 2];
    const same = (): boolean => still.same([scene], camera, uniforms, more);
    expect([same(), same()]).toEqual([false, true]);
    const changes: Record<string, () => void> = {
      'a lamp dims': () => void (lamp.intensity = 0.5),
      'a lamp goes out': () => void (lamp.visible = false),
      'a copy moves': () => void (crowd.instanceMatrix.array[2 * 16 + 12] = 0.1),
      'a part of a copy turns': () => void (parts[2 * 2 * 4] = 0.1),
      'one copy less': () => void (crowd.count = 2),
      'a sign moves': () => void (at.array[0] = 1),
      'one sign more': () => void ((sign.geometry as THREE.InstancedBufferGeometry).instanceCount = 2),
      'a number of a shader': () => void ((sign.material as THREE.ShaderMaterial).uniforms.uK = { value: 2 }),
      'a number of all shaders': () => void uniforms.uList.value[1]?.setW(2),
      'a number of the last pass': () => void (more[1] = 3),
      'the camera': () => camera.position.setX(1),
    };
    for (const [what, change] of Object.entries(changes)) {
      change();
      camera.updateMatrixWorld();
      expect([what, same(), same()]).toEqual([what, false, true]);
    }
    // A table that is sent anew with the same rows changes nothing.
    (crowd as unknown as { tex: THREE.Texture }).tex.needsUpdate = true;
    expect(same()).toBe(true);
    // Room for copies that are not there is not looked at; a picture that is gone is drawn in any case.
    crowd.instanceMatrix.array[3 * 16 + 12] = 5;
    expect(same()).toBe(true);
    still.forget();
    expect(same()).toBe(false);
  });
});

describe('the base while the lever is down', () => {
  it('takes less of the sun and the sky, and all of it again when the lever is up', () => {
    expect(shadeAt(0)).toBe(1);
    expect(shadeAt(1)).toBeCloseTo(FIGHT_SHADE);
    expect(FIGHT_SHADE).toBeLessThan(0.5);
    expect(FIGHT_SHADE).toBeGreaterThan(0);
  });

  it('is shaded in the light version and in the full one: the sun and the sky, on the hull alone', () => {
    const was = style.lean;
    try {
      for (const lean of [true, false]) {
        style.lean = lean;
        const mat = lit(new THREE.MeshStandardMaterial());
        const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
        const sh = { uniforms: {} as Record<string, unknown>, vertexShader, fragmentShader };
        (mat.onBeforeCompile as unknown as (s: typeof sh) => void)(sh);
        expect(sh.uniforms.uShade).toBe(shared.uShade);
        expect(sh.fragmentShader).toContain('mix( 1.0, uShade, nmAboard() )');
        for (const use of lean ? ['0.5 * nmN.y ) * nmDay', 'nmHid * nmDay'] : ['directLight.color *= nmShade()', 'irradiance *= nmShade()']) expect(sh.fragmentShader.split(use)).toHaveLength(2);
      }
    } finally {
      style.lean = was;
    }
  });
});

describe('the shaders', () => {
  /**
   * The light picture does not ask the graphics card whether a shader is well (painter.ts), and a card says no more than a
   * warning: a name that is used and nowhere declared left the deck black once. No card is needed to see that.
   */
  it('declares every name of its own in every shader before it is used', () => {
    const TYPE = /^(?:(?:const|uniform|varying|in|out|inout|flat|highp|mediump|lowp)\s+)*(?:IncidentLight|void|bool|int|float|[iv]?vec[234]|mat[234]|sampler\w+)\s+/;
    /** The text with the pieces of three.js in it, and only the branches that these settings take. */
    const whole = (text: string, defines: Record<string, unknown>): string => {
      let all = text;
      while (/^[ \t]*#include <\w+>/m.test(all)) all = all.replace(/^[ \t]*#include <(\w+)>/gm, (_, name: string) => THREE.ShaderChunk[name as keyof typeof THREE.ShaderChunk]);
      const open: boolean[] = [];
      return all.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').split('\n').filter((line) => {
        const own = /^\s*#if (NM_\w+) (==|>) (\d)\s*$/.exec(line);
        if (own) return void open.push(own[2] === '>' ? Number(defines[own[1] as string]) > Number(own[3]) : Number(defines[own[1] as string]) === Number(own[3]));
        // What three.js asks for itself is left standing, both ways.
        if (/^\s*#if/.test(line)) return open.push(true), false;
        if (/^\s*#endif/.test(line)) return void open.pop();
        if (/^\s*#el/.test(line)) return void (/NM_/.test(line) || !open.at(-1) ? (open[open.length - 1] = !open.at(-1)) : 0);
        return open.every(Boolean);
      }).join('\n');
    };
    const unknown = (text: string): string[] => {
      const known = new Set<string>();
      const lost = new Set<string>();
      for (const [, name] of text.matchAll(/#define (\w+)/g)) known.add(name as string);
      for (const part of text.replace(/^\s*#define.*$/gm, '').replace(/^\s*NM_\w+\(.*$/gm, '$&;').split(/[;{}]/)) {
        const said = part.trim().replace(/^for\s*\(\s*/, '');
        const type = TYPE.exec(said);
        let depth = 0;
        let last = type ? 'type' : '';
        for (const [word] of (type ? said.slice(type[0].length) : said).matchAll(/[A-Za-z_]\w*|[(),\][]|[^\s\w]/g)) {
          if (word === '(' || word === '[') depth++;
          else if (word === ')' || word === ']') depth--;
          else if (/^(nm|rk|u|vNm)[A-Z]/.test(word)) {
            if (type && depth === 0 && (last === 'type' || last === ',')) known.add(word);
            else if (!known.has(word)) lost.add(word);
          }
          last = word;
        }
      }
      return [...lost];
    };
    expect(unknown('float nmA = 1.0, nmB = nmA; void main() { nmB += nmLost( nmA ); }')).toEqual(['nmLost']);
    const kinds = [{}, { heat: true }, { vmat: false, gaze: true, relief: true }, { shard: true }, { shard: true, hot: true, rig: {} }, { rig: {} }, { edge: true, rig: {} }, { rock: 'rock' }, { rock: 'soil' }] as const;
    const was = style.lean;
    for (const lean of [true, false]) {
      style.lean = lean;
      for (const kind of kinds) {
        const mat = lit(new THREE.MeshStandardMaterial({ vertexColors: true }), kind);
        const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
        mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
        const defines = (mat as { defines?: Record<string, unknown> }).defines ?? {};
        for (const part of ['vertexShader', 'fragmentShader'] as const) expect({ lean, kind, part, lost: unknown(whole(shader[part], defines)) }).toEqual({ lean, kind, part, lost: [] });
      }
    }
    style.lean = was;
  });
});
