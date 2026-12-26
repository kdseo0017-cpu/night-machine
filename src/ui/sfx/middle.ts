/**
 * What a small loudspeaker cannot play: the deep. The ear hears a deep tone all the same when its overtones are there
 * [director's computer, 2026-12-26: the game was silent on it]. So the low band goes through a soft bend that makes
 * overtones, and only what comes out of it in the middle is used, under the sound as it is.
 */
/** From where to where the middle reaches, in hertz: a small loudspeaker plays it, and it is not yet sharp. */
export const MIDDLE = { from: 240, to: 1700 };
/** What is taken as deep. */
const DEEP = 260;

/** A way from `input` to `out` that carries only the overtones of the deep in it. `drive` = how hard it is bent: about one over its usual height. */
export function overtones(audio: BaseAudioContext, input: AudioNode, out: AudioNode, drive: number): void {
  const filter = (type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode => {
    const n = audio.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q;
    return n;
  };
  const hard = audio.createGain();
  hard.gain.value = drive;
  const bend = audio.createWaveShaper();
  // Not the same up and down, so that even and odd overtones come out of it.
  bend.curve = Float32Array.from({ length: 4097 }, (_, i) => Math.tanh(1.6 * ((i / 1024) - 2) + 0.5) - Math.tanh(0.5));
  // The curve reaches from -2 to 2.
  const fit = audio.createGain();
  fit.gain.value = 0.5;
  input.connect(filter('lowpass', DEEP)).connect(hard).connect(fit).connect(bend);
  bend.connect(filter('highpass', MIDDLE.from, 0.6)).connect(filter('highpass', MIDDLE.from, 0.9)).connect(filter('lowpass', MIDDLE.to, 0.6)).connect(out);
}
