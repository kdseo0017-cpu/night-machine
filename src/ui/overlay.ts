/** Marks drawn over the lit picture: previews, plans, the field of fire, otter signs and the alarm's arrow. */
import { turretSpot, turretTiles } from './parts';
import type { Board } from '../sim/battle/battle';
import { footprint, modulesOf, objectDef } from '../sim/battle/derive';
import { heartOf } from '../sim/battle/devices';
import { jobTiles } from '../sim/battle/placement';
import { hangsAt, outward, overField } from '../sim/battle/rig';
import { goalOf } from '../sim/battle/travel';
import type { Job } from '../sim/battle/types';
import { empties } from './ammo';
import { disc, drawCrop, drawDerrick, drawDoor, drawMount, drawObject, drawWall, polygon, sidesIn, type Ctx } from './art';
import { Breach, edgeSigns, type Free, type Hurt } from './breach';
import { outOfSight, type Camera } from './camera';
import type { Controls } from './controls';
import { runsUp } from './doorway';
import { itemLook, lookOf, OTTER_SCARVES, healthColor } from './looks';
import { bedUnder, healthBar, needMark, type NeedMark } from './panels';
import type { Session } from './session';
import type { Painter } from './painter';
import { LayerPainter, type Layer } from './layers';
import type { Show } from './show';
import { borderOf, deviceLamp, fieldTiles, lookTiles, planShare, standSign, type Signs, type StandSign } from './signs';

const TAU = 2 * Math.PI;
/** Milliseconds for which the ring on the tile an otter was sent to is seen. */
const RING = 450;
/** How wide the ring is round a monster that turrets are sent to, in tiles from its middle: the largest just fits in. */
const TARGET = 0.7;
/** The same round a place on the ground that flame turrets are pointed at. */
const PLACE = 0.35;
const GOOD = '#5dff9a';
const BAD = '#ff5a4c';
const PLAN = '#7fd0ff';
const LAMPS = { works: GOOD, needs: '#ffd23e', rests: '#77848e' } as const;

interface Field {
  key: string;
  seen: Path2D;
  edge: Path2D;
  /** Within it, from where a gun fires by itself. */
  look: Path2D | null;
}

/** How many tiles before the hull the arrow of a raid stands. */
const BEFORE_HULL = 4.7;
/** Tiles from the middle of the whole base to the arrow of a raid that comes from (dx, dy), a direction of length 1: outside the hull, however many modules there are. */
export function arrowReach(box: { w: number; h: number }, dx: number, dy: number): number {
  return Math.min(box.w / 2 / Math.max(Math.abs(dx), 1e-6), box.h / 2 / Math.max(Math.abs(dy), 1e-6)) + BEFORE_HULL;
}

export class Overlay {
  private field: Field | null = null;
  private fieldAge = 0;
  private readonly layers = new LayerPainter();
  private readonly start = performance.now();
  private readonly breach = new Breach();
  /** Alt is held: every wall and door that is hurt shows its health. */
  hurt = false;

  /** The arrow stands under the messages at the top of the screen. */
  arrowBelowText = false;

  /**
   * `textBottom` = where the first line of the messages at the top ends, in pixels of the canvas. A painter that throws
   * its own signs on the ground gets only what floats over things: lamps, bars, flags and the arrow.
   */
  draw(painter: Painter, show: Show, session: Session, signs: Signs, controls: Controls, textBottom: number, layer: Layer | null = null): void {
    const board = session.board();
    const ctx = painter.marks;
    const flat = painter.kind === 'plain';
    painter.tiles();
    const { b, d, cfg } = board;
    const px = 1 / show.camera.scale;
    const beat = 0.5 + 0.5 * Math.sin((performance.now() - this.start) / 160);

    for (const j of b.jobs) {
      painter.tiles(painter.heightAt(session, j.tile));
      this.plan(ctx, board, j, px, flat, signs.going.includes(j.id));
    }
    painter.tiles();
    if (flat) {
      const { fire } = signs;
      if (fire) this.fieldOfFire(ctx, board, fire.def, [fire.tile, ...(fire.more ?? [])], px);
      for (const tile of fire?.more ?? []) this.edge(ctx, turretTiles(board, tile), d.width, '#ffffff', 2 * px);
      this.stands(ctx, board, signs, px);
      this.opened(ctx, board, signs, px);
      const { call } = signs;
      if (call) {
        ctx.strokeStyle = '#fff1c8';
        ctx.lineWidth = 2 * px;
        ctx.strokeRect(call.x - show.ground.x, call.y - show.ground.y, call.w, call.h);
      }
    }
    // The lever is up while monsters come: the generator says so itself.
    const heart = b.raid && !b.leverDown ? heartOf(board) : undefined;
    const rings: [readonly number[], string, number][] = [[signs.lit?.fed ?? [], '#ffb04a', 3], [signs.lit?.without ?? [], '#ff4a3c', 4]];
    if (heart) rings.push([footprint(objectDef(cfg, heart), heart.tile, heart.turned, d.width), `rgba(255,74,60,${(0.45 + 0.55 * beat).toFixed(2)})`, 5]);
    for (const [tiles, color, thick] of rings) {
      if (tiles[0] === undefined) continue;
      painter.tiles(painter.heightAt(session, tiles[0]));
      this.edge(ctx, tiles, d.width, color, thick * px);
    }
    for (const o of b.objects) {
      const def = objectDef(cfg, o);
      if (!def.device) continue;
      // What hangs on the hull is seen before it.
      const at = def.onHull ? hangsAt(board, o) : o.tile;
      painter.tiles(painter.heightAt(session, at));
      this.deviceSign(ctx, (at % d.width) + 0.14, Math.floor(at / d.width) + 0.14, LAMPS[deviceLamp(board, o)], px);
      const why = standSign(board, o);
      if (why) this.standSign(ctx, (at % d.width) + (def.onHull ? 1 : o.turned ? def.h : def.w) / 2, Math.floor(at / d.width) + (def.onHull ? 1 : o.turned ? def.w : def.h) / 2, why);
    }
    for (const { tile, silent } of empties(board)) {
      painter.tiles(painter.heightAt(session, tile));
      this.emptySign(ctx, turretSpot(board, tile), silent !== 'unloaded', b.raid !== null, px);
    }
    painter.tiles();
    this.layers.draw(ctx, board, layer, controls.tool, px * show.camera.dots);
    if (flat) this.placing(ctx, board, signs, px);
    // One of them may be the turret in hand, which stands nowhere yet.
    const spotOf = (tile: number): ReturnType<typeof turretSpot> => turretSpot(board, tile, board.map.mount[String(tile)]?.def ?? signs.preview?.def);
    for (const c of signs.power?.claims ?? []) {
      painter.tiles(painter.heightAt(session, c.tile));
      this.powerSign(ctx, spotOf(c.tile), c.on, px);
    }
    for (const c of signs.facing?.claims ?? []) {
      painter.tiles(painter.heightAt(session, c.tile));
      this.facingSign(ctx, turretSpot(board, c.tile), c.on, px);
    }
    painter.tiles();
    this.courseSigns(ctx, session, board, controls, px);

    this.otterSigns(ctx, session, board, controls, px);
    this.ring(ctx, d.width, controls, px);
    this.targets(ctx, show, signs, board.d.width, px);
    this.arrowBelowText = false;
    this.wallSigns(ctx, painter, show, session, board, px, textBottom);
    if (b.raid) this.arrow(ctx, show, session, board, beat, textBottom);
    this.pointer(ctx, show, board, textBottom);
  }

  private placing(ctx: Ctx, board: Board, { preview, hover, marking, aim, spots }: Signs, px: number): void {
    const { d } = board;
    ctx.fillStyle = 'rgba(200,225,255,0.3)';
    for (const t of spots) ctx.fillRect(t % d.width, Math.floor(t / d.width), 1, 1);
    if (preview) {
      const color = preview.problem ? BAD : GOOD;
      const first = preview.tiles[0] ?? preview.tile;
      const x = first % d.width;
      const y = Math.floor(first / d.width);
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
      if (preview.def !== 'module') this.ghost(ctx, board, preview.def, x, y, preview.turned, preview.tile);
      ctx.globalAlpha = 1;
    } else if (hover) {
      ctx.strokeStyle = hover.refused ? BAD : '#ffffff';
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2 * px;
      ctx.strokeRect((hover.tile % d.width) + px, Math.floor(hover.tile / d.width) + px, 1 - 2 * px, 1 - 2 * px);
      ctx.globalAlpha = 1;
    }
    if (aim && 'turrets' in aim.by) {
      ctx.fillStyle = 'rgba(255,196,120,0.2)';
      for (const t of aim.tiles) ctx.fillRect(t % d.width, Math.floor(t / d.width), 1, 1);
      this.edge(ctx, aim.tiles, d.width, 'rgba(255,196,120,0.7)', 1.5 * px);
    }
    if (!marking) return;
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2 * px;
    if (marking.box) ctx.strokeRect(marking.box.x, marking.box.y, marking.box.w, marking.box.h);
    ctx.fillStyle = marking.on ? 'rgba(255,210,62,0.3)' : 'rgba(255,255,255,0.22)';
    for (const t of marking.tiles) ctx.fillRect(t % d.width, Math.floor(t / d.width), 1, 1);
  }

  /** The outline of the machine where it is going, and where a click would send it. */
  private courseSigns(ctx: Ctx, session: Session, board: Board, controls: Controls, px: number): void {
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
      this.outline(ctx, board, dx, dy, PLAN, goal.x - travel.x, goal.y - travel.y, px);
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    const to = session.playback ? null : controls.course(session);
    if (to && (to.dx !== 0 || to.dy !== 0)) this.outline(ctx, board, to.dx + ahead.x, to.dy + ahead.y, to.problem ? BAD : GOOD, to.dx, to.dy, px);
  }

  /**
   * The whole machine with its rigs as it would stand so many tiles away: `east, south` whole tiles, `dx, dy` where that
   * is drawn now. A rig whose own tile of the ground would lie on a field that still gives something lights up.
   */
  private outline(ctx: Ctx, board: Board, dx: number, dy: number, color: string, east: number, south: number, px: number): void {
    const { b, d, cfg } = board;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 * px;
    // The patch leaves out the machine as it stands: close to the goal it would lie over everybody's work.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, d.width, d.height);
    for (const m of modulesOf(b)) ctx.rect(m.x, m.y, b.deck.size, b.deck.size);
    ctx.clip('evenodd');
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = color;
    for (const m of modulesOf(b)) ctx.fillRect(m.x + dx, m.y + dy, b.deck.size, b.deck.size);
    ctx.restore();
    // Only round the whole: no line where one module joins another.
    const { size } = b.deck;
    const joined = (x: number, y: number): boolean => modulesOf(b).some((m) => m.x === x && m.y === y);
    ctx.beginPath();
    for (const { x, y } of modulesOf(b)) {
      const [x0, y0, x1, y1] = [x + dx, y + dy, x + dx + size, y + dy + size];
      for (const [ox, oy, ...line] of [[0, -size, x0, y0, x1, y0], [size, 0, x1, y0, x1, y1], [0, size, x1, y1, x0, y1], [-size, 0, x0, y1, x0, y0]] as const) {
        if (joined(x + ox, y + oy)) continue;
        ctx.moveTo(line[0], line[1]);
        ctx.lineTo(line[2], line[3]);
      }
    }
    ctx.globalAlpha = 0.9;
    ctx.stroke();
    for (const o of b.objects) {
      const side = objectDef(cfg, o).onHull && outward(board, o.tile);
      if (!side) continue;
      const at = hangsAt(board, o);
      const field = overField(board, o, east, south);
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

  /** An outline around some tiles. */
  private edge(ctx: Ctx, tiles: readonly number[], width: number, color: string, thick: number): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = thick;
    ctx.beginPath();
    for (const [t, side] of borderOf(tiles, width)) {
      const x = (t % width) + (side === 1 ? 1 : 0);
      const y = Math.floor(t / width) + (side === 2 ? 1 : 0);
      ctx.moveTo(x, y);
      ctx.lineTo(x + (side % 2 === 0 ? 1 : 0), y + (side % 2));
    }
    ctx.stroke();
  }

  /** A frame around the thing whose panel is open, or its room. */
  private opened(ctx: Ctx, board: Board, { frame, wall, patch, room }: Signs, px: number): void {
    const { width } = board.d;
    ctx.fillStyle = 'rgba(200,225,255,0.16)';
    for (const t of room) ctx.fillRect(t % width, Math.floor(t / width), 1, 1);
    ctx.fillStyle = 'rgba(200,225,255,0.3)';
    for (const t of patch) ctx.fillRect(t % width, Math.floor(t / width), 1, 1);
    const [only] = frame;
    if (only === undefined) return;
    if (wall || !board.map.mount[String(only)]) return this.edge(ctx, frame, width, '#ffffff', (wall ? 3 : 2) * px);
    // Round the turret, so that it is not taken for its wall.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 * px;
    ctx.beginPath();
    const { x, y, size } = turretSpot(board, only);
    ctx.arc(x, y, 0.02 + 0.5 * size, 0, TAU);
    ctx.stroke();
  }

  /** Two feet in a dashed frame on each place where an otter stands to use a thing; faint where something is in the way. */
  private stands(ctx: Ctx, { d }: Board, { stands }: Signs, px: number): void {
    ctx.lineWidth = 2 * px;
    ctx.setLineDash([0.16, 0.1]);
    for (const { tile, kind, faint, stood } of stands) {
      const x = tile % d.width;
      const y = Math.floor(tile / d.width);
      ctx.strokeStyle = ctx.fillStyle = { plan: PLAN, ok: GOOD, blocked: BAD, open: '#ffffff' }[kind];
      ctx.globalAlpha = faint ? 0.25 : 0.9;
      ctx.strokeRect(x + 0.1, y + 0.1, 0.8, 0.8);
      // Whoever stands there shows it well enough.
      if (stood) continue;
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
  private deviceSign(ctx: Ctx, x: number, y: number, color: string, px: number): void {
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    disc(ctx, x, y, 0.11 + px);
    ctx.fill();
    ctx.fillStyle = color;
    disc(ctx, x, y, 0.085);
    ctx.fill();
  }

  /** Why it stands still, in the middle of the device: what to work on is missing, no room, no power, nobody may, or off. */
  private standSign(ctx: Ctx, x: number, y: number, why: StandSign): void {
    const color = why === 'off' ? '#aab5bd' : LAMPS.needs;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(12,15,18,0.88)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.045;
    disc(ctx, 0, 0, 0.27);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    if (why === 'power') {
      polygon(ctx, [0.05, -0.19, -0.11, 0.03, -0.01, 0.03, -0.05, 0.19, 0.11, -0.04, 0.01, -0.04]);
      ctx.fill();
    } else if (why === 'off') {
      ctx.rect(-0.1, -0.12, 0.07, 0.24);
      ctx.rect(0.03, -0.12, 0.07, 0.24);
      ctx.fill();
    } else if (why === 'nobody') {
      disc(ctx, 0, -0.07, 0.07);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0.15, 0.13, Math.PI, 0);
      ctx.fill();
    } else {
      // An open tray: an arrow into it that is only dashed = nothing comes; a full one = no room.
      ctx.moveTo(-0.14, -0.02);
      ctx.lineTo(-0.14, 0.13);
      ctx.lineTo(0.14, 0.13);
      ctx.lineTo(0.14, -0.02);
      ctx.stroke();
      if (why === 'room') ctx.fillRect(-0.095, -0.12, 0.19, 0.21);
      else {
        ctx.beginPath();
        ctx.moveTo(0, -0.17);
        ctx.lineTo(0, 0.05);
        ctx.moveTo(-0.06, -0.02);
        ctx.lineTo(0, 0.05);
        ctx.lineTo(0.06, -0.02);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * A turret without rounds: a square plate with the outline of a cartridge on it, so that by its shape alone it is not one without
   * power, which has a red light. A bar across = nobody will load it as things are: none are aboard, or there
   * is no way to it. In a raid it keeps a size that is seen from far.
   */
  private emptySign(ctx: Ctx, { x, y }: { x: number; y: number }, none: boolean, raid: boolean, px: number): void {
    const color = none ? BAD : LAMPS.needs;
    ctx.save();
    ctx.translate(x, y);
    const half = Math.max(raid ? 0.36 : 0.27, (raid ? 13 : 9) * px);
    ctx.scale(half, half);
    ctx.fillStyle = 'rgba(12,15,18,0.92)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.17;
    ctx.beginPath();
    ctx.roundRect(-1, -1, 2, 2, 0.3);
    ctx.fill();
    ctx.stroke();
    // Only its outline: there is none in it.
    ctx.lineWidth = 0.15;
    ctx.beginPath();
    ctx.moveTo(-0.3, 0.45);
    ctx.lineTo(-0.3, -0.18);
    ctx.quadraticCurveTo(-0.27, -0.56, 0, -0.74);
    ctx.quadraticCurveTo(0.27, -0.56, 0.3, -0.18);
    ctx.lineTo(0.3, 0.45);
    ctx.moveTo(-0.3, -0.14);
    ctx.lineTo(0.3, -0.14);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(-0.45, 0.45, 0.9, 0.2);
    ctx.lineWidth = 0.17;
    if (none) {
      ctx.beginPath();
      ctx.moveTo(-0.72, 0.72);
      ctx.lineTo(0.72, -0.72);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** A turret that would fire lights up; one the power does not reach gets a red light, brighter and with a bar across. */
  private powerSign(ctx: Ctx, { x, y, size }: { x: number; y: number; size: number }, on: boolean, px: number): void {
    const color = on ? '#ffb04a' : '#ff2a1c';
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.globalAlpha = on ? 0.28 : 0.42;
    disc(ctx, x, y, 0.04 + 0.5 * size);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3 * px;
    disc(ctx, x, y, 0.04 + 0.5 * size);
    ctx.stroke();
    if (on) return;
    ctx.beginPath();
    const far = 0.38 * size;
    ctx.moveTo(x - far, y + far);
    ctx.lineTo(x + far, y - far);
    ctx.stroke();
  }

  /** With a raid before the wall under the mouse: a turret that would fire is lit blue, one that would get no power has a red rim. */
  private facingSign(ctx: Ctx, { x, y, size }: { x: number; y: number; size: number }, on: boolean, px: number): void {
    disc(ctx, x, y, 0.04 + 0.5 * size);
    if (on) {
      ctx.fillStyle = '#3fb4ff';
      ctx.globalAlpha = 0.45;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = on ? '#9fdcff' : '#ff3a2c';
    ctx.lineWidth = (on ? 2.5 : 4) * px;
    ctx.stroke();
  }

  // ---- plans

  private ghost(ctx: Ctx, board: Board, def: string, x: number, y: number, turned: boolean, from: number): void {
    const look = lookOf(def);
    const object = board.cfg.objects[def];
    const spot = turretSpot(board, y * board.d.width + x, def);
    if (object?.onHull) return drawDerrick(ctx, x, y, outward(board, from) ?? [1, 0], 1, 0, look);
    if (board.cfg.day.crops[def]) drawCrop(ctx, x, y, 1, -1, itemLook(def));
    else if (object) drawObject(ctx, x, y, turned ? object.h : object.w, turned ? object.w : object.h, look, object.firingStep ? { joined: sidesIn(stepsOf(board), y * board.d.width + x, board.d.width) } : {});
    else if (board.config.buildings[def]?.layer === 'mount') drawMount(ctx, spot.x, spot.y, spot.size, look, -Math.PI / 2, 1, 0);
    else if (board.config.buildings[def]?.door) drawDoor(ctx, x, y, look, 1, 0, false, runsUp(board, y * board.d.width + x), false);
    else drawWall(ctx, x, y, look, 1, 0, runsUp(board, y * board.d.width + x));
  }

  private plan(ctx: Ctx, board: Board, j: Job, px: number, flat: boolean, going: boolean): void {
    const { width } = board.d;
    const tiles = jobTiles(board, j);
    const xs = tiles.map((t) => t % width);
    const ys = tiles.map((t) => Math.floor(t / width));
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    const w = Math.max(...xs) - x + 1;
    const h = Math.max(...ys) - y + 1;
    const color = going || j.kind === 'demolish' ? BAD : j.kind === 'repair' ? '#ffd23e' : PLAN;
    if (flat && j.layer === 'deck') {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = PLAN;
      ctx.fillRect(x, y, w, h);
    } else if (flat && (j.kind === 'build' || j.kind === 'move')) {
      ctx.globalAlpha = 0.45;
      this.ghost(ctx, board, j.def, x, y, j.turned, j.tile);
    }
    if (j.kind === 'move') {
      const from = j.layer === 'mount' ? j.from : (board.b.objects.find((o) => o.id === j.from)?.tile ?? j.tile);
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 * px;
      ctx.setLineDash([5 * px, 5 * px]);
      ctx.beginPath();
      const start = j.layer === 'mount' ? turretSpot(board, from) : { x: (from % width) + 0.5, y: Math.floor(from / width) + 0.5 };
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(x + w / 2, y + h / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = color;
    if (flat) {
      ctx.lineWidth = 2 * px;
      ctx.setLineDash([6 * px, 4 * px]);
      ctx.strokeRect(x + 0.05, y + 0.05, w - 0.1, h - 0.1);
      ctx.setLineDash([]);
    }
    if (flat && j.kind === 'demolish') {
      ctx.beginPath();
      ctx.moveTo(x + 0.25, y + 0.25);
      ctx.lineTo(x + w - 0.25, y + h - 0.25);
      ctx.moveTo(x + w - 0.25, y + 0.25);
      ctx.lineTo(x + 0.25, y + h - 0.25);
      ctx.lineWidth = 3 * px;
      ctx.stroke();
    }
    const done = planShare(board, j);
    if (j.otter >= 0 || done > 0) bar(ctx, x + 0.12, y + h - 0.2, w - 0.24, done, color, px);
    ctx.globalAlpha = 1;
  }

  // ---- field of fire

  private fieldOfFire(ctx: Ctx, board: Board, def: string, guns: readonly number[], px: number): void {
    const { d } = board;
    const key = `${def} ${guns.join()} ${d.mapRev} ${d.objectsRev}`;
    // Shared sight follows the otters, so it is worked out again now and then.
    if (this.field?.key !== key || performance.now() - this.fieldAge > 700) {
      const tiles = fieldTiles(board, def, guns);
      const look = lookTiles(board, def, guns);
      this.field = { ...outline(tiles, d.width, key), look: look && outline(look, d.width, key, tiles).edge };
      this.fieldAge = performance.now();
    }
    const { seen, edge, look } = this.field;
    ctx.globalAlpha = 0.17;
    ctx.fillStyle = '#dff1ff';
    ctx.fill(seen);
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
    if (look) {
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.2 * px;
      ctx.stroke(look);
    }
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
      const selected = controls.selected === o.id;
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
        const { share, color } = healthBar(board, o);
        bar(ctx, x - 0.36, y - 0.56, 0.72, share, color, px);
      }
      const need = needMark(o);
      if (need) needSign(ctx, x, y - 0.86, need);
      else if (o.asleep) snore(ctx, x + 0.3, y - 0.45, (performance.now() - this.start) / 1000);
    });
  }

  // ---- walls

  /** Bars over the walls that are about to give way, and signs at the edge of the screen for those that are not in view. */
  private wallSigns(ctx: Ctx, painter: Painter, show: Show, session: Session, board: Board, px: number, textBottom: number): void {
    const { b, d, cfg, map, config } = board;
    const walls: Hurt[] = [];
    for (const key of Object.keys(b.damage)) {
      const base = map.base[key];
      const whole = base && !base.wrecked ? (cfg.structures[base.def]?.hp ?? 0) : 0;
      const lost = b.damage[key] ?? 0;
      const tile = Number(key);
      if (whole > 0 && lost > 0) walls.push({ tile, x: tile % d.width, y: Math.floor(tile / d.width), left: Math.max(0, whole - lost), whole });
    }
    const bars = this.breach.update(session.world, walls, b.raid !== null, session.world.clock.tick, config.tickRate, performance.now() / 1000);
    const over = (w: Hurt, strength: number, color: string): void => {
      painter.tiles(painter.heightAt(session, w.tile));
      ctx.globalAlpha = strength;
      bar(ctx, w.x + 0.14, w.y + 0.02, 0.72, w.left / w.whole, color, px);
      ctx.globalAlpha = 1;
    };
    const told = new Set(bars.map((w) => w.tile));
    if (this.hurt) for (const w of walls) if (!told.has(w.tile)) over(w, 1, healthColor(w.left / w.whole));
    // One of these is in danger, however much is left of it.
    for (const w of bars) over(w, this.hurt ? 1 : w.strength, healthColor(Math.min(0.5, w.left / w.whole)));
    painter.tiles();

    const { camera } = show;
    const { dots } = camera;
    const free = freeOf(show, textBottom);
    for (const w of edgeSigns(bars.map((w) => ({ ...w, sx: camera.screenX(w.x + 0.5), sy: camera.screenY(w.y + 0.5) })), free)) wallSign(ctx, w.x, w.y, dots, w.strength);
  }

  /** Where an otter was just sent: one thin ring that closes in on the tile and fades. The next order takes it along, so it never blinks in two places. */
  private ring(ctx: Ctx, width: number, { ring: { tile, since } }: Controls, px: number): void {
    const gone = (performance.now() - since) / RING;
    if (tile < 0 || gone >= 1) return;
    ctx.globalAlpha = 0.9 * (1 - gone);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 * px;
    disc(ctx, (tile % width) + 0.5, Math.floor(tile / width) + 0.5, 0.5 - 0.25 * gone);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Whom the picked turrets are sent to, each in one quiet thin ring; a fainter one for whom a click would send them to. */
  private targets(ctx: Ctx, show: Show, { aim }: Signs, width: number, px: number): void {
    ctx.strokeStyle = '#ffe3b0';
    for (const { monster, sent } of aim?.rings ?? []) {
      const m = show.monsters.get(monster);
      if (!m) continue;
      ctx.globalAlpha = sent ? 0.9 : 0.45;
      ctx.lineWidth = 1.5 * px;
      disc(ctx, m.x, m.y, TARGET);
      ctx.stroke();
    }
    // The places that flame turrets are pointed at, in the same style: smaller, and with a dot in the middle.
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#ffe3b0';
    for (const tile of aim?.places ?? []) {
      const [x, y] = [(tile % width) + 0.5, Math.floor(tile / width) + 0.5];
      ctx.lineWidth = 1.5 * px;
      disc(ctx, x, y, PLACE);
      ctx.stroke();
      disc(ctx, x, y, 2 * px);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- the alarm's arrow

  private arrow(ctx: Ctx, { camera, covered }: Show, session: Session, board: Board, beat: number, textBottom: number): void {
    const { b, d } = board;
    if (!b.raid) return;
    // Its work is done once they are at the wall: it fades within a few seconds.
    const contact = b.records[b.raid.index]?.contactTick ?? -1;
    const strength = contact < 0 ? 1 : 1 - (session.world.clock.tick - contact) / (4 * board.config.tickRate);
    if (strength <= 0) return;
    const long = Math.hypot(b.raid.dirX, b.raid.dirY) || 1;
    const dx = b.raid.dirX / long;
    const dy = b.raid.dirY / long;
    const midX = camera.screenX(d.box.x + d.box.w / 2);
    const midY = camera.screenY(d.box.y + d.box.h / 2);
    const unit = camera.height / 720;
    // From the base toward the raid's side, but inside the part of the screen that no panel covers.
    const { dots } = camera;
    const { left, right, top, bottom } = freeOf({ camera, covered }, textBottom);
    let far = camera.scale * arrowReach(d.box, dx, dy);
    if (dx > 0) far = Math.min(far, (right - midX) / dx);
    if (dx < 0) far = Math.min(far, (left - midX) / dx);
    if (dy > 0) far = Math.min(far, (bottom - midY) / dy);
    if (dy < 0) far = Math.min(far, (top - midY) / dy);
    far = Math.max(far, camera.scale * 2);
    // Messages run to about this far from the middle of the screen.
    const words = covered ? (left + right) / 2 : camera.width / 2;
    this.arrowBelowText = dy < 0 && Math.abs(midX + dx * far - words) < (covered ? 230 * dots : 230 * unit);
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

  /** The machine has left the screen: an arrow at the edge, inside the part that no panel covers, points to it. It never beats: nothing is wrong. */
  private pointer(ctx: Ctx, { camera, covered }: Show, { d }: Board, textBottom: number): void {
    if (!outOfSight(camera, d)) return;
    const unit = camera.height / 720;
    const { dots, width, height } = camera;
    const left = covered ? (covered.left + 30) * dots : 215 * unit;
    const right = width - (covered ? (covered.right + 30) * dots : 205 * unit);
    const top = textBottom + 26 * unit;
    const bottom = height - (covered ? (covered.bottom + 26) * dots : 110 * unit);
    const [midX, midY] = [(left + right) / 2, (top + bottom) / 2];
    const dx = camera.screenX(d.box.x + d.box.w / 2) - midX;
    const dy = camera.screenY(d.box.y + d.box.h / 2) - midY;
    const far = Math.min((right - left) / 2 / Math.max(1, Math.abs(dx)), (bottom - top) / 2 / Math.max(1, Math.abs(dy)));
    ctx.save();
    ctx.setTransform(unit, 0, 0, unit, midX + dx * far, midY + dy * far);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = PLAN;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 2.5;
    for (const x of [-14, 0]) {
      polygon(ctx, [x - 9, -13, x + 3, 0, x - 9, 13, x - 2, 13, x + 10, 0, x - 2, -13]);
      ctx.stroke();
      ctx.fill();
    }
    ctx.restore();
  }
}

/** The part of the canvas between the panels, where a sign at the edge can stand. */
function freeOf({ camera, covered }: Pick<Show, 'camera' | 'covered'>, textBottom: number): Free {
  const { dots } = camera;
  const unit = camera.height / 720;
  return {
    left: covered ? (covered.left + 40) * dots : 205 * unit,
    right: camera.width - (covered ? (covered.right + 40) * dots : 60 * unit),
    // Half a sign below the messages.
    top: textBottom + 32 * unit,
    bottom: camera.height - (covered ? (covered.bottom + 32) * dots : 150 * unit),
  };
}

/** A small piece of a red wall, cracked. */
function wallSign(ctx: Ctx, x: number, y: number, dots: number, strength: number): void {
  ctx.save();
  ctx.setTransform(dots, 0, 0, dots, x, y);
  ctx.globalAlpha = strength;
  polygon(ctx, [-15, 10, -15, -10, -7, -10, -7, -5, -4, -5, -4, -10, 4, -10, 4, -5, 7, -5, 7, -10, 15, -10, 15, 10]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.stroke();
  ctx.fillStyle = BAD;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(40,6,2,0.9)';
  ctx.beginPath();
  ctx.moveTo(1, -5);
  ctx.lineTo(-3, 0);
  ctx.lineTo(2, 4);
  ctx.lineTo(-1, 10);
  ctx.stroke();
  ctx.restore();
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

/** The outline of an area; of one inside another only the part beyond which that one goes on. */
function outline(tiles: ReadonlySet<number>, width: number, key: string, inside?: ReadonlySet<number>): Field {
  const seen = new Path2D();
  const edge = new Path2D();
  const ends = (t: number): boolean => !tiles.has(t) && (inside?.has(t) ?? true);
  for (const tile of tiles) {
    const x = tile % width;
    const y = Math.floor(tile / width);
    seen.rect(x, y, 1, 1);
    if (ends(tile - width)) edge.rect(x, y, 1, 0);
    if (ends(tile + width)) edge.rect(x, y + 1, 1, 0);
    if (ends(tile - 1)) edge.rect(x, y, 0, 1);
    if (ends(tile + 1)) edge.rect(x + 1, y, 0, 1);
  }
  return { key, seen, edge, look: null };
}

/** Tiles with a firing step, planned ones too. */
function stepsOf(board: Board): Set<number> {
  const isStep = (def: string): boolean => board.cfg.objects[def]?.firingStep === true;
  return new Set([...board.b.objects.filter((o) => isStep(o.def)), ...board.b.jobs.filter((j) => j.kind !== 'demolish' && isStep(j.def))].map((x) => x.tile));
}
