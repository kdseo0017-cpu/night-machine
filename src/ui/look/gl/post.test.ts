import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { style } from './lit';
import { Post } from './post';

afterEach(() => {
  style.lines = false;
});

describe('the guard against flashes', () => {
  /** The shaders of the last pass: as it is, and in a fast game. */
  const last = (trial: boolean, lean: boolean): { guard: unknown; texts: string[] } => {
    style.lines = trial;
    const post = new Post(null as unknown as THREE.WebGLRenderer, new THREE.Scene(), new THREE.OrthographicCamera(), 6, lean);
    const { finish, flowing } = post as unknown as Record<'finish' | 'flowing', THREE.ShaderMaterial>;
    return { guard: post.guard, texts: [finish.fragmentShader, flowing.fragmentShader] };
  };

  it('is there with weapons on trial only: the game itself does not carry it', () => {
    for (const lean of [false, true]) {
      const game = last(false, lean), trial = last(true, lean);
      expect(game.guard).toBeNull();
      expect(trial.guard).not.toBeNull();
      for (const text of game.texts) expect(text).not.toMatch(/tLet|let_/);
      for (const text of trial.texts) expect(text).toMatch(/\* let_\(vUv\)/);
    }
  });
});
