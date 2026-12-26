/** Which signs lie on the map right now: the preview of what is carried, a field of fire, the tile under the mouse, marks to dig. */
import type { Outlook } from '../sim/battle/outlook';
import type { Board } from '../sim/battle/battle';
import { bunkerBox, grown } from '../sim/battle/bunker';
import { footprint, objectDef, roomAt, type Box } from '../sim/battle/derive';
import { deviceStatus, type DeviceStatus } from '../sim/battle/devices';
import { rackAt, rackGroup } from '../sim/battle/goods';
import { hasSpot, patchOf } from '../sim/battle/outside';
import { reachOf } from '../sim/battle/byHand';
import { buildProblem, coverage, fronts, jobTiles, otterFloor, servedFrom } from '../sim/battle/placement';
import { hangsAt, hungBefore, outward, overField } from '../sim/battle/rig';
import type { Job } from '../sim/battle/types';
import type { Aim } from './aim';
import type { Controls, Preview } from './controls';
import { hasTurret, planOfPart, turretTiles } from './parts';
import { callOf } from './rescueCall';

/** Reasons to stand still that something can be done about. */
const NEEDS: ReadonlySet<DeviceStatus> = new Set(['noInput', 'noRoom', 'noPower', 'noOtter', 'noWay', 'busy']);

/** What a press with the tool for digging would mark, or the area that is being drawn. */
export interface Marking {
  /** The rocks and veins it takes in. */
  tiles: readonly number[];
  /** False = their marks come off. */
  on: boolean;
  /** The area under way, in tiles: its first column and row, how wide and how high; null = none is drawn. */
  box: { x: number; y: number; w: number; h: number } | null;
}

/** A place on the floor where an otter stands to use a thing. */
export interface Stand {
  tile: number;
  /** Whose it is: of a thing that stands there already or is planned, of the one in hand, or of the one whose panel is open. */
  kind: 'plan' | 'ok' | 'blocked' | 'open';
  /** Something is in the way. */
  faint: boolean;
  /** Somebody stands on it. */
  stood: boolean;
}

export interface Signs {
  preview: Preview | null;
  /** The field of fire of this weapon, or of an otter on this step, as if it stood on `tile`. */
  fire: { def: string; tile: number; /** Others of its kind that are picked with it: their fields are one. */ more?: readonly number[] } | null;
  /** Who would fire, and who would lack the power, with the turret in hand where it is held (`Controls.gauge`). */
  power?: Outlook | null;
  /** The same before the outer wall under the mouse, with the generator's card open (`Controls.facing`). */
  facing?: Outlook | null;
  hover: { tile: number; refused: boolean } | null;
  /** The tiles of the thing or of the plan whose panel is open; racks that touch are open as one. */
  frame: readonly number[];
  /** The tiles of the room whose panel is open, or of the rocks or the vein. */
  room: readonly number[];
  /** What a row of the generator's card speaks of: the things with power and those without. */
  lit?: { fed: readonly number[]; without: readonly number[] } | null;
  patch: readonly number[];
  marking: Marking | null;
  /** What is being aimed by hand: the picked turrets, or the gun of the chosen otter. */
  aim: Aim | null;
  /** With something in hand that hangs on the hull: the tiles of the ground before which it can. */
  spots: readonly number[];
  /** With the panel of a turret open that lacks the power to fire: the turrets that have it. */
  uses: readonly number[];
  /** The rig whose panel is open: the one tile of the ground it pumps from, and whether shale lies there. */
  well: { tile: number; rich: boolean } | null;
  /** Are the borders of the fields of shale drawn? With a rig open, and while a place to drive to is chosen. */
  fields: boolean;
  /** The place from which somebody calls for help: its rectangle of ground. */
  call: Box | null;
  plans: readonly Job[];
  /** Is the frame about the wall under a turret, not about the turret? */
  wall: boolean;
  /** Ids of the plans that go when the wiping under way gets to them. */
  going: readonly number[];
  stands: readonly Stand[];
}

/** A plan on a wall whose finished gun is there already: the gun itself is shown, not its likeness. */
export const isFitted = (j: Job): boolean => j.kind === 'build' && j.layer === 'mount' && (j.got[j.def] ?? 0) > 0;

export const NO_SIGNS: Signs = { preview: null, fire: null, hover: null, frame: [], wall: false, room: [], patch: [], marking: null, aim: null, spots: [], uses: [], well: null, fields: false, call: null, plans: [], going: [], stands: [] };

/**
 * The ground that these guns can fire at from where they stand: all that is really in reach and in sight, and nothing else,
 * also a lone tile that is seen through some gap.
 */
export function fieldTiles(board: Board, def: string, guns: readonly number[]): ReadonlySet<number> {
  return new Set(guns.flatMap((tile) => coverage(board, def, tile)));
}

/** The part of it in which they look for targets by themselves, for guns that reach further than that; else null. */
export function lookTiles(board: Board, def: string, guns: readonly number[]): ReadonlySet<number> | null {
  const weapon = board.cfg.weapons[def];
  if (!weapon || reachOf(weapon) <= weapon.range) return null;
  return new Set(guns.flatMap((tile) => coverage(board, def, tile, weapon.range)));
}

/** `watching` = a record is played: nothing can be ordered. */
export function signsOf(board: Board, controls: Controls, watching = false): Signs {
  const { b, d, cfg, map } = board;
  const { inspected, hover: at } = controls;
  const preview = controls.preview(board);
  const under = controls.under(board);
  const objectOn = (tile: number): Board['b']['objects'][number] | undefined => b.objects.find((x) => x.id === d.objectOn[tile]);
  const stepOn = (tile: number): { def: string; tile: number } | null => {
    const o = objectOn(tile);
    return o && objectDef(cfg, o).firingStep ? { def: o.def, tile: o.tile } : null;
  };
  let fire: Signs['fire'] = null;
  if (preview) {
    if (cfg.weapons[preview.def] || cfg.objects[preview.def]?.firingStep) fire = { def: preview.def, tile: preview.tile };
  } else if (inspected >= 0 && !controls.floor && !under) {
    const mount = map.mount[String(inspected)];
    fire = mount && !mount.wrecked ? { def: mount.def, tile: inspected, ...(controls.every ? { more: controls.guns(board).filter((t) => t !== inspected) } : {}) } : null;
  } else if (at >= 0 && controls.sends(board)) fire = stepOn(at); // a help for the order that sends an otter there

  const aim = watching ? null : controls.aimed(board);
  // A click that is a shot sends nobody to the tile.
  const shoots = aim !== null && 'guns' in aim.by && (aim.order !== null || aim.why !== null);
  const hovers = !preview && !shoots && at >= 0 && (d.deck[at] === 1 || (controls.tool.kind === 'demolish' && hungBefore(board, at) !== undefined)) && (controls.tool.kind !== 'hand' || controls.sends(board));
  const hover = hovers ? { tile: at, refused: controls.tool.kind === 'demolish' || (controls.sends(board) && controls.sendProblem(board) !== null) } : null;

  let frame: readonly number[] = [];
  let room: readonly number[] = [];
  // A plan comes before what stands or lies there now, as in its panel.
  const plan = controls.floor ? undefined : partPlan(board, inspected, under) ?? (hasTurret(board, inspected) ? undefined : controls.planAt(board, inspected));
  const patch = !plan && inspected >= 0 && d.deck[inspected] !== 1 && hasSpot(board, inspected) && !hungBefore(board, inspected) ? patchOf(board, inspected) : [];
  if (plan) frame = jobTiles(board, plan);
  else if (inspected >= 0 && patch.length === 0) {
    const o = objectOn(inspected);
    const key = String(inspected);
    const around = !controls.floor && (o || map.base[key] || b.crops[key]) ? undefined : roomAt(d, inspected);
    if (around) room = around.tiles;
    else if (rackAt(board, inspected)) frame = rackGroup(board, inspected).map((r) => r.tile);
    else frame = o ? footprint(objectDef(cfg, o), o.tile, o.turned, d.width) : under ? [inspected] : turretTiles(board, inspected);
  }
  const lacks = !plan && !controls.floor && !under && inspected >= 0 && (b.aiming[String(inspected)]?.onSince ?? 0) < 0;
  const uses = lacks ? Object.keys(b.aiming).filter((key) => (b.aiming[key]?.onSince ?? -1) >= 0).map(Number) : [];
  const rig = inspected >= 0 && !plan ? (objectOn(inspected) ?? hungBefore(board, inspected)) : undefined;
  const well = rig && objectDef(cfg, rig).onHull && b.travel.phase !== 'moving' ? { tile: hangsAt(board, rig), rich: overField(board, rig) } : null;
  const callAt = callOf(board);
  return { preview, fire, hover, frame, wall: under, room, patch, marking: watching ? null : markingOf(board, controls), aim, spots: spotsOf(board, controls), uses, well, fields: well !== null || (!watching && controls.tool.kind === 'drive'), call: callAt && grown(bunkerBox(cfg, callAt), cfg.rescue.bunker.margin), plans: b.jobs, going: controls.going(board), stands: standsOf(board, controls, preview) };
}

/** What is planned for just the turret, or just the wall under it, at the place itself. */
function partPlan(board: Board, tile: number, under: boolean): Job | undefined {
  const plan = hasTurret(board, tile) ? planOfPart(board, tile, under) : undefined;
  return plan && jobTiles(board, plan).includes(tile) ? plan : undefined;
}

function standsOf(board: Board, controls: Controls, preview: Preview | null): Stand[] {
  const { b, d, cfg, map } = board;
  const { inspected } = controls;
  const out: Stand[] = [];
  const add = (tiles: Iterable<number>, kind: Stand['kind']): void => {
    for (const tile of tiles) {
      if (d.deck[tile] !== 1 || map.base[String(tile)]) continue;
      out.push({ tile, kind, faint: !otterFloor(board, tile, 'ordered'), stood: b.otters.some((o) => o.y * d.width + o.x === tile) });
    }
  };
  if (preview && controls.tool.kind !== 'module') {
    // Where nothing can be built is shown while something is in hand that takes a floor tile.
    if (cfg.weapons[preview.def] === undefined) add(fronts(board), 'plan');
    add(servedFrom(board, preview), preview.problem ? 'blocked' : 'ok');
  } else if (inspected >= 0 && !controls.floor) {
    const thing = b.objects.find((o) => o.id === d.objectOn[inspected]) ?? controls.planAt(board, inspected);
    if (thing) add(servedFrom(board, thing), 'open');
  }
  return out;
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
