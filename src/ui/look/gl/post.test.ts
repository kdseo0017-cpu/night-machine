import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { tierAt } from '../tiers';
import { Post } from './post';

/** Only the bookkeeping of three.js: what stands in the scene is brought up to date once for each number of a drawing, and its shadow bears the next number. */
function counted() {
  const info = { render: { frame: 0 } };
  const upToDate = new Map<THREE.Object3D, number>();
  const missed: string[] = [];
  const see = (scene: THREE.Object3D, skips: boolean): void => scene.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh)) return;
    if (upToDate.get(o) === info.render.frame && skips) missed.push(o.name);
    upToDate.set(o, info.render.frame);
  });
  const renderer = {
    info,
    render: (scene: THREE.Object3D) => {
      see(scene, true);
      info.render.frame++;
      see(scene, false);
    },
    setRenderTarget: () => {}, getViewport: () => {}, setViewport: () => {}, setClearAlpha: () => {}, clear: () => {},
  };
  return { renderer: renderer as unknown as THREE.WebGLRenderer, missed };
}

describe('the last passes of the picture', () => {
  it('a picture after one that only builds shaders brings all copies up to date', () => {
    for (const lean of [false, true]) {
      const { renderer, missed } = counted();
      const scene = new THREE.Scene();
      const rocks = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 2);
      rocks.name = 'rocks';
      scene.add(rocks);
      const post = new Post(renderer, scene, new THREE.OrthographicCamera(), 4, lean);
      post.resize(64, 32, false);
      for (let i = 0; i < 3; i++) {
        post.render(tierAt(1, 0), null);
        post.prepare();
      }
      post.render(tierAt(1, 0), null);
      expect(missed).toEqual([]);
    }
  });
});
