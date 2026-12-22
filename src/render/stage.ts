import {
  CanvasTexture,
  Color,
  ConeGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { kindOf } from '../game/catalog';
import type { Item } from '../game/layout';
import type { Game } from '../game/simulation';
import { createAtlas } from './atlas';
import { Confetti } from './confetti';
import { ItemsView } from './items-view';
import { createPropMaterial, createSightline, seeThrough } from './materials';
import { COLORS } from './palette';
import { createRoom } from './room';

const PARTY = [COLORS.pink, COLORS.marigold, COLORS.paper, COLORS.blue, COLORS.tomato];
const TITLE_RADIUS = 1.05;
const TITLE_ITEMS = 130;
const TITLE_CLEARING = 11;
const SLOW_FRAME = 1 / 40;
const LOWEST_PIXEL_RATIO = 1;

const axis = new Vector3();
const spin = new Quaternion();
const direction = new Vector3();
const target = new Vector3();
const wanted = new Vector3();
const worldUp = new Vector3(0, 1, 0);

/** Everything you can see in 3D. Reads the game state and never changes it. */
export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(50, 1, 0.1, 160);
  private readonly sun = new DirectionalLight('#fff4dc', 2.6);
  private readonly sightline = createSightline();
  private readonly ball = new Group();
  private readonly core: Mesh;
  private readonly pointer: Mesh;
  private readonly confetti = new Confetti();
  private readonly looseMaterial: MeshLambertMaterial;
  private readonly attachedMaterial: MeshLambertMaterial;
  private items: ItemsView | null = null;
  private readonly lastBall = new Vector3();
  private readonly cameraBall = new Vector3();
  private radius = 1;
  private squash = 0;
  private shake = 0;
  private time = 0;
  private slowFrames = 0;
  private pixelRatio = Math.min(window.devicePixelRatio, 2);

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
    this.scene.background = new Color(COLORS.sky);

    const atlas = createAtlas();
    this.looseMaterial = seeThrough(createPropMaterial(atlas), this.sightline);
    this.attachedMaterial = createPropMaterial(atlas);

    this.core = new Mesh(
      new SphereGeometry(1, 40, 28),
      new MeshLambertMaterial({ map: createBallTexture() }),
    );
    this.core.castShadow = true;
    this.core.receiveShadow = true;
    this.ball.add(this.core);

    this.pointer = new Mesh(
      new ConeGeometry(0.34, 0.9, 4).rotateX(Math.PI / 2).scale(1, 0.35, 1),
      new MeshLambertMaterial({
        color: COLORS.pink,
        emissive: COLORS.pink,
        emissiveIntensity: 0.35,
      }),
    );
    this.pointer.visible = false;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536);
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(
      new HemisphereLight('#ffffff', '#8fb3a4', 2),
      this.sun,
      this.sun.target,
      createRoom(this.sightline),
      this.ball,
      this.pointer,
      this.confetti.mesh,
    );
    this.resize();
  }

  load(game: Game, items: readonly Item[] = game.items) {
    this.items?.dispose();
    this.items = new ItemsView(items, this.looseMaterial, this.attachedMaterial);
    this.scene.add(this.items.world);
    this.ball.add(this.items.onBall);
    this.ball.quaternion.identity();
    this.radius = game.radius;
    this.lastBall.set(game.ball.x, 0, game.ball.z);
    this.cameraBall.copy(this.lastBall);
    this.pointer.visible = false;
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
      this.items?.attach(item, direction, this.ball.quaternion);
    }
  }

  absorb(item: Item) {
    const { height } = kindOf(item.kind);
    direction.set(
      item.x - this.ball.position.x,
      item.y + height / 2 - this.radius,
      item.z - this.ball.position.z,
    );
    if (direction.lengthSq() < 1e-4) direction.set(0, 1, 0);
    this.items?.attach(item, direction, this.ball.quaternion);
    this.squash = Math.min(this.squash + 0.05 + height * 0.02, 0.12);
    const size = Math.min(height / this.radius, 2);
    if (size < 0.5) return;
    target.set(item.x, item.y + height / 2, item.z);
    this.confetti.burst(
      target,
      Math.round(5 + size * 6),
      1.5 + this.radius * 2,
      0.05 + this.radius * 0.07,
      PARTY,
    );
  }

  celebrate() {
    target.copy(this.ball.position);
    this.confetti.burst(target, 160, 6 + this.radius * 3, 0.1 + this.radius * 0.1, PARTY);
    this.shake = 0.5;
  }

  cancel(items: readonly Item[]) {
    for (const item of items) this.items?.detach(item);
    this.confetti.burst(this.ball.position, 14, 3 + this.radius, 0.12, [
      COLORS.tomato,
      COLORS.paper,
    ]);
    this.shake = 0.45;
  }

  bump(item: Item, speed: number) {
    this.items?.shake(item);
    this.shake = Math.max(this.shake, Math.min(speed * 0.03, 0.3));
  }

  push(item: Item) {
    this.items?.move(item);
  }

  dash() {
    target.set(this.ball.position.x, 0.08, this.ball.position.z);
    this.confetti.burst(target, 8, 1.2 + this.radius, 0.06 + this.radius * 0.06, [COLORS.paper]);
  }

  addPerson(item: Item) {
    this.items?.add(item);
  }

  resize() {
    const { innerWidth: width, innerHeight: height } = window;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = this.camera.aspect < 1 ? 64 : 50;
    this.camera.updateProjectionMatrix();
  }

  renderTitle(dt: number) {
    if (!this.calm) this.time += dt;
    const { x, z } = this.lastBall;
    this.ball.position.set(x, this.radius, z);
    this.ball.scale.setScalar(1);
    this.core.scale.setScalar(this.radius);
    this.ball.quaternion.setFromAxisAngle(axis.set(0.35, 1, 0).normalize(), 0.4 + this.time * 0.35);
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
    this.camera.lookAt(target);
    this.finish(dt);
  }

  renderGame(game: Game, blend: number, previous: { x: number; z: number }, dt: number) {
    const x = previous.x + (game.ball.x - previous.x) * blend;
    const z = previous.z + (game.ball.z - previous.z) * blend;
    this.time += dt;
    this.radius += (game.radius - this.radius) * (1 - Math.exp(-10 * dt));
    this.roll(x, z);
    this.squash *= Math.exp(-9 * dt);
    const wobble = this.calm ? 0 : this.squash;
    this.ball.position.set(x, this.radius, z);
    this.ball.scale.setScalar(1 + wobble);
    this.core.scale.setScalar(this.radius);
    this.follow(game, dt);
    this.pointAtGoal(game);
    this.finish(dt);
  }

  private roll(x: number, z: number) {
    const dx = x - this.lastBall.x;
    const dz = z - this.lastBall.z;
    const distance = Math.hypot(dx, dz);
    this.lastBall.set(x, 0, z);
    if (distance < 1e-5) return;
    axis.set(dz / distance, 0, -dx / distance);
    this.ball.quaternion
      .premultiply(spin.setFromAxisAngle(axis, distance / this.radius))
      .normalize();
  }

  private follow(game: Game, dt: number) {
    const portrait = this.camera.aspect < 1;
    const distance = (1.9 + this.radius * 4.6) * (portrait ? 1.12 : 1);
    const height = 1.25 + this.radius * 3.1;
    this.cameraBall.lerp(this.lastBall, 1 - Math.exp(-12 * dt));
    const { x, z } = this.cameraBall;
    this.shake = Math.max(this.shake - dt, 0);
    const jolt = this.calm
      ? 0
      : Math.sin(this.shake * 60) * this.shake * 0.25 * (0.5 + this.radius);
    this.camera.position.set(
      x + Math.sin(game.heading) * distance,
      height + this.radius * 0.6 + jolt,
      z + Math.cos(game.heading) * distance,
    );
    target.set(
      x - Math.sin(game.heading) * this.radius * 0.8,
      this.radius * 1.1 + jolt * 0.5,
      z - Math.cos(game.heading) * this.radius * 0.8,
    );
    this.camera.lookAt(target);
  }

  /** Shows the way to the CMO, and then to the ERP, once the ball is big enough. */
  private pointAtGoal(game: Game) {
    const goal = game.items.find(
      (item) =>
        (item.kind === 'cmo' || (item.kind === 'erp' && game.has('cmo'))) && item.state !== 'stuck',
    );
    this.pointer.visible = goal !== undefined && game.canSwallow(goal);
    if (!goal || !this.pointer.visible) return;
    direction.set(goal.x - this.lastBall.x, 0, goal.z - this.lastBall.z).normalize();
    const reach = this.radius * 0.5 + Math.sin(this.time * 6) * 0.12 * this.radius;
    wanted.copy(this.lastBall).addScaledVector(direction, reach);
    this.pointer.position.set(wanted.x, this.radius * 2.55, wanted.z);
    this.pointer.scale.setScalar(this.radius);
    this.pointer.quaternion.setFromAxisAngle(worldUp, Math.atan2(direction.x, direction.z));
  }

  private finish(dt: number) {
    this.items?.update(this.radius, dt);
    this.confetti.update(dt);

    const reach = 7 + this.radius * 7;
    const { shadow } = this.sun;
    if (Math.abs(shadow.camera.right - reach) > reach * 0.04) {
      shadow.camera.left = shadow.camera.bottom = -reach;
      shadow.camera.right = shadow.camera.top = reach;
      shadow.camera.near = 1;
      shadow.camera.far = 70;
      shadow.camera.updateProjectionMatrix();
    }
    this.sun.target.position.copy(this.ball.position);
    this.sun.position.copy(this.ball.position).add(target.set(9, 26, 12));

    this.camera.updateMatrixWorld();
    this.sightline.ball.value.copy(this.ball.position).applyMatrix4(this.camera.matrixWorldInverse);
    this.sightline.radius.value = this.radius;
    this.renderer.render(this.scene, this.camera);
    this.adaptQuality(dt);
  }

  /** Lowers the resolution when a device cannot keep up. */
  private adaptQuality(dt: number) {
    if (dt > 0.2 || document.hidden) return;
    this.slowFrames = Math.max(this.slowFrames + (dt > SLOW_FRAME ? 1 : -0.5), 0);
    if (this.slowFrames < 45 || this.pixelRatio <= LOWEST_PIXEL_RATIO) return;
    this.slowFrames = 0;
    this.pixelRatio = Math.max(this.pixelRatio - 0.35, LOWEST_PIXEL_RATIO);
    this.resize();
  }
}

function createBallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = COLORS.pink;
  c.fillRect(0, 0, 512, 256);
  c.fillStyle = '#ffd3e1';
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 8; column++) {
      c.beginPath();
      c.arc(column * 64 + (row % 2) * 32 + 16, row * 64 + 32, 13, 0, Math.PI * 2);
      c.fill();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
