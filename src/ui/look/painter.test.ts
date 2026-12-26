import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Still } from './gl/still';
import { LookPainter } from './painter';

/** What a painter without a graphics card does to its canvas, in order: a new size empties it. */
function bare(): { painter: { paced(seconds: number, script: number): void; render(...args: unknown[]): void }; done: string[] } {
  const done: string[] = [];
  const painter = Object.assign(Object.create(LookPainter.prototype), {
    size: { w: 838, h: 870 },
    quality: 'light',
    blind: false,
    sized: false,
    budget: { share: 1, frame: () => true },
    renderer: { setSize: () => done.push('size'), info: { reset() {}, render: { calls: 0, triangles: 0 } } },
    post: { resize() {}, shimmer: { set() {} }, render: () => done.push('picture') },
    relief: {},
    card: { before() {}, after() {} },
    fx: { flames: { heat: 0 }, clouds: () => null },
    flow: { share: () => 0 },
    uploads: { look() {}, teach() {} },
    frame: { calls: 0, triangles: 0 },
    prepare() {},
    outline() {},
    still: new Still(),
    scene: new THREE.Scene(),
    camera: new THREE.OrthographicCamera(),
    rig: { sets: 0, shadowsNow: () => done.push('shadows') },
    readied: 1,
  });
  return { painter, done };
}

describe('a picture that changes its size on a slow computer', () => {
  it('takes the new size right before the next picture, never after one: that would show an empty canvas', () => {
    const { painter, done } = bare();
    for (let i = 0; i < 3; i++) {
      painter.render({ sun: { r: 1 } }, {}, 1 / 60, 0);
      painter.paced(1 / 20, 0.004);
      expect(done.at(-1)).toBe('picture');
    }
    expect(done).toEqual(['size', 'picture', 'size', 'picture', 'size', 'picture']);
  });

  it('is drawn in the new size in a pause, too, where a picture that has not changed is not drawn again', () => {
    const { painter, done } = bare();
    Object.assign(painter, { flow: { share: () => 1 } });
    const tier = { exposure: 1, bloom: 1, ao: 1, vignette: 0, floor: [0, 0, 0] };
    const pictures = (): void => { for (let i = 0; i < 3; i++) painter.render(tier, { paused: true }, 1 / 60, 0); };
    pictures();
    // The one that stays has the shadows of now, though light draws them only for every second picture.
    expect(done).toEqual(['size', 'shadows', 'picture']);
    // Those that were not drawn say nothing about the graphics card.
    let told = 0;
    Object.assign(painter, { budget: { share: 1, frame: () => ++told > 0 } });
    painter.paced(1 / 20, 0.004);
    expect(told).toBe(0);
    Object.assign(painter, { sized: false });
    pictures();
    expect(done).toEqual(['size', 'shadows', 'picture', 'size', 'shadows', 'picture']);
  });
});
