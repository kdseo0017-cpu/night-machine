/** Which signs lie on the map right now: the preview of what is carried, a field of fire, the tile under the mouse. */
import type { Board } from '../sim/battle/battle';
import { footprint, objectDef } from '../sim/battle/derive';
import { deviceStatus, type DeviceStatus } from '../sim/battle/devices';
import type { Job } from '../sim/battle/types';
import type { Controls, Preview } from './controls';

/** Reasons to stand still that something can be done about. */
const NEEDS: ReadonlySet<DeviceStatus> = new Set(['noInput', 'noRoom', 'noPower', 'noOtter']);

export interface Signs {
  preview: Preview | null;
  /** The field of fire of this weapon or step, as if it stood on `tile`. */
  fire: { def: string; tile: number } | null;
  hover: { tile: number; refused: boolean } | null;
  /** The tiles of the thing whose panel is open. */
  frame: readonly number[];
  plans: readonly Job[];
}

export const NO_SIGNS: Signs = { preview: null, fire: null, hover: null, frame: [], plans: [] };

export function signsOf(board: Board, controls: Controls): Signs {
  const { b, d, cfg, map } = board;
  const preview = controls.preview(board);
  const stepOn = (tile: number): { def: string; tile: number } | null => {
    const o = b.objects.find((x) => x.id === d.objectOn[tile]);
    return o && objectDef(cfg, o).firingStep ? { def: o.def, tile: o.tile } : null;
  };
  let fire: Signs['fire'] = null;
  if (preview) {
    if (cfg.weapons[preview.def] || cfg.objects[preview.def]?.firingStep) fire = { def: preview.def, tile: preview.tile };
  } else if (controls.inspected >= 0) {
    const mount = map.mount[String(controls.inspected)];
    fire = mount && !mount.wrecked ? { def: mount.def, tile: controls.inspected } : stepOn(controls.inspected);
  } else if (controls.selected >= 0 && controls.hover >= 0) fire = stepOn(controls.hover);

  const hovers = !preview && controls.hover >= 0 && d.deck[controls.hover] === 1 && (controls.tool.kind !== 'hand' || controls.selected >= 0);
  const hover = hovers ? { tile: controls.hover, refused: controls.tool.kind === 'demolish' || (controls.selected >= 0 && controls.sendProblem(board) !== null) } : null;

  let frame: readonly number[] = [];
  if (controls.inspected >= 0) {
    const o = b.objects.find((x) => x.id === d.objectOn[controls.inspected]);
    frame = o ? footprint(objectDef(cfg, o), o.tile, o.turned, d.width) : [controls.inspected];
  }
  return { preview, fire, hover, frame, plans: b.jobs };
}

/** The lamp on a device: green while it works, yellow while it waits for something the player could change. */
export function deviceLamp(board: Board, o: Board['b']['objects'][number]): 'works' | 'needs' | 'rests' {
  const status = deviceStatus(board, o);
  return status === 'working' ? 'works' : NEEDS.has(status) ? 'needs' : 'rests';
}

/** How far a plan has come, 0-1. */
export function planShare(board: Board, j: Job): number {
  if (j.needed > 0) return j.done / j.needed;
  const hp = board.cfg.structures[board.map.base[String(j.tile)]?.def ?? '']?.hp ?? 0;
  return hp > 0 ? 1 - (board.b.damage[String(j.tile)] ?? 0) / hp : 0;
}
