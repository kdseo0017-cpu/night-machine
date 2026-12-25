/** Marks drawn over the lit picture: previews, plans, the field of fire, otter signs and the alarm's arrow. */
import type { Board } from '../sim/battle/battle';
import { footprint, modulesOf, objectDef, roomAt } from '../sim/battle/derive';
import { deviceStatus, type DeviceStatus } from '../sim/battle/devices';
import { coverage, fronts, jobTiles, otterFloor, servedFrom } from '../sim/battle/placement';
import { patchOf } from '../sim/battle/outside';
import { hangsAt, onField, outward } from '../sim/battle/rig';
import { goalOf } from '../sim/battle/travel';
import { rackAt, rackGroup } from '../sim/battle/goods';
import type { Job } from '../sim/battle/types';
import { disc, drawCrop, drawDerrick, drawDoor, drawMount, drawObject, drawWall, polygon, sidesIn, type Ctx } from './art';
import type { Controls } from './controls';
import { itemLook, lookOf, OTTER_SCARVES, healthColor } from './looks';
import { bedUnder, needMark, type NeedMark } from './panels';
import type { Session } from './session';
import type { Stage } from './stage';

const TAU = 2 * Math.PI;
const GOOD = '#5dff9a';
const BAD = '#ff5a4c';
const PLAN = '#7fd0ff';
/** Reasons to stand still that something can be done about. */
const NEEDS: ReadonlySet<DeviceStatus> = new Set(['noInput', 'noRoom', 'noPower', 'noOtter', 'noWay', 'busy']);

interface Field {
  key: string;
  seen: Path2D;
  hidden: Path2D;
  edge: Path2D;
}

export class Overlay {
  private field: Field | null = null;
  private fieldAge = 0;
  private hatch: CanvasPattern | null = null;
  private readonly start = performance.now();

  /** The arrow stands under the messages at the top of the screen. */
  arrowBelowText = false;

  /** `textBottom` = where the first line of the messages at the top ends, in pixels of the canvas. */
  draw(stage: Stage, session: Session, controls: Controls, textBottom: number): void {
    const board = session.board();
    const ctx = stage.canvas.getContext('2d');
    if (!ctx) return;
    stage.tiles(ctx);
    const { b, d, cfg } = board;
    const px = 1 / stage.camera.scale;
    const beat = 0.5 + 0.5 * Math.sin((performance.now() - this.start) / 160);

    for (const j of b.jobs) this.plan(ctx, board, j, px);

    const preview = controls.preview(board);
    let fireDef = '';
    let fireTile = -1;
    if (preview) {
      const isObject = cfg.objects[preview.def];
      if (cfg.weapons[preview.def] || isObject?.firingStep) [fireDef, fireTile] = [preview.def, preview.tile];
    } else if (controls.inspected >= 0 && !controls.floor) {
      const mount = board.map.mount[String(controls.inspected)];
      const step = b.objects.find((o) => o.id === d.objectOn[controls.inspected]);
      if (mount && !mount.wrecked) [fireDef, fireTile] = [mount.def, controls.inspected];
      else if (step && objectDef(cfg, step).firingStep) [fireDef, fireTile] = [step.def, step.tile];
    } else if (controls.selected >= 0 && controls.hover >= 0) {
      const step = b.objects.find((o) => o.id === d.objectOn[controls.hover]);
      if (step && objectDef(cfg, step).firingStep) [fireDef, fireTile] = [step.def, step.tile];
    }
    if (fireTile >= 0) this.fieldOfFire(ctx, board, fireDef, fireTile, px);
    if (preview && controls.tool.kind !== 'module') {
      // Where nothing can be built is shown while something is in hand that takes a floor tile.
      if (cfg.weapons[preview.def] === undefined) this.stands(ctx, board, [...fronts(board)], PLAN, px);
      this.stands(ctx, board, servedFrom(board, preview), preview.problem ? BAD : GOOD, px);
    } else if (controls.inspected >= 0 && !controls.floor) {
      const thing = b.objects.find((o) => o.id === d.objectOn[controls.inspected]) ?? controls.planAt(board, controls.inspected);
      if (thing) this.stands(ctx, board, servedFrom(board, thing), '#ffffff', px);
    }
    if (controls.inspected >= 0) this.frame(ctx, board, controls.inspected, controls.floor, px);
    this.deviceSigns(ctx, board, px);

    if (preview) {
      const color = preview.problem ? BAD : GOOD;
      const x = preview.tile % d.width;
      const y = Math.floor(preview.tile / d.width);
      for (const t of preview.tiles) {
        const tx = t % d.width;
        const ty = Math.floor(t / d.width);
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = color;
        ctx.fillRect(tx, ty, 1, 1);
        ctx.globalAlpha = preview.tiles.length > 9 ? 0.25 : 1;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 * px;
        ctx.strokeRect(tx + px, ty + px, 1 - 2 * px, 1 - 2 * px);
      }
      ctx.globalAlpha = 0.8;
      if (controls.tool.kind !== 'module') this.ghost(ctx, board, preview.def, x, y, preview.turned);
      ctx.globalAlpha = 1;
    } else if (controls.hover >= 0 && d.deck[controls.hover] === 1 && (controls.tool.kind !== 'hand' || controls.sends(board))) {
      const refused = controls.tool.kind === 'demolish' || (controls.sends(board) && controls.sendProblem(board) !== null);
      ctx.strokeStyle = refused ? BAD : '#ffffff';
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2 * px;
      ctx.strokeRect((controls.hover % d.width) + px, Math.floor(controls.hover / d.width) + px, 1 - 2 * px, 1 - 2 * px);
      ctx.globalAlpha = 1;
    }

    this.courseSigns(ctx, stage, session, board, controls, px);

    // What a press on a rock or a vein would mark, or the area that is being drawn over them.
    if (controls.tool.kind === 'dig' && !session.playback) {
      const { marking } = controls;
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2 * px;
      if (marking?.box && controls.hover >= 0) {
        const xs = [marking.from % d.width, controls.hover % d.width];
        const ys = [Math.floor(marking.from / d.width), Math.floor(controls.hover / d.width)];
        ctx.strokeRect(Math.min(...xs), Math.min(...ys), Math.abs((xs[0] ?? 0) - (xs[1] ?? 0)) + 1, Math.abs((ys[0] ?? 0) - (ys[1] ?? 0)) + 1);
      }
      const { tiles, on } = controls.toMark(board);
      ctx.fillStyle = on ? 'rgba(255,210,62,0.3)' : 'rgba(255,255,255,0.22)';
      for (const t of tiles) ctx.fillRect(t % d.width, Math.floor(t / d.width), 1, 1);
    }

    this.otterSigns(ctx, session, board, controls, px);
    this.arrowBelowText = false;
    if (b.raid) this.arrow(ctx, stage, session, board, beat, textBottom);
  }

  /** The outline of the machine where it is going, and where a click would send it. */
  private courseSigns(ctx: Ctx, stage: Stage, session: Session, board: Board, controls: Controls, px: number): void {
    const { travel } = board.b;
    // Both belong to the ground, which is under way between two tiles.
    const ahead = { x: travel.x - session.ground.x, y: travel.y - session.ground.y };
    const goal = goalOf(travel);
    if (goal) {
      const [dx, dy] = [goal.x - travel.x + ahead.x, goal.y - travel.y + ahead.y];
      const { x, y, w, h } = board.d.box;
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = PLAN;
      ctx.lineWidth = 2 * px;
      ctx.setLineDash([8 * px, 6 * px]);
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + h / 2);
      ctx.lineTo(x + w / 2 + dx, y + h / 2 + dy);
      ctx.stroke();
      this.outline(ctx, stage, board, dx, dy, PLAN, onField(board, goal.x - travel.x, goal.y - travel.y), px);
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    const to = session.playback ? null : controls.course(session);
    if (to && (to.dx !== 0 || to.dy !== 0)) this.outline(ctx, stage, board, to.dx + ahead.x, to.dy + ahead.y, to.problem ? BAD : GOOD, onField(board, to.dx, to.dy), px);
  }

  /** The whole machine with its rig as it would stand so many tiles away. Over a field of shale the rig lights up. */
  private outline(ctx: Ctx, stage: Stage, board: Board, dx: number, dy: number, color: string, field: boolean, px: number): void {
    const { b, d, cfg } = board;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 * px;
    for (const m of modulesOf(b)) {
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = color;
      ctx.fillRect(m.x + dx, m.y + dy, b.deck.size, b.deck.size);
      ctx.globalAlpha = 0.9;
      ctx.strokeRect(m.x + dx, m.y + dy, b.deck.size, b.deck.size);
    }
    for (const o of b.objects) {
      const side = objectDef(cfg, o).onHull && outward(board, o.tile);
      if (!side) continue;
      const at = hangsAt(board, o);
      const x = (at % d.width) + dx;
      const y = Math.floor(at / d.width) + dy;
      if (field) {
        const beat = 0.5 + 0.5 * Math.sin((performance.now() - this.start) / 160);
        ctx.globalAlpha = 0.45 + 0.3 * beat;
        ctx.fillStyle = '#ffb03a';
        disc(ctx, x + 0.5, y + 0.5, 1.5);
        ctx.fill();
      }
      ctx.globalAlpha = field ? 1 : 0.6;
      drawDerrick(ctx, x, y, side, 1, 0, lookOf(o.def));
      ctx.strokeStyle = field ? '#ffe08a' : color;
      ctx.lineWidth = 2.5 * px;
      ctx.strokeRect(x, y, 1, 1);
      ctx.strokeStyle = color;
    }
    ctx.globalAlpha = 1;
  }

  /** A frame around the thing whose panel is open. */
  private frame(ctx: Ctx, board: Board, tile: number, floor: boolean, px: number): void {
    const { width } = board.d;
    if (board.d.land[tile]) {
      ctx.fillStyle = 'rgba(200,225,255,0.3)';
      for (const t of patchOf(board, tile)) ctx.fillRect(t % width, Math.floor(t / width), 1, 1);
      return;
    }
    const o = board.b.objects.find((x) => x.id === board.d.objectOn[tile]);
    const key = String(tile);
    const room = !floor && (o || board.map.base[key] || board.b.crops[key]) ? undefined : roomAt(board.d, tile);
    if (room) {
      ctx.fillStyle = 'rgba(200,225,255,0.16)';
      for (const t of room.tiles) ctx.fillRect(t % width, Math.floor(t / width), 1, 1);
      return;
    }
    // Racks that touch are opened as one.
    if (o && rackAt(board, tile)) {
      const block = new Set(rackGroup(board, tile).map((x) => x.tile));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * px;
      ctx.beginPath();
      for (const t of block) {
        const x = t % width;
        const y = Math.floor(t / width);
        for (const [by, x0, y0, x1, y1] of [[-1, 0, 0, 0, 1], [1, 1, 0, 1, 1], [-width, 0, 0, 1, 0], [width, 0, 1, 1, 1]] as const) {
          if (block.has(t + by)) continue;
          ctx.moveTo(x + x0, y + y0);
          ctx.lineTo(x + x1, y + y1);
        }
      }
      ctx.stroke();
      return;
    }
    const tiles = o ? footprint(objectDef(board.cfg, o), o.tile, o.turned, width) : [tile];
    const xs = tiles.map((t) => t % width);
    const ys = tiles.map((t) => Math.floor(t / width));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 * px;
    ctx.strokeRect(Math.min(...xs) + px, Math.min(...ys) + px, Math.max(...xs) - Math.min(...xs) + 1 - 2 * px, Math.max(...ys) - Math.min(...ys) + 1 - 2 * px);
  }

  /** Places on the floor where an otter stands to use a thing: two feet in a dashed frame. Those that are taken are faint. */
  private stands(ctx: Ctx, board: Board, tiles: readonly number[], color: string, px: number): void {
    const { width, deck } = board.d;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2 * px;
    ctx.setLineDash([0.16, 0.1]);
    for (const t of tiles) {
      if (deck[t] !== 1 || board.map.base[String(t)]) continue;
      const x = t % width;
      const y = Math.floor(t / width);
      ctx.globalAlpha = otterFloor(board, t, 'ordered') ? 0.9 : 0.25;
      ctx.strokeRect(x + 0.1, y + 0.1, 0.8, 0.8);
      // Whoever stands there shows it well enough.
      if (board.b.otters.some((o) => o.x === x && o.y === y)) continue;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(x + 0.5 + side * 0.12, y + 0.5, 0.075, 0.13, 0, 0, TAU);
        ctx.fill();
      }
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  /** A lamp on every device: green while it works, yellow while it waits for something the player could change. */
  private deviceSigns(ctx: Ctx, board: Board, px: number): void {
    for (const o of board.b.objects) {
      if (!objectDef(board.cfg, o).device) continue;
      const status = deviceStatus(board, o);
      const color = status === 'working' ? GOOD : NEEDS.has(status) ? '#ffd23e' : '#77848e';
      const at = objectDef(board.cfg, o).onHull ? hangsAt(board, o) : o.tile;
      const x = (at % board.d.width) + 0.14;
      const y = Math.floor(at / board.d.width) + 0.14;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      disc(ctx, x, y, 0.11 + px);
      ctx.fill();
      ctx.fillStyle = color;
      disc(ctx, x, y, 0.085);
      ctx.fill();
    }
  }

  // ---- plans

  private ghost(ctx: Ctx, board: Board, def: string, x: number, y: number, turned: boolean): void {
    const look = lookOf(def);
    const object = board.cfg.objects[def];
    if (board.cfg.day.crops[def]) drawCrop(ctx, x, y, 1, -1, itemLook(def));
    else if (object) drawObject(ctx, x, y, turned ? object.h : object.w, turned ? object.w : object.h, look, object.firingStep ? { joined: sidesIn(stepsOf(board), y * board.d.width + x, board.d.width) } : {});
    else if (board.config.buildings[def]?.layer === 'mount') drawMount(ctx, x, y, look, -Math.PI / 2, 1, 0);
    else if (board.config.buildings[def]?.door) drawDoor(ctx, x, y, look, 1, 0, false, false, false);
    else drawWall(ctx, x, y, look, 1, 0);
  }

  private plan(ctx: Ctx, board: Board, j: Job, px: number): void {
    const { width } = board.d;
    const tiles = jobTiles(board, j);
    const x = j.tile % width;
    const y = Math.floor(j.tile / width);
    const xs = tiles.map((t) => t % width);
    const ys = tiles.map((t) => Math.floor(t / width));
    const w = Math.max(...xs) - x + 1;
    const h = Math.max(...ys) - y + 1;
    const color = j.kind === 'demolish' ? BAD : j.kind === 'repair' ? '#ffd23e' : PLAN;
    if (j.layer === 'deck') {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = PLAN;
      ctx.fillRect(x, y, w, h);
    } else if (j.kind === 'build' || j.kind === 'move') {
      ctx.globalAlpha = 0.45;
      this.ghost(ctx, board, j.def, x, y, j.turned);
    }
    if (j.kind === 'move') {
      const from = j.layer === 'mount' ? j.from : (board.b.objects.find((o) => o.id === j.from)?.tile ?? j.tile);
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 * px;
      ctx.setLineDash([5 * px, 5 * px]);
      ctx.beginPath();
      ctx.moveTo((from % width) + 0.5, Math.floor(from / width) + 0.5);
      ctx.lineTo(x + w / 2, y + h / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * px;
    ctx.setLineDash([6 * px, 4 * px]);
    ctx.strokeRect(x + 0.05, y + 0.05, w - 0.1, h - 0.1);
    ctx.setLineDash([]);
    if (j.kind === 'demolish') {
      ctx.beginPath();
      ctx.moveTo(x + 0.25, y + 0.25);
      ctx.lineTo(x + w - 0.25, y + h - 0.25);
      ctx.moveTo(x + w - 0.25, y + 0.25);
      ctx.lineTo(x + 0.25, y + h - 0.25);
      ctx.lineWidth = 3 * px;
      ctx.stroke();
    }
    const base = board.map.base[String(j.tile)];
    const hp = board.cfg.structures[base?.def ?? '']?.hp ?? 0;
    const done = j.needed > 0 ? j.done / j.needed : hp > 0 ? 1 - (board.b.damage[String(j.tile)] ?? 0) / hp : 0;
    if (j.otter >= 0 || done > 0) bar(ctx, x + 0.12, y + h - 0.2, w - 0.24, done, color, px);
    ctx.globalAlpha = 1;
  }

  // ---- field of fire

  private fieldOfFire(ctx: Ctx, board: Board, def: string, tile: number, px: number): void {
    const { d } = board;
    const key = `${def} ${tile} ${d.mapRev} ${d.objectsRev}`;
    // Shared sight follows the otters, so it is worked out again now and then.
    if (this.field?.key !== key || performance.now() - this.fieldAge > 700) {
      this.field = outline(board, def, tile, key);
      this.fieldAge = performance.now();
    }
    if (!this.hatch) this.hatch = hatching(ctx);
    const { seen, hidden, edge } = this.field;
    ctx.globalAlpha = 0.17;
    ctx.fillStyle = '#dff1ff';
    ctx.fill(seen);
    ctx.globalAlpha = 0.55;
    if (this.hatch) {
      this.hatch.setTransform(new DOMMatrix().scale(px * 1.2));
      ctx.fillStyle = this.hatch;
      ctx.fill(hidden);
    }
    // A white edge that fades toward the inside.
    ctx.save();
    ctx.clip(seen);
    ctx.strokeStyle = '#ffffff';
    for (const [wide, strength] of [[0.9, 0.1], [0.5, 0.14], [0.2, 0.3]] as const) {
      ctx.globalAlpha = strength;
      ctx.lineWidth = wide;
      ctx.stroke(edge);
    }
    ctx.restore();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5 * px;
    ctx.stroke(edge);
    ctx.globalAlpha = 1;
  }

  // ---- otters

  private otterSigns(ctx: Ctx, session: Session, board: Board, controls: Controls, px: number): void {
    const { b, d, cfg, config } = board;
    b.otters.forEach((o, i) => {
      const at = session.spot('otter', o.id);
      if (!at) return;
      const bed = bedUnder(board, o);
      const x = (bed ? bed.tile % d.width : at.x) + 0.5;
      const y = (bed ? Math.floor(bed.tile / d.width) : at.y) + 0.5;
      const color = OTTER_SCARVES[i % OTTER_SCARVES.length] as string;
      const selected = controls.selected === o.id || controls.asker === o.id;
      if (selected) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5 * px;
        disc(ctx, x, y, 0.5);
        ctx.stroke();
      }
      if (o.order >= 0 && !o.down) {
        const ox = (o.order % d.width) + 0.5;
        const oy = Math.floor(o.order / d.width) + 0.5;
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5 * px;
        ctx.setLineDash([4 * px, 4 * px]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(ox, oy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        polygon(ctx, [ox - 0.12, oy + 0.3, ox - 0.12, oy - 0.3, ox + 0.26, oy - 0.14, ox - 0.05, oy + 0.02, ox - 0.05, oy + 0.3]);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (o.swapping > 0) {
        const share = 1 - o.swapping / (cfg.otter.swapSeconds * config.tickRate);
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 5 * px;
        disc(ctx, x, y, 0.46);
        ctx.stroke();
        ctx.strokeStyle = '#ffb35c';
        ctx.lineWidth = 3 * px;
        ctx.beginPath();
        ctx.arc(x, y, 0.46, -Math.PI / 2, -Math.PI / 2 + TAU * share);
        ctx.stroke();
      }
      if (o.down) {
        ctx.strokeStyle = BAD;
        ctx.lineWidth = 2.5 * px;
        ctx.beginPath();
        ctx.moveTo(x - 0.13, y - 0.55);
        ctx.lineTo(x + 0.13, y - 0.35);
        ctx.moveTo(x + 0.13, y - 0.55);
        ctx.lineTo(x - 0.13, y - 0.35);
        ctx.stroke();
      } else if (o.hp < cfg.otter.hp || b.raid) {
        const share = o.hp / cfg.otter.hp;
        bar(ctx, x - 0.36, y - 0.56, 0.72, share, healthColor(share), px);
      }
      const need = needMark(o);
      if (need) needSign(ctx, x, y - 0.86, need);
      else if (o.asleep) snore(ctx, x + 0.3, y - 0.45, (performance.now() - this.start) / 1000);
    });
  }

  // ---- the alarm's arrow

  private arrow(ctx: Ctx, stage: Stage, session: Session, board: Board, beat: number, textBottom: number): void {
    const { b } = board;
    if (!b.raid) return;
    const { camera } = stage;
    // Its work is done once they are at the wall: it fades within a few seconds.
    const contact = b.records[b.raid.index]?.contactTick ?? -1;
    const strength = contact < 0 ? 1 : 1 - (session.world.clock.tick - contact) / (4 * board.config.tickRate);
    if (strength <= 0) return;
    const long = Math.hypot(b.raid.dirX, b.raid.dirY) || 1;
    const dx = b.raid.dirX / long;
    const dy = b.raid.dirY / long;
    const midX = camera.screenX(b.deck.x + b.deck.size / 2);
    const midY = camera.screenY(b.deck.y + b.deck.size / 2);
    const unit = camera.height / 720;
    // From the base toward the raid's side, but inside the part of the screen that no panel covers.
    const left = 205 * unit;
    const right = camera.width - 60 * unit;
    // Half an arrow below the messages.
    const top = textBottom + 32 * unit;
    const bottom = camera.height - 150 * unit;
    let far = camera.scale * 9.2;
    if (dx > 0) far = Math.min(far, (right - midX) / dx);
    if (dx < 0) far = Math.min(far, (left - midX) / dx);
    if (dy > 0) far = Math.min(far, (bottom - midY) / dy);
    if (dy < 0) far = Math.min(far, (top - midY) / dy);
    far = Math.max(far, camera.scale * 2);
    // Messages run to about this far from the middle of the screen.
    this.arrowBelowText = dy < 0 && Math.abs(midX + dx * far - camera.width / 2) < 230 * unit;
    ctx.save();
    ctx.setTransform(unit, 0, 0, unit, midX + dx * far, midY + dy * far);
    // It points at the base, the way they come.
    ctx.rotate(Math.atan2(-dy, -dx));
    ctx.fillStyle = '#ff4a36';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = strength * (0.35 + 0.65 * Math.max(0, 1 - Math.abs(((beat * 2 + 2 - i) % 3) - 1)));
      const x = i * 17 - 26;
      polygon(ctx, [x, -24, x + 20, 0, x, 24, x + 9, 24, x + 29, 0, x + 9, -24]);
      ctx.stroke();
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

/** Over the head of an otter that is starving or dropping with tiredness: a bowl, or a moon. */
function needSign(ctx: Ctx, x: number, y: number, { need, strength }: NeedMark): void {
  const color = strength > 0.6 ? BAD : '#ffd23e';
  const r = 0.2 + 0.08 * strength;
  ctx.fillStyle = 'rgba(8,10,14,0.88)';
  disc(ctx, x, y, r + 0.05);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  ctx.fillStyle = color;
  if (need === 'hunger') {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, 0, Math.PI);
    ctx.fill();
    ctx.fillRect(x - r * 0.85, y - r * 0.12, r * 1.7, r * 0.2);
    for (const k of [-0.35, 0, 0.35]) ctx.fillRect(x + k * r - 0.012, y - r * 0.62, 0.03, r * 0.36);
  } else {
    disc(ctx, x, y, r * 0.72);
    ctx.fill();
    ctx.fillStyle = 'rgba(8,10,14,1)';
    disc(ctx, x + r * 0.34, y - r * 0.2, r * 0.6);
    ctx.fill();
  }
}

/** A sleeper's breath. */
function snore(ctx: Ctx, x: number, y: number, now: number): void {
  ctx.strokeStyle = '#cfe3ff';
  ctx.lineWidth = 0.035;
  for (const k of [0, 0.5]) {
    const up = (now * 0.35 + k) % 1;
    const s = 0.05 + 0.06 * up;
    const zx = x + 0.14 * up;
    const zy = y - 0.42 * up;
    ctx.globalAlpha = 0.8 * Math.sin(Math.PI * up);
    ctx.beginPath();
    ctx.moveTo(zx - s, zy - s);
    ctx.lineTo(zx + s, zy - s);
    ctx.lineTo(zx - s, zy + s);
    ctx.lineTo(zx + s, zy + s);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function bar(ctx: Ctx, x: number, y: number, w: number, share: number, color: string, px: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillRect(x - px, y - px, w + 2 * px, 0.1 + 2 * px);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, share)), 0.1);
}

function hatching(ctx: Ctx): CanvasPattern | null {
  const c = document.createElement('canvas');
  c.width = c.height = 12;
  const g = c.getContext('2d');
  if (!g) return null;
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 1.6;
  g.beginPath();
  for (const o of [-12, 0, 12]) {
    g.moveTo(o, 12);
    g.lineTo(o + 12, 0);
  }
  g.stroke();
  return ctx.createPattern(c, 'repeat');
}

function outline(board: Board, def: string, tile: number, key: string): Field {
  const { width } = board.d;
  const tiles = coverage(board, def, tile);
  const seen = new Path2D();
  const hidden = new Path2D();
  const edge = new Path2D();
  const open = new Set(tiles.filter((c) => c.visible).map((c) => c.tile));
  for (const c of tiles) {
    const x = c.tile % width;
    const y = Math.floor(c.tile / width);
    (c.visible ? seen : hidden).rect(x, y, 1, 1);
    if (!c.visible) continue;
    if (!open.has(c.tile - width)) edge.rect(x, y, 1, 0);
    if (!open.has(c.tile + width)) edge.rect(x, y + 1, 1, 0);
    if (!open.has(c.tile - 1)) edge.rect(x, y, 0, 1);
    if (!open.has(c.tile + 1)) edge.rect(x + 1, y, 0, 1);
  }
  return { key, seen, hidden, edge };
}

/** Tiles with a firing step, planned ones too. */
function stepsOf(board: Board): Set<number> {
  const isStep = (def: string): boolean => board.cfg.objects[def]?.firingStep === true;
  return new Set([...board.b.objects.filter((o) => isStep(o.def)), ...board.b.jobs.filter((j) => j.kind !== 'demolish' && isStep(j.def))].map((x) => x.tile));
}
