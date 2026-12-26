import { describe, expect, it } from 'vitest';
import { PIECES } from './pieces';
import { mix, Music, REST, YIELD } from './player';
import { SITUATIONS, TIMES, type Facts } from './situation';

/** As much of an audio context as the player needs, with the levels it is led to. */
function fake() {
  const audio = { currentTime: 0 };
  const node = () => {
    const gain = { value: 0, to: 0, cancelScheduledValues() {}, setTargetAtTime(v: number) { gain.to = v; } };
    return { gain, frequency: { value: 0 }, pan: { value: 0 }, type: '', buffer: null as unknown, loop: false, started: -1, stopped: false, connect: (x: unknown) => x, disconnect() {}, start(_: number, from: number) { this.started = from; }, stop() { this.stopped = true; } };
  };
  const buses: ReturnType<typeof node>[] = [];
  const sources: ReturnType<typeof node>[] = [];
  Object.assign(audio, { createGain: () => (buses.push(node()), buses.at(-1)), createBiquadFilter: node, createStereoPanner: node, createBufferSource: () => (sources.push(node()), sources.at(-1)) });
  return { audio, buses, sources };
}
const calm: Facts = { run: 1, started: true, ended: false, dark: false, warned: false, raid: false, fought: false };

/** A player whose layers are made already. */
function player(off = false) {
  const f = fake();
  const music = new Music();
  music.off = off;
  music.making = true;
  const { buffers } = music as unknown as { buffers: Map<string, unknown> };
  for (const id of Object.values(PIECES).flatMap((p) => p.layers.map((l) => l.source))) buffers.set(id, { duration: 10, length: 10, numberOfChannels: 1 });
  music.start(f.audio as unknown as BaseAudioContext, {} as AudioNode);
  const pass = (seconds: number, facts: Facts, paused = false): void => {
    for (let t = 0; t < seconds; t += 0.1, f.audio.currentTime += 0.1) music.follow(facts, true, paused, 0.1);
  };
  return { ...f, music, pass, heard: () => Object.keys(music.sounding()).sort() };
}
const layers = (s: keyof typeof PIECES): string[] => PIECES[s].layers.map((l) => l.source).sort();

describe('the player', () => {
  it('nothing sounds while the music holds back, and the tracks only while the machine drives', () => {
    for (const s of SITUATIONS) expect(mix(s, true, true)).toEqual({});
    expect(mix('dark', false, false)).not.toHaveProperty('tracks');
    expect(mix('dark', false, true)).toHaveProperty('tracks');
  });

  it('runs the layers of the piece and stops the others once they have died away', () => {
    const p = player();
    p.pass(1, calm);
    expect(p.heard()).toEqual(layers('quiet'));
    p.pass(40, { ...calm, raid: true, fought: true });
    expect(p.heard()).toEqual(layers('raid'));
    const before = p.sources.length;
    p.pass(TIMES.hold - 0.3, calm);
    // Held back; the layers that come later have not begun.
    expect(p.sources.length).toBe(before);
    p.pass(20, calm);
    expect(p.heard()).toEqual(layers('after'));
  });

  it('a layer that comes back is in time with those that went on', () => {
    const p = player();
    p.pass(3, calm);
    p.pass(1, { ...calm, raid: true });
    const [first] = p.sources.slice(-1);
    expect(first?.started).toBeCloseTo(3, 0);
  });

  it('the dark ends at once what was still dying away', () => {
    const p = player();
    p.pass(5, { ...calm, raid: true });
    p.pass(TIMES.hold + 1, calm);
    p.pass(0.3, { ...calm, run: 2 });
    p.pass(PIECES.dark.out * 3, { ...calm, run: 2, dark: true });
    expect(p.heard()).toEqual(layers('dark'));
  });

  it('steps back under the siren and for what the player needs to hear, and rises again', () => {
    const p = player();
    const [, front] = p.buses;
    p.pass(1, calm);
    p.music.siren = true;
    p.pass(1, { ...calm, raid: true });
    expect(front?.gain.to).toBe(YIELD.siren);
    p.music.siren = false;
    p.pass(0.1, { ...calm, raid: true });
    expect(front?.gain.to).toBe(1);
    p.music.makeWay();
    p.pass(0.2, { ...calm, raid: true });
    expect(front?.gain.to).toBe(YIELD.cue);
    p.pass(YIELD.seconds, { ...calm, raid: true });
    expect(front?.gain.to).toBe(1);
  });

  it('goes under the shots for as long as they are heard, and comes back', () => {
    const p = player();
    const [, front] = p.buses;
    const fight = { ...calm, raid: true, fought: true };
    p.pass(1, fight);
    p.music.underFire();
    p.pass(0.1, fight);
    expect(front?.gain.to).toBe(YIELD.fire.to);
    p.music.siren = true;
    p.music.underFire();
    p.pass(0.1, fight);
    expect(front?.gain.to).toBe(Math.min(YIELD.siren, YIELD.fire.to));
    p.music.siren = false;
    p.pass(YIELD.fire.seconds, fight);
    expect(front?.gain.to).toBe(1);
  });

  it('goes down in a long pause and comes back, and is not there for a player who has switched it off', () => {
    const p = player();
    const [bus] = p.buses;
    p.pass(REST.after - 1, calm, true);
    expect(bus?.gain.value).not.toBe(REST.to);
    p.pass(2, calm, true);
    expect(bus?.gain.to).toBe(REST.to);
    p.pass(0.1, calm);
    expect(bus?.gain.to).toBe(1);
    const silent = player(true);
    silent.pass(5, { ...calm, raid: true, fought: true });
    expect(silent.sources).toEqual([]);
  });
});
