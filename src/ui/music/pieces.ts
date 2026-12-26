/**
 * The music as data: which layers sound in which situation, how loud, and how fast they come and go. All layers stand on
 * one root and one beat, so that a raid adds layers to what sounds and does not cut to another song.
 *
 * A layer names a source by id, and `SOURCES` says what that is: a voice made in code (./voices.ts), or a file. A file
 * takes the place of a voice by changing one line there, without a change of code. All levels, times and voices
 * [Claude, for testing: stand-ins].
 */
import type { Situation } from './situation';

/** The root, in hertz: the hum of the generator (src/ui/sound.ts), so that the machine itself gives the key. */
export const ROOT = 47;
/** Seconds of a beat, and beats of a bar. Loops with a beat last whole bars. */
export const BEAT = 0.6;
export const BAR = 4 * BEAT;

export type VoiceId = 'floor' | 'wind' | 'metal' | 'breath' | 'warm' | 'glass' | 'strain' | 'heart' | 'drive' | 'anvil' | 'engine' | 'tracks' | 'rumble';

/**
 * Files that belong together, such as a calm and a wild version of one piece, run in step when they are equally long: all loops go by one clock.
 * A voice made in code: seconds of its loop and the samples in each of them (deep ones need few). A file: its address, or a `data:` address in the single page. */
export type Source = { voice: VoiceId; seconds: number; rate: number } | { file: string };

export const SOURCES = {
  floor: { voice: 'floor', seconds: 41, rate: 8000 },
  wind: { voice: 'wind', seconds: 37, rate: 12000 },
  metal: { voice: 'metal', seconds: 53, rate: 12000 },
  breath: { voice: 'breath', seconds: 47, rate: 12000 },
  warm: { voice: 'warm', seconds: 43, rate: 12000 },
  glass: { voice: 'glass', seconds: 39, rate: 16000 },
  strain: { voice: 'strain', seconds: 12 * BAR, rate: 12000 },
  heart: { voice: 'heart', seconds: 8 * BAR, rate: 8000 },
  drive: { voice: 'drive', seconds: 8 * BAR, rate: 12000 },
  anvil: { voice: 'anvil', seconds: 16 * BAR, rate: 16000 },
  engine: { voice: 'engine', seconds: 24, rate: 8000 },
  tracks: { voice: 'tracks', seconds: 24, rate: 12000 },
  rumble: { voice: 'rumble', seconds: 45, rate: 8000 },
} as const satisfies Record<string, Source>;
export type SourceId = keyof typeof SOURCES;

/** Seconds between the two of a wide layer. */
export function apart(seconds: number, id: SourceId): number {
  return id === 'strain' || id === 'anvil' ? Math.round((0.37 * seconds) / BAR) * BAR : 0.37 * seconds;
}

export interface Layer {
  source: SourceId;
  /** Loudness: 1 = as loud as a source is made. */
  level: number;
  /** It is heard only while the machine drives. */
  drives?: true;
}

export interface Piece {
  /** All its layers together: on a small loudspeaker each piece is to be heard, and a battle over a quiet day. */
  all: number;
  layers: Layer[];
  /** Real seconds in which its layers come, and those of the piece before go. */
  in: number;
  out: number;
}

/** Sounds twice, apart in time (by whole bars where there is a beat) and left and right: width without more memory. The deep blows stay in the middle. */
export const WIDE: ReadonlySet<SourceId> = new Set<SourceId>(['wind', 'metal', 'breath', 'warm', 'glass', 'rumble', 'tracks', 'strain', 'anvil']);

export const PIECES: Record<Situation, Piece> = {
  title: { all: 0.7, in: 5, out: 4, layers: [{ source: 'floor', level: 0.7 }, { source: 'wind', level: 0.5 }, { source: 'breath', level: 0.55 }, { source: 'metal', level: 0.5 }, { source: 'glass', level: 0.2 }] },
  quiet: { all: 0.72, in: 9, out: 7, layers: [{ source: 'floor', level: 0.5 }, { source: 'wind', level: 0.34 }, { source: 'breath', level: 0.4 }, { source: 'metal', level: 0.3 }] },
  before: { all: 1.1, in: 1.6, out: 4, layers: [{ source: 'floor', level: 0.75 }, { source: 'wind', level: 0.25 }, { source: 'heart', level: 0.6 }, { source: 'strain', level: 0.28 }] },
  raid: { all: 1.2, in: 1.2, out: 3, layers: [{ source: 'floor', level: 0.8 }, { source: 'heart', level: 0.8 }, { source: 'drive', level: 0.65 }, { source: 'anvil', level: 0.32 }, { source: 'strain', level: 0.32 }] },
  after: { all: 0.63, in: 6, out: 0.35, layers: [{ source: 'floor', level: 0.45 }, { source: 'wind', level: 0.4 }, { source: 'warm', level: 0.45 }] },
  // The sounds from outside stop with the dark: engine, tracks and a deep rumble remain [director 2026-12-20].
  dark: { all: 1.3, in: 2.5, out: 0.6, layers: [{ source: 'rumble', level: 0.5 }, { source: 'engine', level: 0.45 }, { source: 'tracks', level: 0.26, drives: true }] },
  chase: { all: 1.25, in: 1.2, out: 2, layers: [{ source: 'rumble', level: 0.5 }, { source: 'engine', level: 0.5 }, { source: 'tracks', level: 0.32, drives: true }, { source: 'heart', level: 0.8 }, { source: 'drive', level: 0.55 }, { source: 'strain', level: 0.28 }] },
  light: { all: 0.56, in: 5, out: 5, layers: [{ source: 'floor', level: 0.5 }, { source: 'wind', level: 0.5 }, { source: 'warm', level: 0.7 }, { source: 'glass', level: 0.35 }] },
};
