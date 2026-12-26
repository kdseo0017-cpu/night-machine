/**
 * The plain painter: a flat picture from straight above, for browsers without WebGL2 and for comparison. It draws the
 * lit world first, then the light map multiplied over it, then what shines by itself. It reads the world and never
 * changes it. Light changes no rule: what turrets see is decided in src/sim.
 */
import { turretSpot, turretTiles } from './parts';
import type { Goods } from '../config';
import type { Board } from '../sim/battle/battle';
import { eachDeckTile, modulesOf, objectDef } from '../sim/battle/derive';
import { homePower, trayVolume } from '../sim/battle/devices';
import { rackAt } from '../sim/battle/goods';
import { leftIn, markedTiles } from '../sim/battle/outside';
import { jobTiles } from '../sim/battle/placement';
import { hangsAt, outward } from '../sim/battle/rig';
import { fieldShare, tileOfGround } from '../sim/battle/terrain';
import { Baked, crackStage, disc, drawCrop, drawDerrick, drawDoor, drawFallenDoor, drawField, drawFloor, drawGear, drawGoods, drawJet, drawMonster, drawMount, drawObject, drawOtter, drawPick, drawRock, drawRockShadow, drawRubble, drawLode, drawVein, drawWall, eyesOf, Ground, polygon, SHELF_PLACES, sidesIn, type Ctx } from './art';
import { runsUp } from './doorway';
import { Effects, lampPoint } from './fx';
import { COLD_REACH, WARM_REACH } from './lamps';
import { gestureOf, itemLook, lookOf, OTTER_SCARVES } from './looks';
import type { Cues, Painter, PainterCounts, PainterOptions, Seen } from './painter';
import { bunkersOf } from '../sim/battle/bunker';
import { monsterAt, ON_BODY } from './aim';
import { ottersAt } from './panels';
import { lightFan, lightRound } from './rays';
import type { Session } from './session';
import { anchorShare, GHOST_SECONDS, otterPicture, shelfPlaces, type Show } from './show';

const TAU = 2 * Math.PI;
/** Widest light map in pixels: light is soft, so it needs no more. */
const LIGHT_WIDTH = 480;
const BEAM_REACH = 14;
/** A beam is drawn as fans of these widths on top of each other, so that its edge is soft. */
const BEAM_LAYERS = [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52, 0.44, 0.36, 0.28].map((share) => [share, 0.115] as const);
/** How far light reaches from the machine in the dark era, in tiles. */
const DARK_REACH = 4;

export class Stage implements Painter {
  readonly kind = 'plain';
  readonly marks: Ctx;
  readonly cues: Cues;

  private readonly fx = new Effects();
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: Ctx;
  private readonly light: HTMLCanvasElement;
  private readonly lit: Ctx;
  private readonly soil = new Ground();
  /** Floor, lines and walls: they rarely change. */
  private readonly baked = new Baked();
  private readonly fog: HTMLCanvasElement;
  private readonly foggy: Ctx;

  constructor(
    host: HTMLElement,
    private readonly show: Show,
  ) {
    const ctx = this.canvas.getContext('2d', { alpha: false });
    this.light = document.createElement('canvas');
    const lit = this.light.getContext('2d', { alpha: false });
    this.fog = document.createElement('canvas');
    const foggy = this.fog.getContext('2d');
    if (!ctx || !lit || !foggy) throw new Error('This browser cannot draw a 2D canvas');
    this.ctx = this.marks = ctx;
    this.lit = lit;
    this.foggy = foggy;
    this.cues = plainCues(this.fx);
    host.append(this.canvas);
    show.camera.lean(90);
  }

  options(o: PainterOptions): void {
    this.fx.calmFlash = o.calmFlash;
    this.fx.noShake = o.noShake;
  }

  resize(width: number, height: number): void {
    const { canvas } = this;
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
  }

  settle(): void {
    this.fx.clear();
  }

  dispose(): void {
    this.canvas.remove();
  }

  counts(): PainterCounts {
    return { drawCalls: 0, triangles: 0, lights: 0, shadowLights: 0, textures: 0, geometries: 0, programs: 0, bakedMB: 0, cardMs: null, cardSum: { ms: 0, pictures: 0 } };
  }

  /** The buttons have flat drawings of their own (`drawIcon`). */
  portraits(): Promise<Map<string, ImageData>> {
    return Promise.resolve(new Map());
  }

  time(): void {
    // Nothing here runs on the graphics card.
  }

  see(session: Session, px: number, py: number): Seen {
    const { camera } = this.show;
    const x = camera.tileX(px);
    const y = camera.tileY(py);
    return { x, y, otters: ottersAt(session, x, y), monster: monsterAt(this.show.monsters, x, y), body: monsterAt(this.show.monsters, x, y, ON_BODY) };
  }

  heightAt(): number {
    return 0;
  }

  private moveEffects(session: Session, real: number): void {
    const { fx, show } = this;
    const { b } = session.board();
    const { size } = b.deck;
    fx.update(show.dt, session.paused ? 0 : real);
    const { passed } = show;
    if (passed.gone !== 0) fx.drift(passed.x, passed.y, (x, y) => modulesOf(b).some((m) => x > m.x && x < m.x + size && y > m.y && y < m.y + size));
    if (passed.gone > 0) {
      // Dust along the sides, where the tracks end behind.
      for (const m of modulesOf(b)) {
        for (const side of [-0.1, size + 0.1]) {
          if (Math.random() >= passed.gone * 2.2) continue;
          const back = Math.random() * 1.2;
          const along = (show.upright ? passed.y : passed.x) >= 0 ? back : size - back;
          fx.dust(m.x + (show.upright ? side : along), m.y + (show.upright ? along : side), 1, 0.5, 0.7, 0.4);
        }
      }
    }
  }

  // ---- the picture

  draw(session: Session, _signs: unknown, real: number): void {
    this.moveEffects(session, Math.min(0.1, real));
    const board = session.board();
    const { ctx, canvas } = this;
    const { camera, gloom } = this.show;
    camera.width = canvas.width;
    camera.height = canvas.height;
    const [sx, sy] = session.paused ? [0, 0] : this.fx.shakeOffset(camera.scale);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    this.scaleTo(ctx, 1, sx, sy);
    this.world(session, board);
    this.drawLight(board, sx, sy);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.light, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    if (gloom > 0) this.drawFog(board, sx, sy);
    ctx.globalCompositeOperation = 'lighter';
    this.scaleTo(ctx, 1, sx, sy);
    this.shine(session, board);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  tiles(): void {
    this.scaleTo(this.ctx);
  }

  /** Makes one unit of the canvas one tile of the world. */
  private scaleTo(ctx: Ctx, factor = 1, sx = 0, sy = 0): void {
    const { camera } = this.show;
    const s = camera.scale * factor;
    ctx.setTransform(s, 0, 0, s, (camera.width * factor) / 2 - camera.x * s + sx * factor, (camera.height * factor) / 2 - camera.y * s + sy * factor);
  }

  private visible(x: number, y: number, reach: number): boolean {
    const { camera } = this.show;
    const halfW = camera.width / camera.scale / 2 + reach;
    const halfH = camera.view / 2 + reach;
    return Math.abs(x - camera.x) < halfW && Math.abs(y - camera.y) < halfH;
  }

  /** Old bunkers from above, the way in shut or open, and the monsters that stand around the one that calls. */
  private bunkers({ b, cfg }: Board): void {
    const { ctx, show: { ground } } = this;
    const { w, h } = cfg.rescue.bunker;
    const { signal } = b.rescue;
    for (const at of bunkersOf(b)) {
      const [x, y] = [at.x - ground.x, at.y - ground.y];
      if (!this.visible(x + w / 2, y + h / 2, w)) continue;
      for (const [by, color] of [[0, '#4a3a2a'], [0.25, '#6f706a'], [0.8, '#85867f']] as const) {
        ctx.fillStyle = color;
        ctx.fillRect(x + by, y + by, w - 2 * by, h - 2 * by);
      }
      ctx.fillStyle = at === signal && signal?.phase !== 'open' ? '#3a2f2b' : '#0d0f12';
      ctx.fillRect(x + w / 2 - 0.8, y + h - 0.9, 1.6, 0.85);
    }
    if (signal?.phase !== 'calls') return;
    signal.guards.forEach((m, i) => {
      const [x, y] = [m.x - ground.x + 0.5, m.y - ground.y + 0.5];
      if (this.visible(x, y, 1)) drawMonster(ctx, x, y, i, i * 2.4, 1, 0, lookOf(m.def));
    });
  }

  private world(session: Session, board: Board): void {
    const { ctx, fx, show } = this;
    const { camera, scene, ground, now, wallHits, monsters } = show;
    const { b, d, map, cfg, config } = board;
    const halfW = camera.width / camera.scale / 2 + 1;
    const halfH = camera.view / 2 + 1;
    this.soil.draw(ctx, ground.x, ground.y);
    // Things of the ground lie where whole tiles put them; between two tiles the ground is already on its way.
    const aheadX = b.travel.x - ground.x;
    const aheadY = b.travel.y - ground.y;
    /** The same piece of ground keeps its shape while it passes. */
    const seed = (x: number, y: number): number => (x + b.travel.x) * 1009 + y + b.travel.y;
    const fromX = Math.max(0, Math.floor(camera.x - halfW - 2));
    const toX = Math.min(d.width, camera.x + halfW + 2);
    const fromY = Math.max(0, Math.floor(camera.y - halfH - 1));
    const toY = Math.min(d.height, camera.y + halfH + 1);
    for (let y = fromY; y < toY; y++) for (let x = fromX; x < toX; x++) if (d.field[y * d.width + x] === 1) drawField(ctx, x + aheadX, y + aheadY, seed(x, y), lookOf('field'), fieldShare(cfg, b, x + b.travel.x, y + b.travel.y));
    const { lodes } = cfg.land;
    const kinds = Object.keys(cfg.terrain);
    /** Every tile in sight on which something stands, or on which something lies flush. */
    const land = (stands: boolean, draw: (x: number, y: number, def: string, tile: number) => void): void => {
      for (let y = fromY; y < toY; y++) {
        for (let x = fromX; x < toX; x++) {
          const def = kinds[(d.land[y * d.width + x] as number) - 1];
          if (def !== undefined && def !== lodes.def && cfg.terrain[def]?.blocksMove === stands) draw(x, y, def, y * d.width + x);
        }
      }
    };
    const leftOf = (tile: number, def: string): number => leftIn(board, tile) / (cfg.terrain[def]?.amount ?? 1);
    land(false, (x, y, def, tile) => drawVein(ctx, x + aheadX, y + aheadY, seed(x, y), lookOf(def), leftOf(tile, def)));
    // A great lode, also where it is dug out: there a trench stays.
    for (let y = fromY; y < toY; y++) for (let x = fromX; x < toX; x++) if (d.lode[y * d.width + x] === 1) drawLode(ctx, x + aheadX, y + aheadY, seed(x, y), lookOf(lodes.def), leftOf(y * d.width + x, lodes.def));
    fx.drawMarks(ctx);

    const { deck } = b;
    for (const m of modulesOf(b)) {
      drawGear(ctx, m.x, m.y, deck.size, anchorShare(board), ground.gone, show.upright);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(m.x - 0.12, m.y - 0.05, deck.size + 0.3, deck.size + 0.32);
    }
    const walls = Object.entries(map.base).map(([key, base]) => {
      const tile = Number(key);
      return { tile, base, look: lookOf(base.def), stage: crackStage(b.damage[key] ?? 0, cfg.structures[base.def]?.hp ?? 0), door: config.buildings[base.def]?.door === true };
    });
    const wall = (g: Ctx, { tile, base, look, stage, door }: (typeof walls)[number], dx = 0, dy = 0): void => {
      const x = (tile % d.width) + dx;
      const y = Math.floor(tile / d.width) + dy;
      if (base.wrecked && door) drawFallenDoor(g, x, y, look, runsUp(board, tile));
      else if (base.wrecked) drawRubble(g, x, y, tile, look);
      else if (door) drawDoor(g, x, y, look, tile, stage, base.door?.open === true, runsUp(board, tile), base.door?.locked === true);
      else drawWall(g, x, y, look, tile, stage, runsUp(board, tile));
    };
    const { box } = d;
    const key = [d.shape, scene.lines.map((l) => l.points.length + ':' + l.tile), walls.map((w) => [w.tile, w.base.def, w.base.wrecked, w.stage, w.base.door?.open, w.base.door?.locked])].join();
    this.baked.draw(ctx, key, box.x, box.y, box.w, box.h, 1, (g) => {
      eachDeckTile(d, (t) => drawFloor(g, t % d.width, Math.floor(t / d.width)));
      g.lineCap = 'round';
      for (const line of scene.lines) {
        for (const [color, wide] of [['#3a3f44', 0.17], ['#6a5a45', 0.07]] as const) {
          g.strokeStyle = color;
          g.lineWidth = wide;
          g.beginPath();
          for (let i = 0; i < line.points.length; i += 2) g.lineTo(line.points[i] as number, line.points[i + 1] as number);
          g.stroke();
        }
      }
      for (const w of walls) wall(g, w);
    });
    for (const key of Object.keys(b.crops)) {
      const crop = b.crops[key];
      const def = cfg.day.crops[crop?.def ?? ''];
      if (crop && def) drawCrop(ctx, Number(key) % d.width, Math.floor(Number(key) / d.width), Number(key), crop.sown ? Math.min(1, crop.grown / def.hours) : -1, itemLook(def.item), def.draw > 0 ? homePower(board).lit.has(Number(key)) : null);
    }
    const steps = new Set(b.objects.filter((o) => objectDef(cfg, o).firingStep).map((o) => o.tile));
    for (const o of b.objects) {
      const def = objectDef(cfg, o);
      const { device } = def;
      if (def.onHull) continue;
      drawObject(ctx, o.tile % d.width, Math.floor(o.tile / d.width), o.turned ? def.h : def.w, o.turned ? def.w : def.h, lookOf(o.def), {
        filled: def.rackVolume > 0 ? shelfPlaces(board, b.stock[String(o.tile)], def.rackVolume, SHELF_PLACES.length) : [],
        works: show.working.has(o.id),
        now,
        tray: device && device.outVolume > 0 ? trayVolume(cfg, device, o) / device.outVolume : 0,
        item: o.makes,
        level: def.tankVolume > 0 ? show.level(o.id) : 0,
        ...(def.firingStep ? { joined: sidesIn(steps, o.tile, d.width) } : {}),
      });
    }
    // Goods that lie on the bare floor, and those brought to a site.
    for (const key of Object.keys(b.stock)) {
      const tile = Number(key);
      if (!rackAt(board, tile)) this.heap(board, tile, b.stock[key]);
    }
    // Those on the ground, while the machine drives past.
    for (const key of Object.keys(b.land.heaps)) {
      const tile = tileOfGround(b, key, d.width, d.height);
      if (tile < 0 || d.deck[tile] === 1) continue;
      ctx.save();
      ctx.translate(aheadX, aheadY);
      this.heap(board, tile, b.land.heaps[key]?.goods);
      ctx.restore();
    }
    for (const j of b.jobs) if (j.kind !== 'upgrade') this.heap(board, jobTiles(board, j)[0] ?? j.tile, j.got);
    // Walls that were just struck shake over their picture.
    for (const w of walls) {
      const hit = wallHits.get(w.tile);
      if (!hit || w.base.wrecked) continue;
      const jolt = 0.035 * hit.power * Math.exp(-hit.age * 16) * Math.cos(hit.age * 60);
      wall(ctx, w, hit.dx * jolt, hit.dy * jolt);
    }
    this.bunkers(board);
    land(true, (x, y) => drawRockShadow(ctx, x + aheadX, y + aheadY));
    land(true, (x, y, def, tile) => drawRock(ctx, x + aheadX, y + aheadY, seed(x, y), lookOf(def), leftOf(tile, def)));
    for (const tile of markedTiles(board)) if (tile >= 0) drawPick(ctx, (tile % d.width) + aheadX, Math.floor(tile / d.width) + aheadY);
    // What hangs on the hull goes down with the anchors, and works the faster the more there is under it.
    for (const o of b.objects) {
      const side = objectDef(cfg, o).onHull && outward(board, o.tile);
      if (!side) continue;
      const at = hangsAt(board, o);
      drawDerrick(ctx, at % d.width, Math.floor(at / d.width), side, anchorShare(board), show.strokes(o.id), lookOf(o.def));
    }

    b.otters.forEach((o, i) => {
      const p = otterPicture(session, board, show, o);
      if (!p) return;
      const v = show.otterView(o.id);
      const bob = p.walking ? 0.035 * Math.sin(v.walked * 19) : p.working || p.swapping ? 0.03 * Math.sin(now * 17 + i) : 0;
      const idle = p.idle && { ...p.idle, gesture: gestureOf(p.idle.act), beat: now * 0.45 + i * 0.37 };
      drawOtter(ctx, p.x, p.held ? p.y - 0.38 : p.y, { ...p, asleep: p.lying || idle?.gesture === 'doze', idle, bob, kick: v.kick, hurt: v.hurt, scarf: OTTER_SCARVES[i % OTTER_SCARVES.length] as string, coat: o.coat });
    });
    for (const g of show.ghosts) {
      const left = 1 - g.age / GHOST_SECONDS;
      ctx.globalAlpha = left;
      drawMonster(ctx, g.x, g.y, g.id, g.angle, 0.6 + 0.4 * left, 0, lookOf(cfg.raids.monster));
      ctx.globalAlpha = 1;
    }
    for (const m of b.monsters) {
      const v = monsters.get(m.id);
      if (v && this.visible(v.x, v.y, 1)) drawMonster(ctx, v.x, v.y, m.id, v.angle, 1, this.fx.calmFlash ? v.flash * 0.35 : v.flash, lookOf(m.def));
    }
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      if (!mount) continue;
      const tile = Number(key);
      const { x, y, size } = turretSpot(board, tile);
      if (mount.wrecked) for (const t of turretTiles(board, tile)) drawRubble(ctx, (t % d.width) + 0.12, Math.floor(t / d.width) + 0.1, t * 3 + 7, lookOf(mount.def));
      else {
        const v = show.mountView(tile);
        drawMount(ctx, x, y, size, lookOf(mount.def), Number.isNaN(v.angle) ? 0 : v.angle, v.awake, v.kick);
      }
    }
    fx.drawLit(ctx);
  }

  /** Goods on a tile: a heap for each item. */
  private heap(board: Board, tile: number, goods: Goods | undefined): void {
    if (!goods) return;
    const { d, cfg } = board;
    const items = Object.keys(goods);
    items.forEach((item, i) => {
      const share = Math.min(1, ((goods[item] ?? 0) * (cfg.items[item]?.volume ?? 1)) / cfg.goods.floorVolume);
      const off = items.length > 1 ? 0.2 * Math.cos((i / items.length) * TAU) : 0;
      const up = items.length > 1 ? 0.2 * Math.sin((i / items.length) * TAU) : 0;
      drawGoods(this.ctx, (tile % d.width) + 0.5 + off, Math.floor(tile / d.width) + 0.5 + up, item, share, tile + i);
    });
  }

  /** The dark era: a matte grey that eats the light a few tiles from the machine. */
  private drawFog(board: Board, sx: number, sy: number): void {
    const { fog, foggy, light, canvas, ctx } = this;
    if (fog.width !== light.width || fog.height !== light.height) {
      fog.width = light.width;
      fog.height = light.height;
    }
    foggy.setTransform(1, 0, 0, 1, 0, 0);
    foggy.clearRect(0, 0, fog.width, fog.height);
    this.scaleTo(foggy, fog.width / canvas.width, sx, sy);
    const { x, y, w, h } = board.d.box;
    const far = 60;
    const steps = 12;
    let before = 0;
    for (let i = 0; i < steps; i++) {
      const at = ((i + 1) / steps) ** 1.4 * this.show.gloom;
      const out = 0.4 + ((DARK_REACH - 0.4) * i) / (steps - 1);
      foggy.globalAlpha = (at - before) / Math.max(1e-6, 1 - before);
      before = at;
      foggy.fillStyle = mix([22, 25, 30], [13, 15, 19], i / (steps - 1));
      foggy.beginPath();
      foggy.rect(x - far, y - far, w + 2 * far, h + 2 * far);
      foggy.roundRect(x - out, y - out, w + 2 * out, h + 2 * out, out + 0.6);
      foggy.fill('evenodd');
    }
    foggy.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(fog, 0, 0, canvas.width, canvas.height);
  }

  private drawLight(board: Board, sx: number, sy: number): void {
    const { light, lit, fx } = this;
    const { camera, scene, grid, daylight, gloom, working, now } = this.show;
    const factor = Math.min(1, LIGHT_WIDTH / camera.width);
    const w = Math.max(1, Math.round(camera.width * factor));
    const h = Math.max(1, Math.round(camera.height * factor));
    if (light.width !== w || light.height !== h) {
      light.width = w;
      light.height = h;
    }
    const k = scene.combat;
    lit.setTransform(1, 0, 0, 1, 0, 0);
    lit.globalCompositeOperation = 'source-over';
    lit.globalAlpha = 1;
    // Outside: day, night, or the last light around the machine in the dark era; a fight dims all of it.
    const calm = blend(blend([25, 27, 36], [158, 150, 136], daylight), [92, 86, 78], gloom);
    lit.fillStyle = mix(calm, blend([5, 6, 10], [44, 42, 42], daylight), k);
    lit.fillRect(0, 0, w, h);
    this.scaleTo(lit, factor, sx, sy);
    const { size } = board.b.deck;
    const modules = modulesOf(board.b);
    lit.fillStyle = mix([112, 92, 70], [23, 28, 37], k);
    for (const m of modules) lit.fillRect(m.x, m.y, size, size);
    lit.globalCompositeOperation = 'lighter';

    lit.save();
    lit.beginPath();
    for (const m of modules) lit.rect(m.x, m.y, size, size);
    lit.clip();
    for (const l of scene.lamps) {
      const { warm, cold } = scene.glow(l, fx.calmFlash);
      if (warm > 0) pool(lit, l.warm, l.x, l.y, WARM_REACH, [255, 190, 124], 0.2 * warm * this.show.roomLight);
      if (cold > 0) pool(lit, l.cold, l.x, l.y, COLD_REACH, [98, 124, 156], 0.25 * cold);
    }
    lit.restore();
    for (const g of glows(board, working)) pool(lit, lightRound(grid, g.x, g.y, g.reach, 40, -1, 1), g.x, g.y, g.reach, g.color, g.strength);
    const { heart } = scene;
    const pulse = 1 + 0.08 * Math.sin(now * 2.3);
    pool(lit, null, heart.x, heart.y, 2.6 + 0.9 * k, [255, 132, 44], (0.4 + 0.45 * k) * pulse * this.show.surge);

    // The current throws a faint orange light on the floor beside the lines.
    lit.lineCap = 'round';
    for (const line of scene.lines) {
      const filled = scene.current(line);
      if (filled <= 0) continue;
      const until = Math.max(2, Math.floor((line.points.length / 2) * filled));
      for (const [wide, strength] of [[1.1, 0.07], [0.6, 0.11], [0.28, 0.2]] as const) {
        lit.strokeStyle = `rgba(255,128,40,${strength})`;
        lit.lineWidth = wide;
        lit.beginPath();
        for (let i = 0; i < until; i++) lit.lineTo(line.points[2 * i] as number, line.points[2 * i + 1] as number);
        lit.stroke();
      }
    }

    this.beams = this.searchlights(board);
    for (const s of this.beams) {
      for (const [share, strength] of BEAM_LAYERS) {
        lit.fillStyle = beamFill(lit, s, strength * s.power);
        slice(lit, s.fan, share);
        lit.fill();
      }
      // The light on the turret itself.
      pool(lit, null, s.x, s.y, 0.9, [255, 238, 200], 0.4 * s.power);
    }

    for (const at of this.show.jets) pool(lit, null, at.x, at.y, 5, [255, 140, 50], 0.7);

    for (const f of fx.flashes) {
      const fade = 1 - f.age / f.life;
      const fan = f.shadows ? lightRound(grid, f.x, f.y, f.r, 48, Math.floor(f.y) * grid.width + Math.floor(f.x)) : null;
      pool(lit, fan, f.x, f.y, f.r, f.color, f.strength * fade * fade);
    }
  }

  private beams: Beam[] = [];

  private searchlights(board: Board): Beam[] {
    const { map, d, cfg, b } = board;
    const { off, scene, grid } = this.show;
    const out: Beam[] = [];
    if (!b.leverDown && !b.raid) return out;
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      // A gun that fires at what others see has no searchlight of its own.
      if (!mount || mount.wrecked || cfg.weapons[mount.def]?.fire !== 'line') continue;
      const tile = Number(key);
      if (off.has(tile)) continue;
      const v = this.show.mountView(tile);
      // With the lever up only the guns that are awake have their light on.
      if (!b.leverDown && v.awake <= 0) continue;
      const strike = v.kick > 0.6 && scene.beam(tile, true) < 1 ? 1 : scene.beam(tile, this.fx.calmFlash);
      if (strike <= 0 || Number.isNaN(v.angle)) continue;
      const { x: cx, y: cy, size } = turretSpot(board, tile);
      const aim = v.aim ?? { x: cx + Math.cos(v.angle) * 8, y: cy + Math.sin(v.angle) * 8 };
      const [x, y] = lampPoint(grid, tile, cx, cy, size, aim.x, aim.y);
      const far = Math.hypot(aim.x - x, aim.y - y);
      const angle = v.aim ? Math.atan2(aim.y - y, aim.x - x) : v.angle;
      const half = v.aim ? Math.max(0.17, Math.min(0.55, 1.15 / Math.max(0.5, far))) : 0.2;
      // Opened wide for a near target, the lamp does not reach as far.
      const reach = BEAM_REACH * Math.min(1, Math.sqrt(0.2 / half));
      out.push({
        x,
        y,
        angle,
        reach,
        fan: lightFan(grid, x, y, angle - half, angle + half, reach, 60, tile),
        power: strike * (v.aim ? 1 : 0.42),
      });
    }
    return out;
  }

  private shine(session: Session, board: Board): void {
    const { ctx, fx } = this;
    const { scene, now, working, off, monsters } = this.show;
    const { b, map, d, cfg } = board;
    // Beams hang in the dusty air.
    for (const s of this.beams) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = beamFill(ctx, s, 0.075 * s.power);
      slice(ctx, s.fan, 1);
      ctx.fill();
      ctx.fillStyle = beamFill(ctx, s, 0.06 * s.power);
      slice(ctx, s.fan, 0.5);
      ctx.fill();
      ctx.fillStyle = '#fff3d6';
      for (let i = 0; i < 9; i++) {
        // Dust motes drifting through the beam.
        const at = 0.8 + ((i * 1.37 + now * 0.11) % 1) * s.reach * 0.64;
        const side = Math.sin(now * 0.5 + i * 2.4) * 0.13;
        ctx.globalAlpha = 0.28 * s.power * (1 - at / s.reach);
        const mx = s.x + Math.cos(s.angle + side) * at;
        const my = s.y + Math.sin(s.angle + side) * at;
        ctx.fillRect(mx, my, 0.045, 0.045);
      }
    }
    ctx.globalAlpha = 1;

    // Things with a light of their own, in any light around them.
    for (const g of glows(board, working)) pool(ctx, null, g.x, g.y, g.reach * 0.6, g.color, g.strength * 0.7);

    // The heart burns, unless it has stopped.
    const { heart } = scene;
    const k = scene.combat;
    const pulse = 1 + 0.06 * Math.sin(now * 2.3) + 0.03 * Math.sin(now * 7.1);
    const core = ctx.createRadialGradient(heart.x, heart.y, 0, heart.x, heart.y, 0.78 * pulse);
    core.addColorStop(0, `rgba(255,236,190,${0.75 + 0.25 * k})`);
    core.addColorStop(0.35, `rgba(255,150,50,${0.6 + 0.3 * k})`);
    core.addColorStop(1, 'rgba(255,90,10,0)');
    ctx.globalAlpha = this.show.burning;
    ctx.fillStyle = core;
    disc(ctx, heart.x, heart.y, 0.8 * pulse);
    ctx.fill();
    ctx.globalAlpha = 1;

    this.drawCurrent();

    // Lamps of the turrets.
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      if (!mount || mount.wrecked) continue;
      const tile = Number(key);
      const awake = scene.awake(tile);
      if (awake <= 0) continue;
      const dark = off.has(tile);
      const v = this.show.mountView(tile);
      const { x, y } = turretSpot(board, tile);
      // One that only waits for a target is dark.
      ctx.globalAlpha = awake * (dark ? 0.9 : 0.12 + 0.78 * v.busy);
      ctx.fillStyle = dark ? '#ff2a1c' : '#ff9a2e';
      disc(ctx, x - Math.cos(v.angle) * 0.16, y - Math.sin(v.angle) * 0.16, dark ? 0.13 : 0.085);
      ctx.fill();
      if (dark) pool(ctx, null, x - Math.cos(v.angle) * 0.16, y - Math.sin(v.angle) * 0.16, 0.42, [255, 42, 28], 0.6);
      ctx.globalAlpha = 1;
      if (v.burns > 0) drawJet(ctx, x, y, v.angle, now, cfg.weapons[mount.def]?.heatRange ?? 0);
    }

    // What fire has heated glows, from orange to yellow, over the ground's own temperature first at a fifth of the most.
    for (const m of b.monsters) {
      const v = this.show.monsters.get(m.id);
      const glow = v ? (v.heat - 0.2) / 0.8 : 0;
      if (v && glow > 0 && this.visible(v.x, v.y, 1)) pool(ctx, null, v.x, v.y, 0.75, [255, 120 + 115 * glow, 20 + 90 * glow * glow], 0.35 + 0.45 * glow);
    }

    // Outside the light a monster is only the glint of its eyes.
    for (const m of b.monsters) {
      const v = monsters.get(m.id);
      if (!v || v.blink < 0 || !this.visible(v.x, v.y, 1)) continue;
      ctx.fillStyle = lookOf(m.def).accent;
      for (const [x, y] of eyesOf(m.id, v.x, v.y, v.angle, 1)) {
        ctx.globalAlpha = 0.9;
        disc(ctx, x, y, 0.036);
        ctx.fill();
        ctx.globalAlpha = 0.16;
        disc(ctx, x, y, 0.1);
        ctx.fill();
      }
    }
    fx.drawShining(ctx);
    this.drawShells(session);
  }

  private drawCurrent(): void {
    const { ctx } = this;
    const { scene, off, now } = this.show;
    ctx.lineCap = 'butt';
    for (const line of scene.lines) {
      // Hardly anything reaches a turret that is off.
      const bright = off.has(line.tile) ? 0.4 : 1;
      const filled = scene.current(line);
      if (filled <= 0) continue;
      const count = line.points.length / 2;
      const until = (count - 1) * filled;
      for (let i = 1; i <= until; i++) {
        if (line.hidden[i] === 1) continue;
        const x0 = line.points[2 * i - 2] as number;
        const y0 = line.points[2 * i - 1] as number;
        const x1 = line.points[2 * i] as number;
        const y1 = line.points[2 * i + 1] as number;
        // Bright beads run outward along the line.
        const bead = Math.max(0, Math.cos((i / 9 - now * 1.5 * bright) * TAU)) ** 6;
        const front = until - i < 2.5 && filled < 1 ? 1 : 0;
        ctx.strokeStyle = '#ff7a1a';
        ctx.globalAlpha = (0.3 + 0.3 * bead + 0.4 * front) * bright;
        ctx.lineWidth = 0.17;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.strokeStyle = '#ffc27a';
        ctx.globalAlpha = (0.45 + 0.55 * Math.max(bead, front)) * bright;
        ctx.lineWidth = 0.055;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawShells(session: Session): void {
    const { ctx } = this;
    const tick = session.world.clock.tick;
    for (const s of this.show.shells) {
      const k = Math.min(1, (tick - s.start) / Math.max(1, s.land - s.start));
      // The landing mark closes in on the 3 x 3 tiles the shell will hit.
      const r = 1.5 + (1 - k) * 0.9;
      ctx.strokeStyle = '#ff7a2e';
      ctx.globalAlpha = 0.35 + 0.5 * k;
      ctx.lineWidth = 0.07;
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        ctx.beginPath();
        ctx.moveTo(s.x + cx * r, s.y + cy * (r - 0.55));
        ctx.lineTo(s.x + cx * r, s.y + cy * r);
        ctx.lineTo(s.x + cx * (r - 0.55), s.y + cy * r);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.12 + 0.12 * k;
      ctx.fillStyle = '#ff7a2e';
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      const height = Math.sin(k * Math.PI);
      const x = s.x0 + (s.x - s.x0) * k;
      const y = s.y0 + (s.y - s.y0) * k - height * 1.6;
      const back = Math.max(0, k - 0.09);
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#ffb35c';
      ctx.lineWidth = 0.07 + height * 0.06;
      ctx.beginPath();
      ctx.moveTo(s.x0 + (s.x - s.x0) * back, s.y0 + (s.y - s.y0) * back - Math.sin(back * Math.PI) * 1.6);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff0cc';
      disc(ctx, x, y, 0.09 + height * 0.07);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

/** What each happening looks like from above. */
function plainCues(fx: Effects): Cues {
  return {
    clear: () => fx.clear(),
    leverPulled(down, heart) {
      if (!down) return;
      fx.shake(0.42);
      fx.bigFlash(heart.x, heart.y, 6, 0.9, 0.7, [255, 140, 50]);
    },
    shot: (from, to, byHand, hit) => fx.gunfire(from.x, from.y, to.x, to.y, byHand ? 0.55 : 0.68, !byHand, hit),
    shellFired(from) {
      fx.bigFlash(from.x, from.y, 3, 0.7, 0.16);
      fx.dust(from.x, from.y, 7, 0.4, 1.8, 0.5, '#a9a49b');
      fx.shake(0.12);
    },
    shellLanded: (at) => fx.explosion(at.x, at.y, 1.5),
    monsterDied(_id, def, at, angle) {
      const look = lookOf(def);
      fx.death(at.x, at.y, angle, [look.face, look.dark, '#5f564e', look.light]);
    },
    wallStruck(at, dx, dy, crowd) {
      const back = Math.atan2(-dy, -dx);
      fx.spray(at.x, at.y, back, 2.4, Math.round(2 + crowd * 2), 4 + crowd);
      fx.dust(at.x, at.y, Math.round(crowd), 0.2 + crowd * 0.06, 0.8, 0.35);
      if (Math.random() < 0.5) fx.break(at.x, at.y, Math.round(crowd), 0.05, 2, ['#aeb9c1', '#59646d'], 0, back, 2);
    },
    wrecked: (at) => fx.collapse(at.x, at.y),
    otterFell: (at) => fx.dust(at.x, at.y, 5, 0.4, 1, 0.5),
    built: (at) => fx.dust(at.x, at.y, 4, 0.35, 0.9, 0.4),
    digs: (at, from) => fx.dust(at.x + (from.x - at.x) * 0.5, at.y + (from.y - at.y) * 0.5, 1, 0.25, 0.7, 0.3, '#8c8272'),
    crushed(at) {
      fx.dust(at.x, at.y, 10, 0.6, 1.4, 0.6, '#8c8272');
      fx.break(at.x, at.y, 8, 0.12, 2.6, ['#7f786d', '#5f594f']);
    },
    dugOut(at, item) {
      fx.dust(at.x, at.y, 8, 0.5, 1.1, 0.5, '#8c8272');
      fx.break(at.x, at.y, 6, 0.1, 2.2, ['#7f786d', itemLook(item).face]);
    },
    worked: (at, from) => fx.spray(at.x + (from.x - at.x) * 0.4, at.y + (from.y - at.y) * 0.4, Math.random() * TAU, 3, 2, 2.4),
    made(at) {
      fx.dust(at.x, at.y, 3, 0.3, 0.9, 0.4, '#8b8398');
      fx.break(at.x, at.y, 2, 0.06, 1.6, ['#4a4f6b', '#8c8272']);
    },
    woke: (at) => fx.spray(at.x, at.y, 0, TAU, 5, 3),
    drivesOff: () => fx.shake(0.35),
    anchored(feet) {
      fx.shake(0.4);
      for (const at of feet) fx.dust(at.x, at.y, 9, 0.6, 1.6, 0.6);
    },
  };
}

interface Glow {
  x: number;
  y: number;
  reach: number;
  color: Rgb;
  strength: number;
}

/** The devices that shine while they work. */
function glows(board: Board, working: ReadonlySet<number>): Glow[] {
  const { b, d, cfg } = board;
  return b.objects.flatMap((o) => {
    const { glow } = lookOf(o.def);
    if (!glow || !working.has(o.id)) return [];
    const def = objectDef(cfg, o);
    const [w, h] = o.turned ? [def.h, def.w] : [def.w, def.h];
    return [{ x: (o.tile % d.width) + w / 2, y: Math.floor(o.tile / d.width) + h / 2, ...glow }];
  });
}

interface Beam {
  x: number;
  y: number;
  angle: number;
  reach: number;
  fan: Float32Array;
  power: number;
}

type Rgb = readonly [number, number, number];

function blend(a: Rgb, b: Rgb, k: number): Rgb {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function mix(a: Rgb, b: Rgb, k: number): string {
  const at = (i: 0 | 1 | 2): number => Math.round(a[i] + (b[i] - a[i]) * k);
  return `rgb(${at(0)},${at(1)},${at(2)})`;
}

/** A soft round pool of light, cut to the outline its lamp can reach. */
function pool(ctx: Ctx, outline: Float32Array | null, x: number, y: number, r: number, [cr, cg, cb]: Rgb, strength: number): void {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
  const a = Math.min(1, strength);
  fill.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`);
  fill.addColorStop(0.35, `rgba(${cr},${cg},${cb},${a * 0.62})`);
  fill.addColorStop(0.7, `rgba(${cr},${cg},${cb},${a * 0.2})`);
  fill.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = fill;
  if (outline) polygon(ctx, outline as unknown as number[]);
  else disc(ctx, x, y, r);
  ctx.fill();
}

function beamFill(ctx: Ctx, s: Beam, strength: number): CanvasGradient {
  const fill = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.reach);
  const a = Math.min(1, strength);
  fill.addColorStop(0, `rgba(255,240,205,${a})`);
  fill.addColorStop(0.45, `rgba(255,236,196,${a * 0.72})`);
  fill.addColorStop(0.8, `rgba(250,226,184,${a * 0.28})`);
  fill.addColorStop(1, 'rgba(250,226,184,0)');
  return fill;
}

/** The middle `share` of a fan. */
function slice(ctx: Ctx, fan: Float32Array, share: number): void {
  const rays = fan.length / 2 - 1;
  const skip = Math.round(((1 - share) / 2) * rays);
  ctx.beginPath();
  ctx.moveTo(fan[0] as number, fan[1] as number);
  for (let i = 1 + skip; i <= rays - skip; i++) ctx.lineTo(fan[2 * i] as number, fan[2 * i + 1] as number);
  ctx.closePath();
}
