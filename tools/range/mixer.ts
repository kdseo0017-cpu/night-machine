/** The sounds of the weapons on trial: heard live, or written into a wave file beside a film. The game's own sound (src/ui/sound.ts) does not know them. */
import type { Voice } from './pack';

interface Heard {
  sound: string;
  at: number;
  power: number;
  pan: number;
}
const RATE = 44100;

export class Mixer {
  ear = { x: 0, half: 12 };
  private live: { audio: AudioContext; out: AudioNode; gate: GainNode; noise: AudioBuffer } | null = null;
  private heard: Heard[] = [];
  private now = 0;
  private slow = 1;

  constructor(private readonly voices: Readonly<Record<string, Voice>>) {}

  /** Browsers allow sound only after a click. */
  on(on: boolean): void {
    if (on && !this.live && typeof AudioContext !== 'undefined') {
      const audio = new AudioContext();
      const gate = audio.createGain();
      gate.connect(audio.destination);
      this.live = { audio, gate, out: desk(audio, gate), noise: hiss(audio) };
    }
    if (!this.live) return;
    void this.live.audio.resume();
    this.live.gate.gain.setTargetAtTime(on ? 0.8 : 0, this.live.audio.currentTime, 0.03);
  }
  sleep(hidden: boolean): void {
    if (this.live) void (hidden ? this.live.audio.suspend() : this.live.audio.resume());
  }

  pass(seconds: number, slow: number): void {
    this.now += seconds;
    this.slow = slow;
  }

  play(sound: string, at: { x: number; y: number }, power: number): void {
    const pan = Math.max(-0.8, Math.min(0.8, ((at.x - this.ear.x) / this.ear.half) * 0.8));
    this.heard.push({ sound, at: this.now, power, pan });
    if (this.heard.length > 400) this.heard.shift();
    if (this.live && this.slow > 0) this.sing(this.live.audio, this.live.out, this.live.noise, { sound, at: this.live.audio.currentTime + 0.01, power, pan });
  }

  private sing(audio: BaseAudioContext, out: AudioNode, noise: AudioBuffer, h: Heard): void {
    const voice = this.voices[h.sound];
    if (!voice) throw new Error(`no sound "${h.sound}"`);
    const pan = audio.createStereoPanner();
    pan.pan.value = h.pan;
    pan.connect(out);
    voice(audio, pan, h.at, h.power, noise);
  }

  forget(): void {
    this.heard = [];
    this.now = 0;
  }

  async record(seconds: number): Promise<string> {
    const audio = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
    const out = desk(audio, audio.destination);
    const noise = hiss(audio);
    for (const h of this.heard) if (h.at < seconds) this.sing(audio, out, noise, h);
    const made = await audio.startRendering();
    const [l, r] = [made.getChannelData(0), made.getChannelData(1)];
    const bytes = new DataView(new ArrayBuffer(44 + l.length * 4));
    const word = (at: number, s: string): void => [...s].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
    word(0, 'RIFF');
    bytes.setUint32(4, 36 + l.length * 4, true);
    word(8, 'WAVEfmt ');
    bytes.setUint32(16, 16, true);
    bytes.setUint16(20, 1, true);
    bytes.setUint16(22, 2, true);
    bytes.setUint32(24, RATE, true);
    bytes.setUint32(28, RATE * 4, true);
    bytes.setUint16(32, 4, true);
    bytes.setUint16(34, 16, true);
    word(36, 'data');
    bytes.setUint32(40, l.length * 4, true);
    for (let i = 0; i < l.length; i++) {
      bytes.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i] as number)) * 32767, true);
      bytes.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i] as number)) * 32767, true);
    }
    const raw = new Uint8Array(bytes.buffer);
    let text = '';
    for (let i = 0; i < raw.length; i += 32768) text += String.fromCharCode(...raw.subarray(i, i + 32768));
    return btoa(text);
  }
}

/** Many loud things at once must not crackle. */
function desk(audio: BaseAudioContext, to: AudioNode): AudioNode {
  const squeeze = audio.createDynamicsCompressor();
  squeeze.threshold.value = -14;
  squeeze.ratio.value = 6;
  squeeze.attack.value = 0.004;
  squeeze.release.value = 0.22;
  squeeze.connect(to);
  return squeeze;
}
function hiss(audio: BaseAudioContext): AudioBuffer {
  const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = noise.getChannelData(0);
  let s = 1;
  for (let i = 0; i < data.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    data[i] = s / 2 ** 31 - 1;
  }
  return noise;
}
