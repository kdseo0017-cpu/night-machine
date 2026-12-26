/**
 * The pulse emitter, for looking only: one body and its staging. The one thing here that is like the game to come: it never fires by
 * itself, somebody points at a place. How far it reaches, for how long they stand and when the next chip is in are only for the picture.
 */
import type { Object3D } from 'three';
import type { Board } from '../../../src/sim/battle/battle';
import type { Dying, Guest, Stage } from '../../../src/ui/look/fx';
import { PULSE, Pulse, WIDEST, type Size } from '../../../src/ui/look/fx/pulse';
import type { LightRig } from '../../../src/ui/look/lights';
import type { Strokes } from '../../../src/ui/look/strokes';
import type { Spot } from '../../../src/ui/session';
import type { Show } from '../../../src/ui/show';
import type { Field, Pack, Place, Trial, Voice } from '../pack';

/** As decided for testing on 2026-12-26: before its upgrade, and after it. */
const SMALL: Size = { seconds: 3, radius: 3 }, LARGE: Size = { seconds: 5, radius: 4.5 };

class PulseTrial implements Trial, Guest {
  private readonly pulse: Pulse;
  private places: readonly Place[] = [];
  private board: Board | null = null;
  private show: Show | null = null;
  private wait: number[] = [];
  private size: Size = SMALL;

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
  /** The next ones that nobody points go there. */
  private spot: Spot | null = null;
  mark(at: Spot | null): void {
    this.spot = at;
  }
  numbers(size: Size): void {
    this.size = { seconds: size.seconds, radius: Math.min(WIDEST, size.radius) };
  }
  /** Where the last one struck. */
  struck: Spot | null = null;
  place(at: Spot): void {
    this.struck = at;
    this.pulse.fire(at, this.size);
  }
  /** The thickest of the crowd that a gun reaches, away from the places that others have; a big body counts for a few. */
  private thickest(p: Place, taken: readonly Spot[]): Spot | null {
    const { board, show, size: { radius } } = this;
    if (this.spot || !board || !show) return this.spot;
    const all = [...show.monsters.values()].map((v) => ({ x: v.x, y: v.y, worth: (board.cfg.monsters[v.def]?.size ?? 1) >= 3 ? 3 : 1 }));
    let best: Spot | null = null, most = 0;
    for (const m of all) {
      const far = Math.hypot(m.x - p.x, m.y - p.y), ahead = (m.x - p.x) * Math.cos(p.angle) + (m.y - p.y) * Math.sin(p.angle);
      if (far > PULSE.reach || far < 2.5 || ahead < far * 0.8 || taken.some((t) => Math.hypot(t.x - m.x, t.y - m.y) < radius + 1)) continue;
      const worth = all.reduce((n, o) => (Math.hypot(o.x - m.x, o.y - m.y) < radius * 0.95 ? n + o.worth : n), 0) - far * 0.1 + 2;
      if (worth > most) [best, most] = [{ x: m.x, y: m.y }, worth];
    }
    return best;
  }
  thick(): Spot | null {
    const [p] = this.places;
    return p ? this.thickest(p, []) : null;
  }
  /** Nobody points: each takes the thick of the crowd, no two the same place. */
  fire(only: readonly number[] = this.places.map((_, i) => i)): void {
    const taken: Spot[] = [];
    this.places.forEach((p, i) => {
      const best = this.thickest(p, taken);
      if (!best) return;
      taken.push(best);
      if (!only.includes(i)) return;
      this.struck = best;
      this.pulse.fire(best, this.size, i);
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
  halts(g: Dying): number {
    return this.pulse.halts(g);
  }
  over(): boolean {
    return this.pulse.over();
  }
  get sag(): number {
    return this.pulse.sag;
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
/** Sound and air drop towards the middle until it is slammed down. */
const draw: Voice = (audio, out, at, power, noise) => {
  const back = audio.createBufferSource(), low = audio.createBiquadFilter(), swell = audio.createGain();
  back.buffer = noise;
  low.type = 'lowpass';
  low.frequency.setValueAtTime(2400, at);
  low.frequency.exponentialRampToValueAtTime(240, at + 0.15);
  swell.gain.setValueAtTime(0.0001, at);
  swell.gain.exponentialRampToValueAtTime(0.4 * power, at + 0.14);
  swell.gain.linearRampToValueAtTime(0.0001, at + 0.15);
  back.connect(low).connect(swell).connect(out);
  back.start(at, 0.4);
  back.stop(at + 0.17);
};
/** One swell of heavy air; the field plays one after the other, and they run into each other as a slow deep hum. */
const swell: Voice = (audio, out, at, power, noise) => {
  for (const [type, pitch, loud] of [['sine', 46, 0.5], ['triangle', 92.5, 0.1], ['sine', 139, 0.035]] as const) tone(audio, out, at, type, pitch, pitch * 0.94, 0.85, loud * power, 0.28);
  rush(audio, out, at + 0.1, noise, 'lowpass', 260, 90, 0.6, 0.12 * power);
};
/** It is slammed down: a blow one feels more than hears, a dry crack of the ground on top. */
const slam: Voice = (audio, out, at, power, noise) => {
  tone(audio, out, at, 'sine', 74, 24, 0.8, 1.1 * power, 0.004);
  tone(audio, out, at, 'triangle', 170, 38, 0.24, 0.45 * power, 0.003);
  rush(audio, out, at, noise, 'bandpass', 1900, 320, 0.09, 0.5 * power, 1.1);
  rush(audio, out, at + 0.02, noise, 'lowpass', 700, 70, 0.6, 0.55 * power);
};
/** Something large tears itself out: a short rip that rises. */
const rip: Voice = (audio, out, at, power, noise) => {
  rush(audio, out, at, noise, 'bandpass', 500, 2600, 0.15, 0.4 * power, 1.6);
  tone(audio, out, at + 0.12, 'sine', 82, 38, 0.3, 0.45 * power);
};
/** The hum breaks off with one crack, and all of it comes down at once: a heavy thud, gravel after it. */
const fall: Voice = (audio, out, at, power, noise) => {
  rush(audio, out, at, noise, 'bandpass', 2400, 900, 0.05, 0.6 * power, 1.8);
  tone(audio, out, at + 0.12, 'sine', 66, 25, 0.5, 0.9 * power);
  rush(audio, out, at + 0.12, noise, 'lowpass', 600, 80, 0.35, 0.5 * power);
  rush(audio, out, at + 0.15, noise, 'highpass', 2600, 1400, 0.24, 0.2 * power);
  rush(audio, out, at + 0.17, noise, 'bandpass', 900, 480, 0.16, 0.18 * power, 1.4);
};
const click: Voice = (audio, out, at, power, noise) => {
  rush(audio, out, at, noise, 'bandpass', 1500, 700, 0.05, 0.22 * power, 3);
  tone(audio, out, at + 0.03, 'triangle', 260, 170, 0.07, 0.12 * power);
};

export const pack: Pack = {
  weapons: [{
    id: 'pulse', name: '펄스 발사기',
    forms: [
      { id: 'three', name: '3초 · 3칸', idea: '땅을 누르면 그 자리에 펄스가 쏟아지고, 안에 있는 괴물이 모두 멈춘다. 큰 괴물은 먼저 깨어난다.', tiles: [1, 1], numbers: SMALL },
      { id: 'five', name: '5초 · 4.5칸', idea: '강화한 뒤: 더 넓고 더 오래 멈춘다.', tiles: [1, 1], numbers: LARGE },
    ],
  }],
  sounds: { charge, thump, draw, swell, slam, rip, fall, click },
  make: (stage, field) => new PulseTrial(stage, field),
};
