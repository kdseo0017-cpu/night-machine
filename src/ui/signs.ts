/** Which signs lie on the map right now: the preview of what is carried, a field of fire, the tile under the mouse, marks to dig. */
import type { Board } from '../sim/battle/battle';
import { footprint, objectDef, roomAt } from '../sim/battle/derive';
import { deviceStatus, type DeviceStatus } from '../sim/battle/devices';
import { rackAt, rackGroup } from '../sim/battle/goods';
import { patchOf } from '../sim/battle/outside';
import { buildProblem, jobTiles } from '../sim/battle/placement';
import { hungBefore, outward } from '../sim/battle/rig';
import type { Job } from '../sim/battle/types';
import type { Aim } from './aim';
import type { Controls, Preview } from './controls';

/** Reasons to stand still that something can be done about. */
const NEEDS: ReadonlySet<DeviceStatus> = new Set(['noInput', 'noRoom', 'noPower', 'noOtter', 'busy']);

/** What a press with the tool for digging would mark, or the area that is being drawn. */
export interface Marking {
  /** The rocks and veins it takes in. */
  tiles: readonly number[];
  /** False = their marks come off. */
  on: boolean;
  /** The area under way, in tiles: its first column and row, how wide and how high; null = none is drawn. */
  box: { x: number; y: number; w: number; h: number } | null;
}

export interface Signs {
  preview: Preview | null;
  /** The field of fire of this weapon or step, as if it stood on `tile`. */
  fire: { def: string; tile: number } | null;
  hover: { tile: number; refused: boolean } | null;
  /** The tiles of the thing or of the plan whose panel is open; racks that touch are open as one. */
  frame: readonly number[];
  /** The tiles of the room whose panel is open, or of the rocks or the vein. */
  room: readonly number[];
  /** What a row of the generator's card speaks of: the things with power and those without. */
  lit?: { fed: readonly number[]; without: readonly number[] } | null;
  patch: readonly number[];
  marking: Marking | null;
  /** The launcher that is being aimed. */
  aim: Aim | null;
  /** With something in hand that hangs on the hull: the tiles of the ground before which it can. */
  spots: readonly number[];
  plans: readonly Job[];
  /** Ids of the plans that go when the wiping under way gets to them. */
  going: readonly number[];
}

/** A plan on a wall whose finished gun is there already: the gun itself is shown, not its likeness. */
export const isFitted = (j: Job): boolean => j.kind === 'build' && j.layer === 'mount' && (j.got[j.def] ?? 0) > 0;

export const NO_SIGNS: Signs = { preview: null, fire: null, hover: null, frame: [], room: [], patch: [], marking: null, aim: null, spots: [], plans: [], going: [] };

/** `watching` = a record is played: nothing can be ordered. */
export function signsOf(board: Board, controls: Controls, watching = false): Signs {
  const { b, d, cfg, map } = board;
  const { inspected, hover: at } = controls;
  const preview = controls.preview(board);
  const objectOn = (tile: number): Board['b']['objects'][number] | undefined => b.objects.find((x) => x.id === d.objectOn[tile]);
  const stepOn = (tile: number): { def: string; tile: number } | null => {
    const o = objectOn(tile);
    return o && objectDef(cfg, o).firingStep ? { def: o.def, tile: o.tile } : null;
  };
  let fire: Signs['fire'] = null;
  if (preview) {
    if (cfg.weapons[preview.def] || cfg.objects[preview.def]?.firingStep) fire = { def: preview.def, tile: preview.tile };
  } else if (inspected >= 0 && !controls.floor) {
    const mount = map.mount[String(inspected)];
    fire = mount && !mount.wrecked ? { def: mount.def, tile: inspected } : stepOn(inspected);
  } else if (controls.selected >= 0 && at >= 0) fire = stepOn(at);

  const aim = watching ? null : controls.aimed(board);
  const hovers = !preview && !aim && at >= 0 && (d.deck[at] === 1 || (controls.tool.kind === 'demolish' && hungBefore(board, at) !== undefined)) && (controls.tool.kind !== 'hand' || controls.sends(board));
  const hover = hovers ? { tile: at, refused: controls.tool.kind === 'demolish' || (controls.sends(board) && controls.sendProblem(board) !== null) } : null;

  let frame: readonly number[] = [];
  let room: readonly number[] = [];
  // A plan comes before what stands or lies there now, as in its panel.
  const plan = controls.floor ? undefined : controls.planAt(board, inspected);
  const patch = !plan && inspected >= 0 && d.land[inspected] ? patchOf(board, inspected) : [];
  if (plan) frame = jobTiles(board, plan);
  else if (inspected >= 0 && patch.length === 0) {
    const o = objectOn(inspected);
    const key = String(inspected);
    const around = !controls.floor && (o || map.base[key] || b.crops[key]) ? undefined : roomAt(d, inspected);
    if (around) room = around.tiles;
    else if (rackAt(board, inspected)) frame = rackGroup(board, inspected).map((r) => r.tile);
    else frame = o ? footprint(objectDef(cfg, o), o.tile, o.turned, d.width) : [inspected];
  }
  return { preview, fire, hover, frame, room, patch, marking: watching ? null : markingOf(board, controls), aim, spots: spotsOf(board, controls), plans: b.jobs, going: controls.going(board) };
}

function spotsOf(board: Board, { tool }: Controls): number[] {
  if (tool.kind !== 'build' || !board.cfg.objects[tool.def]?.onHull) return [];
  const { def } = tool;
  const { deck, width } = board.d;
  const out: number[] = [];
  for (let t = 0; t < deck.length; t++) {
    const side = deck[t] === 1 ? outward(board, t) : null;
    if (side && buildProblem(board, def, t, false) === null) out.push(t + side[1] * width + side[0]);
  }
  return out;
}

function markingOf(board: Board, controls: Controls): Marking | null {
  const { marking, hover } = controls;
  if (controls.tool.kind !== 'dig') return null;
  const { width } = board.d;
  let box: Marking['box'] = null;
  if (marking?.box && hover >= 0) {
    const [ax, ay, bx, by] = [marking.from % width, Math.floor(marking.from / width), hover % width, Math.floor(hover / width)];
    box = { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(ax - bx) + 1, h: Math.abs(ay - by) + 1 };
  }
  const { tiles, on } = controls.toMark(board);
  return tiles.length > 0 || box ? { tiles, on, box } : null;
}

/** The sides of some tiles where none of the others lies: for each, the tile and which side (0 north, 1 east, 2 south, 3 west). */
export function borderOf(tiles: readonly number[], width: number): [tile: number, side: 0 | 1 | 2 | 3][] {
  const all = new Set(tiles);
  const out: [number, 0 | 1 | 2 | 3][] = [];
  for (const t of tiles) [-width, 1, width, -1].forEach((by, side) => !all.has(t + by) && out.push([t, side as 0 | 1 | 2 | 3]));
  return out;
}

/** The lamp on a device: green while it works, yellow while it waits for something the player could change. */
export function deviceLamp(board: Board, o: Board['b']['objects'][number]): 'works' | 'needs' | 'rests' {
  const status = deviceStatus(board, o);
  return status === 'working' ? 'works' : NEEDS.has(status) ? 'needs' : 'rests';
}

/** Why a device stands still, as a sign over it: only what does not pass by itself (nobody at it just now is for the lamp alone). */
export type StandSign = 'input' | 'room' | 'power' | 'nobody' | 'off';
const STANDS: Partial<Record<DeviceStatus, StandSign>> = { noInput: 'input', noRoom: 'room', noPower: 'power', nobody: 'nobody', off: 'off' };

export function standSign(board: Board, o: Board['b']['objects'][number]): StandSign | null {
  return STANDS[deviceStatus(board, o)] ?? null;
}

/** How far a plan has come, 0-1. */
export function planShare(board: Board, j: Job): number {
  if (j.needed > 0) return j.done / j.needed;
  const hp = board.cfg.structures[board.map.base[String(j.tile)]?.def ?? '']?.hp ?? 0;
  return hp > 0 ? 1 - (board.b.damage[String(j.tile)] ?? 0) / hp : 0;
}
