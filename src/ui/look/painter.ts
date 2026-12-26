/**
 * The look of the game: a three.js picture from a camera that leans back a little. It draws the same state as the plain
 * painter and never changes it. Everything that moves is stamped into batches (world.ts), what is built is made again
 * only when the map changes (deck.ts, lightmap.ts), light comes from lights.ts, and what happens in a fight from fx.ts.
 */
import { mountAt } from '../../sim/battle/mounts';
import { turretSpot } from '../parts';
import * as THREE from 'three';
import type { Board } from '../../sim/battle/battle';
import { objectDef } from '../../sim/battle/derive';
import { homePower } from '../../sim/battle/devices';
import { standLeft } from '../../sim/battle/era';
import { monsterAt, ON_BODY } from '../aim';
import type { Ctx } from '../art';
import { lookOf } from '../looks';
import type { Cues, Painter, PainterCounts, PainterOptions, Portrayed, Quality, Seen } from '../painter';
import type { Session, Spot } from '../session';
import { anchorShare, turn, type Show } from '../show';
import type { Signs } from '../signs';
import { Beams } from './beams';
import { Deck, HEAD, HEADLAMPS, leading, TAIL, type DeckPlan, type Headlamp } from './deck';
import { GROUND_Y, MONSTER_MIDDLE, POD, RUBBLE_H, TILT, WALL_H } from './dims';
import { Flow } from './flow';
import { LookFx } from './fx';
import { unpacking } from './gl/baked';
import { PixelBudget } from './gl/budget';
import { CardClock } from './gl/clock';
import { makeLean } from './gl/lean';
import { MAX_HULL, shared, style } from './gl/lit';
import { dropMaterials, materials } from './gl/materials';
import { Post } from './gl/post';
import { makeRelief } from './gl/relief';
import { Still } from './gl/still';
import { Uploads } from './gl/uploads';
import { Gaze, type Pace } from './gaze';
import { Ground } from './ground';
import { hullOf, leaves, makeHull, rectsOf, type Hull, type Rect } from './hull';
import { kitOf } from './kit';
import { heartOf, LAMP_AT } from './kit/things';
import { LightMaps, rooms, type LightPlan } from './lightmap';
import { LightRig } from './lights';
import { lerp, smoothstep } from './noise';
import { pick } from './pick';
import { hullLift, LANDS, Pods } from './pods';
import { portraits } from './portraits';
import { Ruts } from './ruts';
import { heartShare, scheme } from './scheme';
import { GroundSigns } from './groundsigns';
import { GRAPHITE, GUN_EDGE, HEART, KEEP, LAMPS, SHARD, SUN_DIR, SWING, shadeAt, tierAt, type LampDef } from './tiers';
import { World } from './world';

/** Pixels of the 3D picture at most: a picture this soft gains nothing beyond. [Claude, for testing] */
const PIXELS: Record<Quality, number> = { high: 2_100_000, low: 1_100_000, light: 650_000 };
const EYE = 80;
/** Milliseconds of a picture for the light of the rooms, while a new wall changes it. */
const BAKE_MS = 2.5;

const { head: HEADS, keep: KEPT } = scheme.light;
const head: LampDef = { ...HEADS.night, color: HEADS.night.color.clone() };

export class LookPainter implements Painter {
  readonly kind = 'look';
  readonly marks: Ctx;
  readonly cues: Cues;

  private readonly glCanvas = document.createElement('canvas');
  private readonly markCanvas = document.createElement('canvas');
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
  private readonly half = { x: 1, y: 1 };
  private readonly ground: Ground;
  private readonly deck: Deck;
  private readonly maps = new LightMaps();
  private readonly pods: Pods;
  private readonly ruts: Ruts;
  private readonly world: World;
  private readonly rig: LightRig;
  private readonly beams: Beams;
  private readonly signs: GroundSigns;
  private readonly fx: LookFx;
  private readonly post: Post;
  private readonly flow = new Flow();
  private readonly still = new Still();
  private readonly card: CardClock;
  private relief: THREE.WebGLRenderTarget | null = null;
  private readonly uploads = new Uploads(shared);
  private readonly budget: PixelBudget | null;
  private rock: THREE.WebGLRenderTarget | null = null;
  private calm = false;
  private board: Board | null = null;
  private mapRev = -1;
  private objectsRev = -1;
  private tier = 0;
  private zones: { warm: number; cold: number }[] = [];
  private readonly frame = { calls: 0, triangles: 0 };

  /** Throws when the browser has no WebGL2. */
  constructor(
    host: HTMLElement,
    private readonly show: Show,
    readonly quality: Quality,
    /** The graphics card has dropped the picture. */
    lost: () => void,
    /** For the tests alone (main.ts): all is worked out as always, but the graphics card draws nothing. */
    public blind = false,
  ) {
    const marks = this.markCanvas.getContext('2d');
    const gl = this.glCanvas.getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: 'high-performance' });
    if (!marks || !gl) throw new Error('No WebGL2');
    this.marks = marks;
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas: this.glCanvas, context: gl, antialias: false, depth: false, stencil: false }));
    this.card = new CardClock(gl);
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = false;
    renderer.setClearColor(0x000000, 1);
    this.glCanvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (!this.gone) lost();
    });
    const lean = (style.lean = quality === 'light');
    // Asking after every shader whether it is well makes a slow computer wait; the tests ask with the other pictures.
    renderer.debug.checkShaderErrors = !lean;
    if (blind) unpacking.wait = new Promise((done) => (this.unpack = done));
    const { scene } = this;
    this.camera.up.set(0, 0, -1);
    const mats = materials();
    this.ground = new Ground(scene, mats.ground, lean);
    this.deck = new Deck(scene);
    this.pods = new Pods(scene);
    this.ruts = new Ruts(scene);
    this.world = new World(scene);
    this.rig = new LightRig(scene, quality, renderer);
    this.beams = new Beams(scene, quality);
    this.signs = new GroundSigns(scene);
    this.fx = new LookFx(scene, renderer, quality, (x, y) => (this.board ? this.world.floorAt(this.board, x, y, 0) : 0), () => show.now);
    this.cues = this.fx.cues;
    this.budget = lean ? new PixelBudget() : null;
    this.post = new Post(renderer, scene, this.camera, quality === 'high' ? 10 : 6, lean);
    if (!blind) this.carve();
    host.append(this.glCanvas, this.markCanvas);
    show.camera.lean(TILT);
  }

  private unpack = (): void => {};
  /** Makes the ground's relief, which takes the graphics card a moment, and lets the baked pictures come. */
  private carve(): void {
    this.unpack();
    if (style.lean) {
      const { relief, rock } = makeLean(this.renderer, 512);
      this.relief = relief;
      shared.uRock.value = (this.rock = rock).texture;
      this.ruts.behind();
    } else this.relief = makeRelief(this.renderer, this.quality === 'high' ? 1024 : 512);
    shared.uRelief.value = this.relief.texture;
  }

  options(o: PainterOptions): void {
    this.calm = o.calmFlash;
    this.fx.calm = o.calmFlash;
    this.fx.noShake = o.noShake;
    this.world.joinSteps = o.joinSteps;
  }

  private size = { w: 0, h: 0 };
  resize(width: number, height: number): void {
    if (this.size.w === width && this.size.h === height) return;
    this.size = { w: width, h: height };
    this.markCanvas.width = width;
    this.markCanvas.height = height;
    this.pixels();
  }

  paced(seconds: number, script: number): void {
    // It is asked after the picture was drawn, and a new size empties the canvas: the next picture takes it right before it is drawn.
    // A picture that was not drawn says nothing about the card.
    if (!this.resting && this.budget?.frame(seconds, script)) this.sized = false;
  }

  private sized = false;
  /** Gives the 3D picture its size; the page stretches it over the window. */
  private pixels(): void {
    this.sized = !this.blind;
    if (this.blind) return;
    const { w: width, h: height } = this.size;
    const most = PIXELS[this.quality] * (this.budget?.share ?? 1);
    const k = Math.min(1, Math.sqrt(most / Math.max(1, width * height)));
    const w = Math.max(16, Math.round(width * k));
    const h = Math.max(16, Math.round(height * k));
    this.renderer.setSize(w, h, false);
    this.still.forget();
    this.post.resize(w, h, this.quality === 'high');
  }

  settle(session: Session): void {
    this.fx.clear();
    this.post.forget();
    this.flow.forget();
    this.world.settle();
    this.maps.dispose();
    this.lights = null;
    this.shape = '';
    this.mapRev = -1;
    this.board = session.board();
    this.anchor = anchorShare(this.board);
    this.going = this.board.b.travel.phase === 'moving' ? 1 : 0;
    this.pods.swivel(this.board.b.travel.course, Infinity);
    this.ruts.forget();
  }

  // ---- the picture

  draw(session: Session, signs: Signs, real: number): void {
    const board = session.board();
    this.board = board;
    const { show } = this;
    const { deck } = board.b;
    const tick = session.tickNow;
    const { camera: look } = show;
    const changed = this.mapRev !== board.d.mapRev || this.objectsRev !== board.d.objectsRev || this.tier !== board.b.tier;
    if (changed) this.rebuild(board);
    // Where pictures are slow anyway, one more slow one is better than old light for a second.
    const slow = real > 1 / 20;
    // The picture in which a wall falls has enough to do: the new deck and its light begin with the next one.
    if (slow || !changed) {
      this.goOn(slow);
      this.maps.go(slow ? Infinity : BAKE_MS);
    }
    const dt = session.paused ? 0 : real;
    this.fx.rush = session.speed;
    this.fx.update(board, show, dt);
    const tier = tierAt(show.daylight, show.gloom, scheme.light.tiers);
    this.aim(dt === 0 ? [0, 0] : this.fx.shakeOffset());
    look.width = this.size.w;
    look.height = this.size.h;

    const anchor = anchorShare(board);
    const lift = hullLift(anchor);
    if (this.anchor < LANDS && anchor >= LANDS) this.fx.land(this.pods.feet);
    this.anchor = anchor;
    const half = { x: this.half.x, y: this.half.y / look.flat };
    const view = { x0: look.x - half.x, x1: look.x + half.x, y0: look.y - half.y - 0.5, y1: look.y + half.y + 0.5 };
    const now = show.now;

    // Light: asked for by everything that shines, then written down.
    const { rig, deck: base } = this;
    const rest = this.flow.rests(show, board.b.raid !== null);
    rig.begin();
    this.searchlights(board, dt, session.speed, tier.beam);
    this.headlights(board, tier.beam);
    this.deviceLight(board, now, tier.sun.r);
    this.fx.light(rig, show, tick);
    this.world.outside.lamps(rig, show.daylight);
    const lamps = show.scene.lamps;
    this.zones = Array.from({ length: 8 }, () => ({ warm: 0, cold: 0 }));
    const of = new Array<number>(8).fill(0);
    lamps.forEach((l, i) => {
      const z = Math.min(7, Math.floor((i / Math.max(1, lamps.length)) * 8));
      const g = show.scene.glow(l, this.calm);
      const at = this.zones[z] as { warm: number; cold: number };
      at.warm += g.warm;
      at.cold += g.cold;
      of[z] = (of[z] as number) + 1;
    });
    this.zones.forEach((z, i) => {
      z.warm /= of[i] || 1;
      z.cold /= of[i] || 1;
    });
    const { combat } = show.scene;
    const { share: home, cooled } = homePower(board);
    this.home += (home - this.home) * Math.min(1, real * 3);
    const heart = lerp(HEART.glowRun, HEART.glowCombat, combat) * heartShare(deck.size).light * show.surge;
    rig.apply(tier, look, half, this.zones, combat > 0.5 ? 1 : this.home, heart, now, show.ground, rest);
    rig.strips.forEach((c, i) => (base.chan[i] as THREE.Vector3).set(c.r, c.g, c.b));
    // Only the lenses that look ahead burn.
    const burning = new Set(leading(board.b.travel.course, base.headlamps).map((l) => l.lamp));
    for (let i = 0; i < HEADLAMPS; i++) (base.chan[HEAD + i] as THREE.Vector3).setScalar(burning.has(base.headlamps[i] as Headlamp) ? this.headLevel : 0);
    (base.chan[TAIL] as THREE.Vector3).setScalar(board.b.travel.phase === 'moving' ? 1 : 0.12);

    shared.uEat.value = show.gloom;
    shared.uEatThrough.value = HEADS.through;
    shared.uEatBand.value.set(...scheme.light.eat);
    shared.uEatCol.value.setFromColor(GRAPHITE.deep);
    shared.uEatPale.value.setFromColor(GRAPHITE.pale);
    shared.uReliefK.value.set(show.ground.x, show.ground.y, 1, 0.9);
    const day = show.daylight * (1 - show.gloom);
    const shade = shadeAt(combat);
    shared.uShade.value = shade;
    const keep = KEPT.light * combat * (1 - day * shade);
    shared.uKeepDir.value.copy(KEEP.dir);
    shared.uKeepCol.value.set(KEPT.color.r * keep, KEPT.color.g * keep, KEPT.color.b * keep, KEPT.floor);
    const rim = GUN_EDGE.light * (1 - day);
    shared.uEdge.value.set(GUN_EDGE.color.r * rim, GUN_EDGE.color.g * rim, GUN_EDGE.color.b * rim);
    const edge = lerp(SHARD.edgeNight, SHARD.edgeDay, day);
    shared.uShard.value.set(lerp(SHARD.night, SHARD.day, day), SHARD.edge.r * edge, SHARD.edge.g * edge, SHARD.edge.b * edge);
    this.gaze.update(dt, show.gloom > 0.9, this.pace(board, session.speed, dt), this.hull.box, this.calm);

    this.world.draw(session, board, show, view, lift, { eyes: tier.eyes, combat, home: this.home, cooled, calm: this.calm, dying: this.fx.dying, lamps: this.lamps });
    for (const at of this.world.walls.settled) this.fx.settled(at);
    base.current(show.scene, (tile) => {
      const v = show.mountView(tile);
      return { much: v.slack > 0 ? -v.slack : v.busy, awake: v.awake };
    });
    const { course, phase } = board.b.travel;
    if (phase !== 'anchored') this.pods.swivel(course, show.dt);
    this.pods.roll(show.passed);
    this.pods.update(anchor, now);
    this.ruts.update(this.pods.pods, show.ground, course, lift);
    this.ground.update(show.ground, look, half, lift);
    this.beams.update(tier.beam, show.ground);
    this.signs.update(board, show, signs, now, tick);
    // The heart is in the light map; what floats around it needs it as a lamp.
    const { eye } = heartOf(board.b.tier);
    rig.glowOnly(show.scene.heart.x + eye, 1, show.scene.heart.y, 3.2, HEART.color, 1.6 * heart);
    this.fx.draw(show, tick, tier, view, lift, { exhausts: base.exhausts, pods: this.pods.pods, heart: show.scene.heart, burning: show.burning, eye, aboard: this.world.aboard, airs: this.world.airs }, rig);

    if (!this.blind) this.render(tier, session, real, now, course);
    this.marks.setTransform(1, 0, 0, 1, 0, 0);
    this.marks.globalCompositeOperation = 'source-over';
    this.marks.globalAlpha = 1;
    this.marks.clearRect(0, 0, this.size.w, this.size.h);
  }

  /** The picture itself: all that the graphics card does. */
  private render(tier: ReturnType<typeof tierAt>, session: Session, real: number, now: number, course: { dx: number; dy: number }): void {
    if (!this.relief) this.carve();
    if (!this.sized) this.pixels();
    this.renderer.info.reset();
    this.post.shimmer.set(this.fx.flames.heat, now % 1000);
    const clouds = this.fx.clouds();
    const fresh = this.flow.share(session.speed, session.paused, real, this.calm);
    if (session.paused && fresh >= 1 && this.readied > this.rig.sets) {
      // In a pause a picture that would come out as the last one did is not drawn again: the page still shows that one.
      const { exposure, bloom, ao, vignette, floor } = tier;
      const { x, y } = this.post.shimmer;
      if (this.still.same(clouds ? [this.scene, clouds] : [this.scene], this.camera, shared, [exposure, bloom, ao, vignette, ...floor, x, y])) {
        this.resting = true;
        return;
      }
      // It may be the last one for long: its shadows have to be those of now.
      this.rig.shadowsNow();
    } else this.still.forget();
    this.resting = false;
    this.card.before();
    this.uploads.look();
    if (fresh < 1) this.outline(tier.sun.r > 0.01, course, real);
    this.post.render(tier, clouds, fresh, this.flow.went);
    this.card.after();
    this.uploads.teach(this.renderer);
    this.frame.calls = this.renderer.info.render.calls;
    this.frame.triangles = this.renderer.info.render.triangles;
    this.prepare();
  }

  /**
   * Tells the last pass of a fast game where the machine is in the picture while it goes another way than the ground, and
   * how it is blurred. What it casts over the ground goes along with it and counts as close to it: its shadow, and the
   * light of its headlights on the way ahead.
   */
  private outline(shadow: boolean, { dx, dy }: { dx: number; dy: number }, real: number): void {
    const { flow, post, show } = this;
    const { on, around, body } = post;
    const blur = flow.blur(show.slid, real, this.calm);
    post.blurs.set(blur.x, 0, blur.y);
    post.parts = flow.went.x !== 0 || flow.went.y !== 0 ? this.rects.length : 0;
    if (post.parts === 0) return;
    const put = (to: THREE.Vector4, x0: number, y0: number, x1: number, y1: number): void => {
      _p.set(x0, GROUND_Y, y1).project(this.camera);
      to.set((_p.x + 1) / 2, (_p.y + 1) / 2, 0, 0);
      _p.set(x1, WALL_H, y0).project(this.camera);
      to.z = (_p.x + 1) / 2;
      to.w = (_p.y + 1) / 2;
    };
    const falls = shadow ? (WALL_H - GROUND_Y) / SUN_DIR.y : 0;
    const by = POD.side + 0.3;
    const lit = this.headLevel > 0.01 ? head.range : 0;
    const past = (d: number, more = 0): number => Math.max(by, d * lit, more);
    this.rects.forEach(({ x, y, w, h }, i) => {
      put(on[i] as THREE.Vector4, x, y, x + w, y + h);
      put(body[i] as THREE.Vector4, x - POD.side, y - POD.side, x + w + POD.side, y + h + POD.side);
      put(around[i] as THREE.Vector4, x - past(-dx), y - past(-dy), x + w + past(dx, -SUN_DIR.x * falls + 0.1), y + h + past(dy, -SUN_DIR.z * falls + 0.1));
    });
  }

  /** The last picture was not drawn: it would have come out as the one before. */
  private resting = false;
  private drawn = 0;
  private readied = 0;
  /**
   * A shader is built for the lamps that are on. So that the first lever and the first blast do not make the picture
   * stop, the first pictures (behind the title) build them for every set of lamps, one set at a time, and at last those
   * of the clouds.
   */
  private prepare(): void {
    if (this.readied > this.rig.sets || this.drawn++ % 4 !== 3) return;
    const set = this.readied;
    if (set < this.rig.sets) this.rig.withSet(set, () => this.post.prepare());
    else if (!this.fx.prepare((scene) => this.post.prepare(scene))) return;
    this.readied++;
  }

  private home = 1;
  private anchor = 1;
  private hull: Hull = makeHull(1, [{ x: 0, y: 0, closed: true }]);

  private rebuild(board: Board): void {
    const { b, d, map, cfg, config } = board;
    const hull = (this.hull = hullOf(board));
    this.mapRev = d.mapRev;
    this.objectsRev = d.objectsRev;
    this.tier = b.tier;
    const { box } = hull;
    // As it is now: the deck and its light are worked out over several pictures, and the walls may go on breaking.
    const walls = Array.from({ length: box.w * box.h }, (_, i) => {
      const [x, y] = [box.x + (i % box.w), box.y + Math.floor(i / box.w)];
      const base = hull.has(x, y) ? map.base[String(y * d.width + x)] : undefined;
      if (!base) return null;
      return base.wrecked ? 'wreck' : config.buildings[base.def]?.door === true ? 'door' : 'wall';
    });
    const wall = (x: number, y: number): 'wall' | 'door' | 'wreck' | null => (hull.has(x, y) ? (walls[(y - box.y) * box.w + x - box.x] ?? null) : null);
    this.show.scene.refresh(board, this.show.grid);
    const things = b.objects.map((o) => {
      const def = objectDef(cfg, o);
      return { def: o.def, x: o.tile % d.width, y: Math.floor(o.tile / d.width), w: o.turned ? def.h : def.w, h: o.turned ? def.w : def.h };
    });
    // Light is stopped by what stands, an open door included: the leaf slides, the room stays its own.
    const blocks = new Uint8Array(d.width * d.height);
    for (const key of Object.keys(map.base)) if (map.base[key]?.wrecked === false) blocks[Number(key)] = 1;
    const heart = b.objects.find((o) => !objectDef(cfg, o).movable);
    const at = this.show.scene.heart;
    const { pillars } = heartOf(b.tier);
    const place = {
      hull,
      grid: { width: d.width, height: d.height, blocks },
      structure: (x: number, y: number) => {
        const w = wall(x, y);
        return w === null ? null : w === 'wreck' ? 'wreck' : 'stands';
      },
    } as const;
    const share = rooms(place);
    const deck: DeckPlan = { hull, wall, scene: this.show.scene, things, room: (x, y) => share[(y - box.y) * box.w + x - box.x] ?? 0 };
    const next = () => ({
      ...place,
      rooms: share,
      strips: this.deck.strips,
      edge: this.deck.edge,
      heart: at,
      pillars: heart ? [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: at.x + sx * pillars.at, z: at.y + sz * pillars.at, half: pillars.half }))) : [],
    });
    const shape = JSON.stringify([hull.parts, b.tier]);
    // A deck of another shape is there at once. Otherwise the one under way is brought to its end first, and of those that wait only the newest counts.
    this.waiting = { deck, lights: next };
    if (shape !== this.shape) {
      this.lights = null;
      this.goOn(true);
    }
    this.shape = shape;
    this.pods.layout(hull);
    const rects = (this.rects = rectsOf(hull, MAX_HULL));
    shared.uHullN.value = rects.length;
    rects.forEach((r, i) => {
      (shared.uHull.value[i] as THREE.Vector4).set(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2);
    });
  }

  private rects: readonly Rect[] = [];
  private shape = '';
  /** The plan of the light, wanted as soon as the deck under way is ready: that one knows where the lamps are. */
  private lights: (() => LightPlan) | null = null;
  private waiting: { deck: DeckPlan; lights: () => LightPlan } | null = null;
  /** Goes on with the deck under way, by one part, or to the end of all that wait. */
  private goOn(all: boolean): void {
    do {
      if (!this.lights) {
        if (!this.waiting) return;
        this.deck.start(this.waiting.deck);
        this.lights = this.waiting.lights;
        this.waiting = null;
      }
      if (!this.deck.go()) continue;
      this.maps.bake(this.lights());
      this.lights = null;
    } while (all);
  }

  private aim([dx, dy]: readonly [number, number]): void {
    const { camera, half } = this;
    const look = this.show.camera;
    const hy = look.view / 2;
    const hx = (hy * this.size.w) / Math.max(1, this.size.h);
    if (half.x !== hx || half.y !== hy) {
      half.x = hx;
      half.y = hy;
      Object.assign(camera, { left: -hx, right: hx, top: hy, bottom: -hy });
      camera.updateProjectionMatrix();
    }
    const x = look.x + dx;
    const y = look.y + dy;
    camera.position.set(x, look.flat * EYE, y + look.lift * EYE);
    camera.lookAt(x, 0, y);
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    shared.uCamRight.value.set(e[0] as number, e[1] as number, e[2] as number);
    shared.uCamUp.value.set(e[4] as number, e[5] as number, e[6] as number);
    shared.uCamFwd.value.set(-(e[8] as number), -(e[9] as number), -(e[10] as number));
    shared.uPx.value = this.renderer.domElement.height / look.view;
  }

  /**
   * Where each searchlight looks. The gun snaps to its next target; its lamp swings after it and stays lit on the way:
   * light that jumps from one monster to the next would flicker over the whole crowd.
   */
  private readonly lamps = new Map<number, { angle: number; reach: number; level: number; power: number; out: number }>();

  private searchlights(board: Board, dt: number, speed: number, beam: number): void {
    const { map, d, cfg, b } = board;
    const { show, rig } = this;
    const { off } = show;
    // With the lever up a gun that has power for a target is awake too.
    if (!b.leverDown && !b.raid) {
      this.lamps.clear();
      return;
    }
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      // A gun that fires at what others see has no searchlight of its own.
      if (!mount || mount.wrecked || cfg.weapons[mount.def]?.fire !== 'line') continue;
      const tile = Number(key);
      // A lamp without power dies down, and wakes, over a moment: guns that take the power from each other must not flicker.
      const fed = !off.has(tile);
      let lamp = this.lamps.get(tile);
      if (lamp) lamp.power += ((fed ? 1 : 0) - lamp.power) * Math.min(1, dt * SWING.power);
      if (!fed && (lamp?.power ?? 0) < 0.03) continue;
      const v = show.mountView(tile);
      // It comes up with the gun that wakes, without a flicker: twelve of them would be twelve flashes.
      const level = smoothstep(0.3, 1, v.awake) * (SWING.day + (1 - SWING.day) * beam);
      if (level <= 0 || Number.isNaN(v.angle)) continue;
      const { x: cx, y: cy } = turretSpot(board, tile);
      const { lamp: at = LAMP_AT } = kitOf(mount.def);
      const ca = Math.cos(v.angle);
      const sa = Math.sin(v.angle);
      const { search } = LAMPS;
      const toward = v.aim ? Math.atan2(v.aim.y - cy, v.aim.x - cx) : v.angle;
      const far = v.aim ? Math.min(search.range, Math.max(SWING.near, Math.hypot(v.aim.x - cx, v.aim.y - cy))) : SWING.idle;
      // In the rooms there is light already: at full strength the lamp would only burn out what lies there.
      const aboard = v.aim && this.hull.inside(Math.floor(v.aim.x), Math.floor(v.aim.y));
      // Without a target it is off: light lies only where a gun aims.
      const bright = aboard ? SWING.aboard : v.aim ? 1 : 0;
      if (!lamp) this.lamps.set(tile, (lamp = { angle: toward, reach: far, level: bright, power: 1, out: aboard ? 0 : 1 }));
      const fast = Math.min(speed, SWING.fast);
      const ease = Math.min(1, dt * SWING.ease * fast);
      lamp.angle = turn(lamp.angle, toward, dt * SWING.turn * fast);
      lamp.reach += (far - lamp.reach) * ease;
      lamp.level += (bright - lamp.level) * ease;
      lamp.out += ((aboard ? 0 : 1) - lamp.out) * ease;
      const aim = { x: cx + Math.cos(lamp.angle) * lamp.reach, y: cy + Math.sin(lamp.angle) * lamp.reach };
      // The lamp sits beside the barrel; its light starts beyond the hull, so that it never lies on the walls.
      const out = Math.min(SWING.out, leaves(this.hull, (p) => p.closed, cx, cy, Math.cos(lamp.angle), Math.sin(lamp.angle))) * lamp.out;
      const [ahead, left] = [at.ahead * (1 - lamp.out), at.left];
      const x = cx + ca * ahead + Math.cos(lamp.angle) * out + sa * left;
      const y = cy + sa * ahead + Math.sin(lamp.angle) * out - ca * left;
      rig.cone(tile, x, WALL_H + at.up + v.rise, y, aim.x, GROUND_Y + 0.2, aim.y, search, level * lamp.level * lamp.power, v.aim ? 2 + 0.4 * v.busy : 1);
    }
  }

  private headLevel = 0;
  private headlights(board: Board, beam: number): void {
    const { b } = board;
    const { gloom, scene } = this.show;
    const { phase } = b.travel;
    // They burn while the machine is under way without daylight, and all through the dark era. A fight takes their power.
    const want = beam * (phase === 'anchored' && gloom < 0.5 ? 0 : 1) * (1 - scene.combat);
    this.headLevel += Math.max(-0.03, Math.min(0.03, want - this.headLevel));
    if (this.headLevel <= 0.01) return;
    head.color.copy(HEADS.night.color).lerp(HEADS.dark.color, gloom);
    for (const k of ['intensity', 'angle', 'penumbra', 'range'] as const) head[k] = lerp(HEADS.night[k], HEADS.dark[k], gloom);
    const { ahead, out, up } = HEADS.aim;
    leading(b.travel.course, this.deck.headlamps).forEach(({ lamp: l, x, z }, i) => {
      this.rig.cone(-1 - i, l.x, up, l.z, l.x + x * ahead - z * l.side * out, GROUND_Y, l.z + z * ahead + x * l.side * out, head, this.headLevel, 0.5);
    });
  }

  /** What shines by itself lights what stands around it. */
  private deviceLight(board: Board, now: number, sun: number): void {
    const { b, d, cfg, map } = board;
    const { rig, show } = this;
    for (const o of b.objects) {
      const { glow } = lookOf(o.def);
      if (!glow || !show.working.has(o.id)) continue;
      const def = objectDef(cfg, o);
      const [w, h] = o.turned ? [def.h, def.w] : [def.w, def.h];
      const flicker = glow.steady ? 1 : 1 + 0.12 * Math.sin(now * 7 + o.id) + 0.06 * Math.sin(now * 17.3 + o.id);
      _c.setRGB(glow.color[0] / 255, glow.color[1] / 255, glow.color[2] / 255, THREE.SRGBColorSpace);
      rig.flash((o.tile % d.width) + w / 2, 0.9, Math.floor(o.tile / d.width) + h / 2, glow.reach * 1.1, _c, 2.2 * glow.strength * flicker);
    }
    for (const tile of show.off) {
      if (map.mount[String(tile)]?.wrecked !== false) continue;
      const { x, y, size } = turretSpot(board, tile);
      rig.flash(x, WALL_H + 0.7 * size, y, 1.4 * size, OFF, 1.1 + 0.35 * sun);
    }
  }

  private readonly gaze = new Gaze();
  private going = 0;
  /** How the machine really moves, and how long it may still stand in the dark: that is what the gaze answers to. */
  private pace(board: Board, speed: number, dt: number): Pace {
    const { b, cfg, config } = board;
    if (dt > 0) this.going += (Math.min(1, this.show.passed.gone / (dt * speed * cfg.travel.speed)) - this.going) * Math.min(1, dt * 1.5);
    const most = cfg.era.graceSeconds * config.tickRate;
    return { speed: this.going < 0.03 ? 0 : this.going, left: b.era.grace < 0 ? 1 : Math.max(0, Math.min(1, standLeft(board) / most)) };
  }

  // ---- for the marks and the mouse

  tiles(up = 0): void {
    const { camera } = this.show;
    const s = camera.scale;
    this.marks.setTransform(s, 0, 0, s * camera.flat, camera.width / 2 - camera.x * s, camera.height / 2 - (camera.y * camera.flat + up * camera.lift) * s);
  }

  heightAt(session: Session, tile: number): number {
    const board = session.board();
    const { d, map, b, cfg } = board;
    const mount = mountAt(board, tile);
    const base = map.base[String(tile)];
    const floor = base ? (base.wrecked ? RUBBLE_H : kitOf(base.def).height) : 0;
    if (mount) return floor + (mount.wrecked ? 0.2 : kitOf(mount.def).height * 0.6);
    if (base) return floor;
    const o = b.objects.find((q) => q.id === d.objectOn[tile]);
    return o && objectDef(cfg, o) ? kitOf(o.def).height : 0;
  }

  see(session: Session, px: number, py: number): Seen {
    const { camera, monsters } = this.show;
    // A monster is meant where its body is seen, not where its feet stand.
    const [x, y] = [camera.tileX(px), camera.tileY(py, GROUND_Y + MONSTER_MIDDLE)];
    return { ...pick(session.board(), camera, px, py, this.world.otters), monster: monsterAt(monsters, x, y), body: monsterAt(monsters, x, y, ON_BODY) };
  }

  counts(): PainterCounts {
    const { info } = this.renderer;
    return { drawCalls: this.frame.calls, triangles: this.frame.triangles, ...this.rig.count(), textures: info.memory.textures, geometries: info.memory.geometries, programs: info.programs?.length ?? 0, bakedMB: this.fx.bakedMB, cardMs: this.card.mean, cardSum: this.card.sum };
  }
  portraits(things: readonly Portrayed[], size: number): Promise<Map<string, ImageData>> {
    if (this.blind) return Promise.resolve(new Map());
    return portraits(this.renderer, things, size);
  }

  time(on: boolean, every?: number): void {
    this.card.on(on, every);
  }

  private gone = false;
  dispose(): void {
    this.gone = true;
    for (const part of [this.ground, this.deck, this.maps, this.pods, this.ruts, this.world, this.rig, this.beams, this.signs, this.fx, this.post]) part.dispose();
    this.relief?.dispose();
    this.rock?.dispose();
    dropMaterials();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.glCanvas.remove();
    this.markCanvas.remove();
  }
}
const _c = new THREE.Color();
const _p = new THREE.Vector3();
const OFF = new THREE.Color('#ff2418');
