import {
  DirectionalLight,
  Fog,
  HemisphereLight,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { type KindId, kindOf } from '../game/catalog';
import { type Item, ROOM } from '../game/layout';
import type { Boost, Game } from '../game/simulation';
import { createAtlas } from './atlas';
import { Ball } from './ball';
import { City, HAZE } from './city';
import { type ItemMaterials, ItemsView } from './items-view';
import { SLOGAN_LAYER } from './layers';
import { addReflections, placeSun } from './lighting';
import { createPropMaterial, createWalkingDepthMaterial } from './materials';
import { COLORS, CRUMBS } from './palette';
import { createConfetti, createDust } from './particles';
import { Pointer } from './pointer';
import { createRoom, ROOM_HEIGHT } from './room';
import { Shockwaves } from './shockwaves';

/** A smaller value makes thin layers in the distance flicker. */
const NEAR = 0.25;
const PARTY = [COLORS.pink, COLORS.marigold, COLORS.paper, COLORS.blue, COLORS.tomato];
const DUST = ['#e9f3ee', '#d3e6dc'];
const TITLE_RADIUS = 1.05;
const TITLE_ITEMS = 130;
const TITLE_CLEARING = 11;
/** Large high-density screens would otherwise cost more time per frame than there is. */
const MOST_PIXELS = 4_000_000;
/** Quality is lowered when this many frames in a row take longer than this on average. */
const JUDGED_FRAMES = 90;
const SLOW_FRAME = 1 / 50;
const QUALITY_STEP = 0.85;
const LOWEST_QUALITY = 0.5;
const LARGE_SHADOW_MAP = 3072;
const SMALL_SHADOW_MAP = 2048;
/** Seconds of the camera flight from one view to another. */
const FLIGHT_SECONDS = 1.3;
/** Free space above the camera and behind it. */
const HEADROOM = 1;
const BACKROOM = 1.6;
const DUST_SECONDS = 0.07;
const WARNING_SECONDS = 0.8;
/** Items at least this high, compared to the ball, count as a big catch. */
const BIG_CATCH = 0.8;
/** Seconds between two rings that run towards the ball while the magnet pulls. */
const PULL_SECONDS = 0.22;
const STEAM = ['#ffffff', '#f3ede6'];
const STEAM_SECONDS = 0.3;
const STEAM_DISTANCE = 16;
/** Procurement further away than this is not worth an arrow. */
const CHASE_DISTANCE = 13;
/** The finished ball in the picture for sharing, in shares of the height of the picture. */
const PORTRAIT = { diameter: 0.25, right: 0.05, below: 0.205, distance: 8.5 };
/** Matches the media query that puts the invoice on the right. */
const wideScreen = matchMedia('(min-width: 1000px) and (min-aspect-ratio: 4/3)');

const direction = new Vector3();
const target = new Vector3();
const wanted = new Vector3();

/** Everything you can see in 3D. Reads the game state and never changes it. */
export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(50, 1, NEAR, 320);
  private readonly sun = new DirectionalLight('#ffedc9', 2.9);
  private readonly ball: Ball;
  private readonly pointer = new Pointer(0.08);
  /** Upright, so its outline is in the middle and the pink face stands out on both sides. */
  private readonly marker = new Pointer(0.04);
  private readonly warning = new Pointer(0.08, COLORS.tomato);
  private readonly city = new City();
  private readonly confetti = createConfetti();
  private readonly dust = createDust();
  private readonly shockwaves = new Shockwaves();
  private readonly materials: ItemMaterials;
  private items: ItemsView | null = null;
  private readonly lastBall = new Vector3();
  private readonly cameraBall = new Vector3();
  private readonly lookAhead = new Vector3();
  private readonly flightStart = new Vector3();
  private readonly flightTarget = new Vector3();
  private readonly lookedAt = new Vector3();
  private flight = 1;
  /** The item the camera shows instead of the ball. */
  private shown: Item | null = null;
  private orbit = 0;
  private sway = 0;
  private aside = 0;
  private rush = 0;
  private radius = 1;
  private shake = 0;
  private time = 0;
  private dustTimer = 0;
  private warningTimer = 0;
  private pullTimer = 0;
  private steamTimer = 0;
  private judgedFrames = 0;
  private judgedSeconds = 0;
  private quality = 1;
  /** Seconds per frame before the resolution was lowered. */
  private sharpAverage = 0;
  private isQualitySettled = false;
  private baseFov = 50;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly calm: boolean,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = NeutralToneMapping;
    this.camera.layers.enable(SLOGAN_LAYER);
    this.scene.fog = new Fog(HAZE, 45, 260);
    addReflections(this.renderer, this.scene, 0.36);

    const atlas = createAtlas();
    this.materials = {
      solid: createPropMaterial(atlas, {}),
      faded: createPropMaterial(atlas, { ghosting: true }),
      walking: createPropMaterial(atlas, { walking: true }),
      walkingFaded: createPropMaterial(atlas, { ghosting: true, walking: true }),
      walkingDepth: createWalkingDepthMaterial(),
    };
    this.ball = new Ball(calm);

    const isPhone = matchMedia('(pointer: coarse)').matches;
    placeSun(this.sun, isPhone ? SMALL_SHADOW_MAP : LARGE_SHADOW_MAP);
    this.scene.add(
      new HemisphereLight('#dff1ff', '#5f9a86', 0.62),
      this.sun,
      this.sun.target,
      this.city.group,
      createRoom(),
      this.ball.group,
      this.pointer.group,
      this.marker.group,
      this.warning.group,
      this.shockwaves.group,
      this.dust.mesh,
      this.confetti.mesh,
    );
    this.resize();
  }

  load(game: Game, items: readonly Item[] = game.items) {
    this.items?.dispose();
    this.items = new ItemsView(items, this.materials, this.calm);
    this.scene.add(this.items.world);
    this.ball.surface.add(this.items.onBall);
    this.ball.reset();
    this.radius = game.radius;
    this.lastBall.set(game.ball.x, 0, game.ball.z);
    this.cameraBall.copy(this.lastBall);
    this.lookAhead.set(0, 0, 0);
    this.hideArrows();
    this.shown = null;
    this.takeOff();
    this.camera.clearViewOffset();
    this.orbit = this.sway = this.aside = this.rush = this.shake = 0;
  }

  /** Draws one frame with everything in it, because the first use of a shader stops the game. */
  warmUp() {
    const farBelow = target.set(0, -60, 0);
    this.confetti.burst(farBelow, 1, 0.1, 0.1, PARTY);
    this.dust.burst(farBelow, 1, 0.1, 0.1, DUST);
    this.shockwaves.add(0, 0, 0.01, 0.01, COLORS.paper);
    this.pointer.show(0, -60, 0, 0, 1);
    this.marker.hover(0, -60, 0, 0, 1);
    this.warning.show(0, -60, 0, 0, 1);
    this.items?.warmUp();
    this.renderer.render(this.scene, this.camera);
    this.hideArrows();
  }

  private hideArrows() {
    this.pointer.hide();
    this.marker.hide();
    this.warning.hide();
  }

  /** Flies to an item, or back to the ball. */
  show(item: Item | null) {
    this.shown = item;
    this.takeOff();
  }

  private takeOff() {
    this.flightStart.copy(this.camera.position);
    this.flightTarget.copy(this.lookedAt);
    this.flight = this.calm ? 1 : 0;
  }

  /** Dresses the ball for the title screen with a random selection of tools. */
  loadTitle(game: Game) {
    const onlookers = (item: Item) =>
      (kindOf(item.kind).person ?? false) &&
      Math.hypot(item.x - game.ball.x, item.z - game.ball.z) < TITLE_CLEARING;
    this.load(
      game,
      game.items.filter((item) => !onlookers(item)),
    );
    this.radius = TITLE_RADIUS;
    this.time = 0;
    const small = game.items.filter((item) => {
      const { need, person } = kindOf(item.kind);
      return !person && item.y === 0 && need < 1.1;
    });
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let index = 0; index < TITLE_ITEMS; index++) {
      const item = small[(index * 37) % small.length];
      if (!item || item.state === 'stuck') continue;
      item.state = 'stuck';
      const height = 1 - (2 * (index + 0.5)) / TITLE_ITEMS;
      const width = Math.sqrt(1 - height * height);
      direction.set(Math.cos(index * golden) * width, height, Math.sin(index * golden) * width);
      this.items?.attach(item, direction, this.ball.turn, false);
    }
  }

  absorb(item: Item) {
    const { height, category } = kindOf(item.kind);
    direction.set(
      item.x - this.lastBall.x,
      item.y + height / 2 - this.radius,
      item.z - this.lastBall.z,
    );
    if (direction.lengthSq() < 1e-4) direction.set(0, 1, 0);
    this.items?.attach(item, direction, this.ball.turn);
    this.ball.swell(0.045 + height * 0.02);
    const size = Math.min(height / this.radius, 2);
    target.set(item.x, item.y + height / 2, item.z);
    this.confetti.burst(
      target,
      Math.round(3 + size * 10),
      1.5 + this.radius * 2,
      0.045 + this.radius * 0.06,
      CRUMBS[category],
    );
    if (size < BIG_CATCH) return;
    this.items?.ripple(item.x, item.z, 1.5 + this.radius * 3, 0.1 + this.radius * 0.14);
    this.shockwaves.add(item.x, item.z, this.radius * 0.6, this.radius * 2.6, COLORS.paper);
    this.dust.burst(target.setY(0.1), 8, 2 + this.radius * 2, 0.12 + this.radius * 0.16, DUST);
  }

  celebrate() {
    target.set(this.lastBall.x, this.radius, this.lastBall.z);
    this.confetti.burst(target, 200, 6 + this.radius * 3, 0.1 + this.radius * 0.1, PARTY);
    this.shockwaves.add(target.x, target.z, this.radius, this.radius * 7, COLORS.pink);
    this.items?.ripple(target.x, target.z, this.radius * 9, 0.9);
    this.shake = 0.5;
  }

  /** The ball has grown by another metre, and the whole neighbourhood feels it. */
  milestone() {
    const { x, z } = this.lastBall;
    target.set(x, this.radius * 1.6, z);
    this.confetti.burst(target, 36, 3 + this.radius * 2.4, 0.07 + this.radius * 0.07, PARTY);
    this.shockwaves.add(x, z, this.radius, this.radius * 5, COLORS.marigold);
    this.items?.ripple(x, z, 3 + this.radius * 6, 0.2 + this.radius * 0.2);
    this.ball.swell(0.13);
    this.shake = Math.max(this.shake, 0.25);
  }

  boost(boost: Boost) {
    const { x, z } = this.lastBall;
    if (boost === 'magnet') {
      this.pullTimer = 0;
      return;
    }
    target.set(x, this.radius * 1.8, z);
    this.dust.burst(target, 12, 1.5 + this.radius * 1.6, 0.1 + this.radius * 0.14, STEAM);
    this.shockwaves.add(x, z, this.radius * 0.7, this.radius * 3, COLORS.wood);
  }

  bundle() {
    const { x, z } = this.lastBall;
    this.shockwaves.add(x, z, this.radius * 0.8, this.radius * 3.6, COLORS.marigold);
    this.ball.swell(0.1);
  }

  cancel(items: readonly Item[]) {
    for (const item of items) this.items?.detach(item);
    target.set(this.lastBall.x, this.radius, this.lastBall.z);
    this.confetti.burst(target, 18, 3 + this.radius, 0.14, [COLORS.tomato, COLORS.paper]);
    this.shockwaves.add(target.x, target.z, this.radius, this.radius * 3.4, COLORS.tomato);
    this.shake = 0.45;
  }

  bump(item: Item, speed: number) {
    this.items?.shake(item);
    this.shake = Math.max(this.shake, Math.min(speed * 0.03, 0.3));
    this.ball.kick(
      item.x - this.lastBall.x,
      item.z - this.lastBall.z,
      -Math.min(speed * 0.05, 0.42),
    );
  }

  push(item: Item) {
    this.items?.move(item);
  }

  dash(vx: number, vz: number) {
    const { x, z } = this.lastBall;
    this.ball.kick(vx, vz, 0.5);
    this.shockwaves.add(x, z, this.radius * 0.7, this.radius * 2.8, COLORS.paper);
    target.set(x, 0.1, z);
    this.dust.burst(target, 16, 2 + this.radius * 2.4, 0.12 + this.radius * 0.22, DUST);
    this.items?.ripple(x, z, 1.2 + this.radius * 2.6, 0.08 + this.radius * 0.1);
  }

  /** Shows which things have just become small enough. */
  unlock(kind: KindId) {
    this.items?.hop(kind, this.lastBall.x, this.lastBall.z);
  }

  addPerson(item: Item) {
    this.items?.add(item);
  }

  /** Where something in the office is on the screen, in CSS pixels, or null behind the camera. */
  locate(item: Item) {
    return this.project(wanted.set(item.x, item.y + kindOf(item.kind).height, item.z));
  }

  /** The ball on the screen, in CSS pixels. */
  locateBall() {
    const { position } = this.ball.group;
    const place = this.project(wanted.copy(position)) ?? { x: 0, y: 0 };
    const away = this.camera.position.distanceTo(position);
    const halfAngle = Math.tan((this.camera.fov * Math.PI) / 360);
    return { ...place, radius: ((this.radius / away / halfAngle) * window.innerHeight) / 2 };
  }

  private project(point: Vector3) {
    point.project(this.camera);
    if (point.z > 1) return null;
    return {
      x: ((point.x + 1) / 2) * window.innerWidth,
      y: ((1 - point.y) / 2) * window.innerHeight,
    };
  }

  /**
   * Draws the finished ball for the picture to share. The canvas only holds it until the next
   * frame, so it has to be copied right away.
   */
  portrait(width: number, height: number): HTMLCanvasElement {
    const { position } = this.ball.group;
    const { x, z } = position;
    const heading = Math.hypot(x, z) < 3 ? 0.5 : Math.atan2(-x, -z);
    const distance = this.radius * PORTRAIT.distance;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.camera.position.set(
      clamp(x + Math.sin(heading) * distance, ROOM.halfX - BACKROOM),
      Math.min(this.radius * 4.4, ROOM_HEIGHT - HEADROOM),
      clamp(z + Math.cos(heading) * distance, ROOM.halfZ - BACKROOM),
    );
    this.camera.lookAt(position);
    // Walls can keep the camera closer than planned, so its angle decides the size of the ball.
    const away = this.camera.position.distanceTo(position);
    this.camera.fov = (Math.atan(this.radius / away / PORTRAIT.diameter) * 360) / Math.PI;
    this.camera.aspect = width / height;
    const { right, below } = PORTRAIT;
    this.camera.setViewOffset(width, height, -width * right, height * below, width, height);
    this.camera.layers.disable(SLOGAN_LAYER);
    this.items?.revealBall(this.camera.position, position, this.radius, 1);
    this.items?.update(this.radius, position, 0);
    this.renderer.render(this.scene, this.camera);
    this.camera.layers.enable(SLOGAN_LAYER);

    const copy = document.createElement('canvas');
    copy.width = width;
    copy.height = height;
    copy.getContext('2d')?.drawImage(this.renderer.domElement, 0, 0);
    this.camera.clearViewOffset();
    this.resize();
    return copy;
  }

  /** Whether an item is large enough next to the ball to deserve attention. */
  isBigCatch(item: Item) {
    return kindOf(item.kind).height / this.radius >= BIG_CATCH;
  }

  resize() {
    const { innerWidth: width, innerHeight: height } = window;
    const affordable = Math.sqrt(MOST_PIXELS / (width * height));
    const sharpest = Math.min(window.devicePixelRatio, 2, Math.max(affordable, 1));
    this.renderer.setPixelRatio(sharpest * this.quality);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.baseFov = this.camera.aspect < 1 ? 64 : 50;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  renderTitle(dt: number) {
    if (!this.calm) this.time += dt;
    const { x, z } = this.lastBall;
    this.ball.turn.setFromAxisAngle(direction.set(0.35, 1, 0).normalize(), 0.4 + this.time * 0.35);
    this.ball.update(x, z, this.radius, dt);
    const portrait = this.camera.aspect < 1;
    const angle = 0.35 + Math.sin(this.time * 0.12) * 0.2;
    const distance = portrait ? 7.4 : 6.4;
    this.camera.position.set(x + Math.sin(angle) * distance, 3.4, z + Math.cos(angle) * distance);
    target.set(x, portrait ? 1 : 0.95, z);
    if (!portrait) {
      // Moves the ball to the right, next to the title.
      target.x -= Math.cos(angle) * 1.7;
      target.z += Math.sin(angle) * 1.7;
    }
    this.look(target);
    this.finish(dt);
  }

  renderGame(game: Game, blend: number, previous: { x: number; z: number }, dt: number) {
    const x = previous.x + (game.ball.x - previous.x) * blend;
    const z = previous.z + (game.ball.z - previous.z) * blend;
    this.time += dt;
    this.radius += (game.radius - this.radius) * (1 - Math.exp(-10 * dt));
    this.ball.roll(x - this.lastBall.x, z - this.lastBall.z, this.radius);
    this.lastBall.set(x, 0, z);
    this.ball.update(x, z, this.radius, dt);
    if (!game.ended) {
      this.raiseDust(game, dt);
      this.warnAboutProcurement(game, dt);
      this.showPull(game, dt);
    }
    this.raiseSteam(game, dt);
    this.follow(game, dt);
    this.pointAtGoal(game);
    this.pointAtChaser(game);
    this.finish(dt);
  }

  /** Rings run towards the ball for as long as the magnet pulls. */
  private showPull(game: Game, dt: number) {
    this.pullTimer -= dt;
    if (game.boosts.magnet === 0 || this.pullTimer > 0) return;
    this.pullTimer = this.calm ? PULL_SECONDS * 3 : PULL_SECONDS;
    const { x, z } = this.lastBall;
    this.shockwaves.add(x, z, this.radius + 2.4, this.radius * 0.8, COLORS.tomato);
  }

  /** The coffee machines are always on. */
  private raiseSteam(game: Game, dt: number) {
    this.steamTimer -= dt;
    if (this.calm || this.steamTimer > 0) return;
    this.steamTimer = STEAM_SECONDS;
    for (const item of game.items) {
      if (item.kind !== 'coffee' || item.state !== 'resting') continue;
      if (Math.hypot(item.x - this.lastBall.x, item.z - this.lastBall.z) > STEAM_DISTANCE) continue;
      target.set(item.x, item.y + kindOf(item.kind).height, item.z);
      this.dust.burst(target, 1, 0.5, 0.13, STEAM);
    }
  }

  private raiseDust(game: Game, dt: number) {
    this.dustTimer -= dt;
    if (this.dustTimer > 0 || game.speed < game.maxSpeed * 0.8) return;
    this.dustTimer = DUST_SECONDS;
    target
      .set(-game.ball.vx, 0, -game.ball.vz)
      .setLength(this.radius * 0.6)
      .add(this.lastBall);
    target.y = this.radius * 0.1;
    this.dust.burst(target, 1, 0.4 + this.radius * 0.4, 0.05 + this.radius * 0.11, DUST);
  }

  /** Red rings around the person to avoid. They stop once the ball is big enough to swallow them. */
  private warnAboutProcurement(game: Game, dt: number) {
    this.warningTimer -= dt;
    if (this.warningTimer > 0) return;
    this.warningTimer = WARNING_SECONDS;
    for (const item of game.items) {
      if (item.kind !== 'procurement' || item.state !== 'resting' || game.canSwallow(item))
        continue;
      this.shockwaves.add(item.x, item.z, 0.35, 1.7, COLORS.tomato);
    }
  }

  private look(at: Vector3) {
    this.lookedAt.copy(at);
    this.camera.lookAt(at);
  }

  private follow(game: Game, dt: number) {
    const portrait = this.camera.aspect < 1;
    if (game.ended && !this.calm) this.circle(game, dt);
    const heading = game.heading + this.orbit;
    const distance = (1.9 + this.radius * 4.6) * (portrait ? 1.12 : 1);
    this.cameraBall.lerp(this.lastBall, 1 - Math.exp(-12 * dt));
    this.lookAhead.lerp(
      wanted.set(game.ball.vx, 0, game.ball.vz).multiplyScalar(game.ended ? 0 : 0.07),
      1 - Math.exp(-3 * dt),
    );
    const { x, z } = this.cameraBall;
    this.shake = Math.max(this.shake - dt, 0);
    const jolt = this.calm
      ? 0
      : Math.sin(this.shake * 60) * this.shake * 0.25 * (0.5 + this.radius);
    // Walls stop the camera. It rises instead of backing off, so the view stays inside the office.
    const backroom = Math.min(BACKROOM, this.radius * 0.6);
    const cameraX = clamp(x + Math.sin(heading) * distance, ROOM.halfX - backroom);
    const cameraZ = clamp(z + Math.cos(heading) * distance, ROOM.halfZ - backroom);
    const crowded = 1 - Math.hypot(cameraX - x, cameraZ - z) / distance;
    const height = 1.25 + this.radius * 3.7 + crowded * (1.6 + this.radius * 0.4) + jolt;
    this.camera.position.set(cameraX, Math.min(height, ROOM_HEIGHT - HEADROOM), cameraZ);
    const ahead = this.radius * 0.8 + crowded * Math.max(1.1 - this.radius * 0.4, 0);
    target.set(
      x - Math.sin(heading) * ahead,
      this.radius * 1.1 + jolt * 0.5,
      z - Math.cos(heading) * ahead,
    );
    target.add(this.lookAhead);
    if (this.shown) {
      this.camera.position.set(this.shown.x + 2.4, 2.8, this.shown.z + (portrait ? 6.6 : 6));
      target.set(this.shown.x, portrait ? 1.1 : 1.35, this.shown.z);
    }
    if (this.flight < 1) {
      this.flight = Math.min(this.flight + dt / FLIGHT_SECONDS, 1);
      const eased = 1 - (1 - this.flight) ** 3;
      this.camera.position.lerpVectors(this.flightStart, wanted.copy(this.camera.position), eased);
      target.lerpVectors(this.flightTarget, wanted.copy(target), eased);
    }
    this.look(target);
    this.widen(game, dt);
    this.makeRoomForInvoice(game, dt);
  }

  /** Swings slowly around the finished ball, from the side with the most space. */
  private circle({ ball, heading }: Game, dt: number) {
    this.sway += dt;
    const isCentral = Math.hypot(ball.x, ball.z) < 3;
    const turn = isCentral ? 0 : Math.atan2(-ball.x, -ball.z) - heading;
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
    const wantedOrbit = shortest + Math.sin(this.sway * 0.35) * 0.45;
    this.orbit += (wantedOrbit - this.orbit) * (1 - Math.exp(-1.4 * dt));
  }

  /** Moves the picture to the left on wide screens, so the invoice does not cover the ball. */
  private makeRoomForInvoice(game: Game, dt: number) {
    if (!game.ended) return;
    if (!wideScreen.matches) {
      this.camera.clearViewOffset();
      return;
    }
    this.aside = this.calm ? 1 : this.aside + (1 - this.aside) * (1 - Math.exp(-2.5 * dt));
    const { innerWidth: width, innerHeight: height } = window;
    this.camera.setViewOffset(width, height, width * 0.2 * this.aside, 0, width, height);
  }

  /** A dash opens up the view for a moment. */
  private widen(game: Game, dt: number) {
    const excess = this.calm || game.ended ? 0 : Math.max(game.speed / game.maxSpeed - 1, 0);
    this.rush += (Math.min(excess, 1) - this.rush) * (1 - Math.exp(-(excess > 0 ? 10 : 5) * dt));
    const fov = this.baseFov + this.rush * 12;
    if (Math.abs(fov - this.camera.fov) < 0.02) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /**
   * An arrow always hovers above the CMO, and then above the ERP. A second one above the ball
   * shows the way as soon as the ball is big enough.
   */
  private pointAtGoal(game: Game) {
    const { goal } = game;
    if (!goal || game.ended) {
      this.pointer.hide();
      this.marker.hide();
      return;
    }
    const bob = this.calm ? 0 : Math.sin(this.time * 4) * 0.12;
    const toCameraX = this.camera.position.x - goal.x;
    const toCameraZ = this.camera.position.z - goal.z;
    const sway = this.calm ? 0 : Math.sin(this.time * 1.8) * 0.6;
    const facing = Math.atan2(toCameraX, toCameraZ) + sway;
    const away = Math.hypot(toCameraX, toCameraZ);
    const size = Math.min(Math.max(away * 0.045, 0.6), 1.9);
    const top = kindOf(goal.kind).height + 0.25 + bob;
    this.marker.hover(goal.x, top, goal.z, facing, size);
    if (!game.canSwallow(goal)) {
      this.pointer.hide();
      return;
    }
    direction.set(goal.x - this.lastBall.x, 0, goal.z - this.lastBall.z).normalize();
    const nudge = this.calm ? 0 : Math.sin(this.time * 7) * 0.16;
    wanted.copy(this.lastBall).addScaledVector(direction, this.radius * (0.4 + nudge));
    const yaw = Math.atan2(direction.x, direction.z);
    this.pointer.show(wanted.x, this.radius * 2.6, wanted.z, yaw, this.radius * 0.75);
  }

  /** A red arrow on the floor next to the ball shows where procurement comes from. */
  private pointAtChaser(game: Game) {
    this.warning.hide();
    if (game.ended) return;
    let nearest = CHASE_DISTANCE;
    for (const item of game.items) {
      if (item.kind !== 'procurement' || item.state !== 'resting' || game.canSwallow(item))
        continue;
      const dx = item.x - this.lastBall.x;
      const dz = item.z - this.lastBall.z;
      const distance = Math.hypot(dx, dz);
      if (distance > nearest) continue;
      nearest = distance;
      direction.set(dx / distance, 0, dz / distance);
    }
    if (nearest === CHASE_DISTANCE) return;
    const nudge = this.calm ? 0 : Math.sin(this.time * 9) * 0.08;
    wanted.copy(this.lastBall).addScaledVector(direction, this.radius * (1.75 + nudge) + 0.15);
    const yaw = Math.atan2(direction.x, direction.z);
    this.warning.show(wanted.x, 0.2, wanted.z, yaw, 0.3 + this.radius * 0.5);
  }

  private finish(dt: number) {
    this.items?.update(this.radius, this.lastBall, dt);
    this.confetti.update(dt);
    this.dust.update(dt);
    this.shockwaves.update(dt);
    if (!this.calm) this.city.update(dt);

    // The camera also looks at the CMO before the first round, and then nothing hides the ball.
    if (!this.shown)
      this.items?.revealBall(this.camera.position, this.ball.group.position, this.radius, dt);
    // Before drawing, because a new resolution clears the picture.
    this.adaptQuality(dt);
    this.renderer.render(this.scene, this.camera);
  }

  /** Lowers the resolution when a device cannot keep up. */
  private adaptQuality(dt: number) {
    if (dt === 0 || document.hidden || this.isQualitySettled) return;
    this.judgedFrames++;
    this.judgedSeconds += dt;
    if (this.judgedFrames < JUDGED_FRAMES) return;
    const average = this.judgedSeconds / this.judgedFrames;
    this.judgedFrames = this.judgedSeconds = 0;
    if (average <= SLOW_FRAME) return;
    if (this.quality === 1) this.sharpAverage = average;
    if (this.quality > LOWEST_QUALITY) {
      this.quality = Math.max(this.quality * QUALITY_STEP, LOWEST_QUALITY);
    } else {
      // A phone that saves power draws 30 frames at any resolution, so it gets the sharp picture.
      if (average > this.sharpAverage * 0.9) this.quality = 1;
      this.isQualitySettled = true;
    }
    this.resize();
  }
}

const clamp = (value: number, limit: number) => Math.min(Math.max(value, -limit), limit);
