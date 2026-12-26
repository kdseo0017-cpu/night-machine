/**
 * The pulse emitter, for looking only: one body and its staging. The one thing here that is like the game to come: it never fires by
 * itself, somebody points at a monster. How far it reaches, for how long they stand and when the next chip is in are only for the picture.
 */
import type { Object3D } from 'three';
import type { Board } from '../../../src/sim/battle/battle';
import type { Guest, Stage } from '../../../src/ui/look/fx';
import { PULSE, Pulse } from '../../../src/ui/look/fx/pulse';
import type { LightRig } from '../../../src/ui/look/lights';
import type { Strokes } from '../../../src/ui/look/strokes';
import type { Show } from '../../../src/ui/show';
import type { Field, Pack, Place, Trial, Voice } from '../pack';

class PulseTrial implements Trial, Guest {
  private readonly pulse: Pulse;
  private places: readonly Place[] = [];
  private board: Board | null = null;
  private show: Show | null = null;
  private wait: number[] = [];

  constructor(stage: Stage, private readonly field: Field) {
    this.pulse = new Pulse(stage, field);
  }
  set(_weapon: string, _form: string, places: readonly Place[]): void {
    this.places = places;
    this.wait = [];
    this.pulse.set(places);
  }
  meshes(): Object3D[] {
    return this.pulse.meshes();
  }
  ready(): boolean {
    return true;
  }
  load(on: boolean): void {
    this.pulse.load(on);
  }
  wind(seconds: number, apart = 0): void {
    this.wait = this.places.map((_, i) => seconds + apart * i);
  }
  point(id: number): void {
    this.pulse.fire(id);
  }
  /** Nobody points: each takes the largest one it reaches, the others the thick of the crowd, no two the same place. */
  fire(only: readonly number[] = this.places.map((_, i) => i)): void {
    const { board, show } = this;
    if (!board || !show) return;
    const all = [...show.monsters].map(([id, v]) => ({ id, x: v.x, y: v.y, size: board.cfg.monsters[v.def]?.size ?? 1 }));
    const taken: { x: number; y: number }[] = [];
    this.places.forEach((p, i) => {
      let best = -1, most = 0;
      for (const m of all) {
        const far = Math.hypot(m.x - p.x, m.y - p.y), ahead = (m.x - p.x) * Math.cos(p.angle) + (m.y - p.y) * Math.sin(p.angle);
        if (far > PULSE.reach || far < 2.5 || ahead < 1.5 || taken.some((t) => Math.hypot(t.x - m.x, t.y - m.y) < 4)) continue;
        const worth = (m.size >= 3 ? 1000 : 0) + all.filter((o) => Math.hypot(o.x - m.x, o.y - m.y) < PULSE.radius * 0.8).length - far * 0.2 + 5;
        if (worth > most) [best, most] = [m.id, worth];
      }
      const at = all.find((m) => m.id === best);
      if (!at) return;
      taken.push(at);
      if (only.includes(i)) this.pulse.fire(best, i);
    });
  }

  update(dt: number, board: Board, show: Show): void {
    this.board = board;
    this.show = show;
    const due = this.wait.flatMap((left, i) => (left > 0 && left <= dt ? [i] : []));
    this.wait = this.wait.map((left) => left - dt);
    if (due.length > 0) this.fire(due);
    this.pulse.update(dt, board, show);
  }
  light(rig: LightRig, calm: boolean): void {
    this.pulse.light(rig, calm);
  }
  draw(brush: Strokes, where: { ground: number; sun: number; calm: boolean }): void {
    this.pulse.draw(brush, where);
  }
  over(): boolean {
    return this.pulse.over();
  }
  dispose(): void {
    this.pulse.dispose();
  }
}

/** Noise through a filter that slides, with a hard beginning and a soft end. */
function rush(audio: BaseAudioContext, out: AudioNode, at: number, noise: AudioBuffer, type: BiquadFilterType, from: number, to: number, seconds: number, loud: number, q = 0.8): void {
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  source.buffer = noise;
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + seconds);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(loud, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  source.connect(filter).connect(gain).connect(out);
  source.start(at, (at * 0.37) % 1);
  source.stop(at + seconds + 0.02);
}
function tone(audio: BaseAudioContext, out: AudioNode, at: number, type: OscillatorType, from: number, to: number, seconds: number, loud: number, rise = 0.006): void {
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(loud, at + rise);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + seconds + 0.02);
}
const charge: Voice = (audio, out, at, power) => {
  tone(audio, out, at, 'triangle', 90, 420, 0.17, 0.16 * power, 0.1);
  tone(audio, out, at, 'sine', 180, 1260, 0.17, 0.05 * power, 0.12);
};
/** Dull and heavy: a great skin that is struck once, and the air after it. */
const thump: Voice = (audio, out, at, power, noise) => {
  tone(audio, out, at, 'sine', 92, 31, 0.55, 0.95 * power);
  tone(audio, out, at, 'triangle', 148, 44, 0.2, 0.35 * power);
  rush(audio, out, at, noise, 'lowpass', 900, 90, 0.42, 0.6 * power);
};
/** A low blow further off, and the crackle of many small discharges that thins out over the stunned. */
const burst: Voice = (audio, out, at, power, noise) => {
  tone(audio, out, at, 'sine', 64, 27, 0.7, 0.6 * power);
  rush(audio, out, at, noise, 'lowpass', 520, 70, 0.6, 0.45 * power);
  let t = 0;
  for (let i = 0; t < 1.6; i++) {
    const h = (Math.sin(i * 127.1 + 3.3) * 43758.5453) % 1, k = Math.abs(h);
    rush(audio, out, at + t, noise, 'bandpass', 2600 + 3200 * k, 1700 + 900 * k, 0.018 + 0.03 * k, (0.05 + 0.17 * k) * power * (1 - t / 1.75), 2.2);
    t += 0.012 + 0.05 * Math.abs((h * 17.7) % 1) * (1 + t);
  }
};
const click: Voice = (audio, out, at, power, noise) => {
  rush(audio, out, at, noise, 'bandpass', 1500, 700, 0.05, 0.22 * power, 3);
  tone(audio, out, at + 0.03, 'triangle', 260, 170, 0.07, 0.12 * power);
};

export const pack: Pack = {
  weapons: [{
    id: 'pulse', name: '펄스 발사기',
    forms: [{ id: 'twin', name: '1', idea: '괴물 하나를 누르면 그 둘레에서 펄스가 터지고, 안에 있던 괴물은 모두 굳는다. 칩은 잠시 뒤 새로 들어온다.', tiles: [1, 1] }],
  }],
  sounds: { charge, thump, burst, click },
  make: (stage, field) => new PulseTrial(stage, field),
};
