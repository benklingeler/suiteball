import {
  type BufferGeometry,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { KIND_IDS, type KindId, kindOf } from '../game/catalog';
import type { Item } from '../game/layout';
import { MOST_VISITORS } from '../game/simulation';
import { ContactShadows } from './contact-shadows';
import { hidesBall } from './line-of-sight';
import { buildProp } from './props';

/** For the people who walk in during a round. */
const SPARE_SLOTS = MOST_VISITORS;
/** Flatter things only get a contact shadow. A real one would cost time and be invisible. */
const LOWEST_CASTER = 0.1;
const SHAKE_SECONDS = 0.35;
/** Small things on a big ball are drawn larger, so the ball never looks bare. */
const SMALLEST_SHARE = 0.36;
const LARGEST_ZOOM = 2.6;
const POP_SECONDS = 0.34;
const HOP_SECONDS = 0.5;
const HOP_SPREAD = 0.035;
const HOP_HEIGHT = 0.45;
const PANIC_SPEED = 2.3;
/** How fast things in front of the ball turn into ghosts and back, per second. */
const GHOST_SPEED = 9;
const ON_BALL_GAIT = { stride: 0.75, arms: 1 } as const;

interface Attachment {
  item: Item;
  direction: Vector3;
  turn: Quaternion;
  size: number;
  /** Seconds since it was swallowed. */
  age: number;
}

interface Layer {
  loose: InstancedMesh;
  /** Loose items that are see-through at the moment. */
  faded: InstancedMesh;
  attached: InstancedMesh;
  looseItems: Item[];
  attachments: Attachment[];
  looseDirty: boolean;
  attachedDirty: boolean;
}

interface Hop {
  /** Seconds since the jump started. Negative while it waits for its turn. */
  age: number;
  height: number;
}

export interface ItemMaterials {
  solid: Material;
  faded: Material;
  walking: Material;
  walkingFaded: Material;
  /** For the shadows of walking people. */
  walkingDepth: Material;
}

const up = new Vector3(0, 1, 0);
const position = new Vector3();
const offset = new Vector3();
const rotation = new Quaternion();
const wiggle = new Quaternion();
const euler = new Euler();
const scale = new Vector3();
const matrix = new Matrix4();
const inverse = new Quaternion();

const geometries = new Map<KindId, BufferGeometry>();

function geometryOf(kind: KindId) {
  let geometry = geometries.get(kind);
  if (!geometry) {
    geometry = buildProp(kind);
    geometries.set(kind, geometry);
  }
  return geometry;
}

const isPerson = (kind: KindId) => kindOf(kind).person ?? false;

/** Draws items with instanced meshes per kind: on the floor, see-through on the floor, on the ball. */
export class ItemsView {
  readonly world = new Group();
  /** Child of the rolling ball. */
  readonly onBall = new Group();
  private readonly shadows: ContactShadows;
  private readonly layers = new Map<KindId, Layer>();
  private readonly shaking = new Map<number, number>();
  private readonly hopping = new Map<number, Hop>();
  /** How far people have raised their arms, 0 to 1. */
  private readonly panic = new Map<number, number>();
  /** How see-through things in front of the ball are, 0 to 1. */
  private readonly ghosts = new Map<number, number>();
  private radius = 0;
  private time = 0;

  constructor(
    items: readonly Item[],
    materials: ItemMaterials,
    private readonly calm: boolean,
  ) {
    this.shadows = new ContactShadows(items.length + SPARE_SLOTS + 1);
    this.world.add(this.shadows.mesh);
    for (const kind of KIND_IDS) {
      const looseItems = items.filter((item) => item.kind === kind);
      const capacity = looseItems.length + SPARE_SLOTS;
      const walks = isPerson(kind);
      const solid = walks ? materials.walking : materials.solid;
      const loose = createMesh(kind, solid, capacity);
      const attached = createMesh(kind, solid, capacity);
      const faded = createMesh(
        kind,
        walks ? materials.walkingFaded : materials.faded,
        capacity,
        true,
      );
      if (walks) {
        for (const mesh of [loose, faded, attached])
          mesh.customDepthMaterial = materials.walkingDepth;
      }
      this.world.add(loose, faded);
      this.onBall.add(attached);
      this.layers.set(kind, {
        loose,
        faded,
        attached,
        looseItems,
        attachments: [],
        looseDirty: true,
        attachedDirty: true,
      });
    }
  }

  dispose() {
    for (const [kind, { loose, faded, attached }] of this.layers) {
      faded.geometry.dispose();
      if (isPerson(kind)) {
        loose.geometry.dispose();
        attached.geometry.dispose();
      }
      for (const mesh of [loose, faded, attached]) mesh.dispose();
    }
    this.shadows.dispose();
    this.world.removeFromParent();
    this.onBall.removeFromParent();
  }

  /** Makes every mesh draw something in the next frame, so its shaders are ready early. */
  warmUp() {
    for (const layer of this.layers.values()) {
      for (const mesh of [layer.loose, layer.faded, layer.attached])
        mesh.count = Math.max(mesh.count, 1);
      layer.looseDirty = layer.attachedDirty = true;
    }
  }

  add(item: Item) {
    const layer = this.layerOf(item);
    layer.looseItems.push(item);
    layer.looseDirty = true;
  }

  /** Sticks an item to the ball at the side where it was touched. */
  attach(item: Item, direction: Vector3, ballTurn: Quaternion, animate = true) {
    const layer = this.layerOf(item);
    layer.looseItems = layer.looseItems.filter((other) => other !== item);
    this.ghosts.delete(item.id);
    inverse.copy(ballTurn).invert();
    const { height, shape } = kindOf(item.kind);
    layer.attachments.push({
      item,
      direction: direction.clone().normalize().applyQuaternion(inverse),
      turn: inverse.clone().multiply(rotation.setFromAxisAngle(up, item.yaw)),
      size: Math.max(height, shape.type === 'round' ? shape.radius * 2 : shape.halfX * 2),
      age: animate && !this.calm ? 0 : POP_SECONDS,
    });
    layer.looseDirty = true;
    layer.attachedDirty = true;
  }

  detach(item: Item) {
    const layer = this.layerOf(item);
    layer.attachments = layer.attachments.filter((attachment) => attachment.item !== item);
    layer.attachedDirty = true;
    this.add(item);
  }

  move(item: Item) {
    this.layerOf(item).looseDirty = true;
  }

  shake(item: Item) {
    this.shaking.set(item.id, SHAKE_SECONDS);
  }

  /** Everything of a kind jumps once, the nearest first, to show that it can be swallowed now. */
  hop(kind: KindId, x: number, z: number) {
    if (this.calm) return;
    for (const item of this.layers.get(kind)?.looseItems ?? []) {
      const age = -Math.hypot(item.x - x, item.z - z) * HOP_SPREAD;
      this.hopping.set(item.id, { age, height: HOP_HEIGHT });
    }
  }

  /** A shock runs through the floor and lifts everything around, the nearest first and highest. */
  ripple(x: number, z: number, reach: number, height: number) {
    if (this.calm) return;
    const loose = [...this.layers.values()].flatMap(({ looseItems }) => looseItems);
    // A desk and what stands on it stay put, because they would jump through each other.
    const carriers = new Set(loose.map(({ support }) => support));
    for (const item of loose) {
      const distance = Math.hypot(item.x - x, item.z - z);
      if (distance > reach || item.state !== 'resting' || this.hopping.has(item.id)) continue;
      if (item.support === null && !carriers.has(item.id)) {
        this.hopping.set(item.id, {
          age: -distance * HOP_SPREAD,
          height: height * (1 - distance / reach),
        });
      }
    }
  }

  /** Lets things between the camera and the ball fade, so nothing hides the player. */
  revealBall(camera: Vector3, ball: Vector3, radius: number, dt: number) {
    const step = this.calm ? 1 : dt * GHOST_SPEED;
    for (const layer of this.layers.values()) {
      for (const item of layer.looseItems) {
        const wanted = hidesBall(item, camera, ball, radius) ? 1 : 0;
        const before = this.ghosts.get(item.id) ?? 0;
        if (wanted === before) continue;
        const now = wanted > before ? Math.min(before + step, 1) : Math.max(before - step, 0);
        if (now === 0) this.ghosts.delete(item.id);
        else this.ghosts.set(item.id, now);
        layer.looseDirty = true;
      }
    }
  }

  update(ballRadius: number, ball: { x: number; z: number }, dt: number) {
    this.time += dt;
    const resized = Math.abs(ballRadius - this.radius) > ballRadius * 0.002;
    if (resized) this.radius = ballRadius;
    for (const [id, left] of this.shaking) {
      if (left <= 0) this.shaking.delete(id);
      else this.shaking.set(id, left - dt);
    }
    for (const [id, hop] of this.hopping) {
      if (hop.age > HOP_SECONDS) this.hopping.delete(id);
      else hop.age += dt;
    }

    this.shadows.begin();
    this.shadows.addBall(ball.x, ball.z, ballRadius);
    for (const [kind, layer] of this.layers) {
      const person = isPerson(kind);
      const moving =
        kind === 'calendar' ||
        layer.looseItems.some(
          ({ id, state, home }) =>
            home !== null || state === 'flying' || this.shaking.has(id) || this.hopping.has(id),
        );
      if (layer.looseDirty || moving) this.placeLoose(layer, person, dt);
      layer.looseDirty = moving;
      const popping = layer.attachments.some(({ age }) => age < POP_SECONDS);
      if (popping) for (const attachment of layer.attachments) attachment.age += dt;
      if (layer.attachedDirty || resized || popping || (person && layer.attachments.length > 0)) {
        this.placeAttached(layer, person);
        layer.attachedDirty = popping;
      }
      for (const item of layer.looseItems) this.shadows.addItem(item, this.hopHeight(item.id));
    }
    this.shadows.finish();
  }

  private layerOf(item: Item): Layer {
    const layer = this.layers.get(item.kind);
    if (!layer) throw new Error(`No mesh for ${item.kind}`);
    return layer;
  }

  private hopHeight(id: number) {
    const hop = this.hopping.get(id);
    if (!hop || hop.age <= 0) return 0;
    return Math.sin(Math.min(hop.age / HOP_SECONDS, 1) * Math.PI) * hop.height;
  }

  private placeLoose({ loose, faded, looseItems }: Layer, person: boolean, dt: number) {
    loose.count = faded.count = 0;
    for (const item of looseItems) {
      const ghost = this.ghosts.get(item.id) ?? 0;
      const mesh = ghost > 0 ? faded : loose;
      const index = mesh.count++;
      if (ghost > 0) ghostOf(faded).setX(index, ghost).needsUpdate = true;
      const speed = person && item.state === 'resting' ? Math.hypot(item.vx, item.vz) : 0;
      const phase = this.time * (4 + speed * 3.4) + item.id;
      const shake = this.shaking.get(item.id) ?? 0;
      const tremble = Math.sin(shake * 70) * shake * 0.22;
      const tumble = item.state === 'flying' ? item.y * 3 : 0;
      const hop = this.hopHeight(item.id);
      euler.set(tumble + tremble + speed * 0.05, item.yaw, tremble, 'YXZ');
      position.set(
        item.x,
        item.y + hop + Math.abs(Math.sin(phase)) * Math.min(speed, 2) * 0.05,
        item.z,
      );
      // Extensions are the power-up of the game, so they float and spin.
      if (item.kind === 'calendar' && item.state === 'resting' && !this.calm) {
        position.y += 0.18 + Math.sin(this.time * 3 + item.id) * 0.06;
        euler.y += this.time * 1.8;
      }
      const stretch = 1 + hop * 0.35;
      scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
      mesh.setMatrixAt(index, matrix.compose(position, rotation.setFromEuler(euler), scale));
      if (person) this.setGait(mesh, index, phase, Math.min(speed * 0.4, 0.95), item, speed, dt);
    }
    loose.instanceMatrix.needsUpdate = faded.instanceMatrix.needsUpdate = true;
  }

  private setGait(
    mesh: InstancedMesh,
    index: number,
    phase: number,
    stride: number,
    item: Item,
    speed: number,
    dt: number,
  ) {
    const wanted = item.kind !== 'procurement' && speed > PANIC_SPEED ? 1 : 0;
    const before = this.panic.get(item.id) ?? 0;
    const arms = before + (wanted - before) * (1 - Math.exp(-12 * dt));
    this.panic.set(item.id, arms);
    gaitOf(mesh).setXYZ(index, phase, stride, arms).needsUpdate = true;
  }

  private placeAttached({ attached, attachments }: Layer, person: boolean) {
    attachments.forEach(({ item, direction, turn, size, age }, index) => {
      rotation.copy(turn);
      if (person) {
        const angle = Math.sin(this.time * 11 + item.id) * 0.14;
        rotation.multiply(wiggle.setFromEuler(euler.set(0, 0, angle, 'XYZ')));
        const { stride, arms } = ON_BALL_GAIT;
        gaitOf(attached).setXYZ(index, this.time * 14 + item.id, stride, arms).needsUpdate = true;
      }
      const popped = Math.min(age / POP_SECONDS, 1);
      const bulge = Math.sin(popped * Math.PI) * 0.4;
      const zoom = Math.min(Math.max((this.radius * SMALLEST_SHARE) / size, 1), LARGEST_ZOOM);
      const shown = (1 + (zoom - 1) * popped) * (1 + bulge);
      offset.set(0, (-kindOf(item.kind).height / 2) * shown, 0).applyQuaternion(rotation);
      position
        .copy(direction)
        .multiplyScalar(this.radius * (0.98 + (1 - popped) ** 2 * 0.3))
        .add(offset);
      attached.setMatrixAt(index, matrix.compose(position, rotation, scale.setScalar(shown)));
    });
    attached.count = attachments.length;
    attached.instanceMatrix.needsUpdate = true;
  }
}

const gaitOf = (mesh: InstancedMesh) =>
  mesh.geometry.getAttribute('gait') as InstancedBufferAttribute;

const ghostOf = (mesh: InstancedMesh) =>
  mesh.geometry.getAttribute('ghost') as InstancedBufferAttribute;

const perInstance = (capacity: number, size: number) =>
  new InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(DynamicDrawUsage);

function createMesh(kind: KindId, material: Material, capacity: number, fades = false) {
  let geometry = geometryOf(kind);
  const walks = isPerson(kind);
  if (walks || fades) geometry = geometry.clone();
  if (walks) geometry.setAttribute('gait', perInstance(capacity, 3));
  if (fades) geometry.setAttribute('ghost', perInstance(capacity, 1));
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.count = 0;
  mesh.castShadow = kindOf(kind).height > LOWEST_CASTER;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
