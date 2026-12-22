import * as THREE from 'three';
import type { Board } from '../../sim/battle/battle';
import type { Cues, Quality } from '../painter';
import type { Show } from '../show';
import type { LightRig } from './lights';
import type { Tier } from './tiers';

export class LookFx {
  calm = false;
  noShake = false;
  bakedMB = 0;
  readonly cues: Cues;
  constructor(_scene: THREE.Scene, _renderer: THREE.WebGLRenderer, _quality: Quality) {
    const no = (): void => undefined;
    this.cues = { clear: no, leverPulled: no, shot: no, shellFired: no, shellLanded: no, monsterDied: no, wallStruck: no, wrecked: no, otterFell: no, built: no, worked: no, made: no, woke: no, drivesOff: no, anchored: no };
  }
  clear(): void {}
  update(_board: Board, _show: Show, _dt: number): void {}
  shakeOffset(): readonly [number, number] { return [0, 0]; }
  light(_rig: LightRig, _now: number): void {}
  draw(_tier: Tier, _lift: number): void {}
  clouds(): THREE.Scene | null { return null; }
  dispose(): void {}
}
