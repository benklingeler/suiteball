import {
  type BufferGeometry,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { KIND_IDS, type KindId, kindOf } from '../game/catalog';
import type { Item } from '../game/layout';
import { buildProp } from './props';

const SPARE_SLOTS = 2;
const SHAKE_SECONDS = 0.35;
/** Small things on a big ball are drawn larger, so the ball never looks bare. */
const SMALLEST_SHARE = 0.36;
const LARGEST_ZOOM = 2.6;

interface Attachment {
  item: Item;
  direction: Vector3;
  turn: Quaternion;
  size: number;
}

interface Layer {
  loose: InstancedMesh;
  attached: InstancedMesh;
  looseItems: Item[];
  attachments: Attachment[];
  looseDirty: boolean;
  attachedDirty: boolean;
}

const up = new Vector3(0, 1, 0);
const position = new Vector3();
const offset = new Vector3();
const rotation = new Quaternion();
const wiggle = new Quaternion();
const euler = new Euler();
const scale = new Vector3(1, 1, 1);
const zoomed = new Vector3();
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

/** Draws every item with two instanced meshes per kind: one on the floor, one on the ball. */
export class ItemsView {
  readonly world = new Group();
  /** Child of the rolling ball. */
  readonly onBall = new Group();
  private readonly layers = new Map<KindId, Layer>();
  private readonly shaking = new Map<number, number>();
  private radius = 0;
  private time = 0;

  constructor(items: readonly Item[], looseMaterial: Material, attachedMaterial: Material) {
    for (const kind of KIND_IDS) {
      const looseItems = items.filter((item) => item.kind === kind);
      const capacity = looseItems.length + SPARE_SLOTS;
      const loose = createMesh(kind, looseMaterial, capacity);
      const attached = createMesh(kind, attachedMaterial, capacity);
      this.world.add(loose);
      this.onBall.add(attached);
      this.layers.set(kind, {
        loose,
        attached,
        looseItems,
        attachments: [],
        looseDirty: true,
        attachedDirty: true,
      });
    }
  }

  dispose() {
    for (const { loose, attached } of this.layers.values()) {
      loose.dispose();
      attached.dispose();
    }
    this.world.removeFromParent();
    this.onBall.removeFromParent();
  }

  add(item: Item) {
    const layer = this.layerOf(item);
    layer.looseItems.push(item);
    layer.looseDirty = true;
  }

  /** Sticks an item to the ball at the side where it was touched. */
  attach(item: Item, direction: Vector3, ballTurn: Quaternion) {
    const layer = this.layerOf(item);
    layer.looseItems = layer.looseItems.filter((other) => other !== item);
    inverse.copy(ballTurn).invert();
    const { height, shape } = kindOf(item.kind);
    layer.attachments.push({
      item,
      direction: direction.clone().normalize().applyQuaternion(inverse),
      turn: inverse.clone().multiply(rotation.setFromAxisAngle(up, item.yaw)),
      size: Math.max(height, shape.type === 'round' ? shape.radius * 2 : shape.halfX * 2),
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

  update(ballRadius: number, dt: number) {
    this.time += dt;
    const resized = Math.abs(ballRadius - this.radius) > ballRadius * 0.002;
    if (resized) this.radius = ballRadius;
    for (const [id, left] of this.shaking) {
      if (left <= 0) this.shaking.delete(id);
      else this.shaking.set(id, left - dt);
    }
    for (const [kind, layer] of this.layers) {
      const isPerson = kindOf(kind).person ?? false;
      const moving =
        isPerson ||
        layer.looseItems.some((item) => item.state === 'flying' || this.shaking.has(item.id));
      if (layer.looseDirty || moving) this.placeLoose(layer, isPerson);
      layer.looseDirty = moving;
      if (layer.attachedDirty || resized || (isPerson && layer.attachments.length > 0)) {
        this.placeAttached(layer, isPerson);
        layer.attachedDirty = false;
      }
    }
  }

  private layerOf(item: Item): Layer {
    const layer = this.layers.get(item.kind);
    if (!layer) throw new Error(`No mesh for ${item.kind}`);
    return layer;
  }

  private placeLoose({ loose, looseItems }: Layer, isPerson: boolean) {
    looseItems.forEach((item, index) => {
      const speed = isPerson && item.state === 'resting' ? Math.hypot(item.vx, item.vz) : 0;
      const stride = Math.sin(this.time * (5 + speed * 2.4) + item.id);
      const sway = Math.min(speed, 1.5) * 0.09 * stride;
      const shake = this.shaking.get(item.id) ?? 0;
      const tremble = Math.sin(shake * 70) * shake * 0.22;
      const tumble = item.state === 'flying' ? item.y * 3 : 0;
      euler.set(tumble + tremble, item.yaw, sway + tremble, 'YXZ');
      position.set(item.x, item.y + Math.abs(stride) * Math.min(speed, 2) * 0.05, item.z);
      loose.setMatrixAt(index, matrix.compose(position, rotation.setFromEuler(euler), scale));
    });
    loose.count = looseItems.length;
    loose.instanceMatrix.needsUpdate = true;
  }

  private placeAttached({ attached, attachments }: Layer, isPerson: boolean) {
    let index = 0;
    for (const { item, direction, turn, size } of attachments) {
      rotation.copy(turn);
      if (isPerson) {
        const angle = Math.sin(this.time * 11 + item.id) * 0.22;
        rotation.multiply(wiggle.setFromEuler(euler.set(0, 0, angle, 'XYZ')));
      }
      const zoom = Math.min(Math.max((this.radius * SMALLEST_SHARE) / size, 1), LARGEST_ZOOM);
      offset.set(0, (-kindOf(item.kind).height / 2) * zoom, 0).applyQuaternion(rotation);
      position
        .copy(direction)
        .multiplyScalar(this.radius * 0.98)
        .add(offset);
      attached.setMatrixAt(index, matrix.compose(position, rotation, zoomed.setScalar(zoom)));
      index++;
    }
    attached.count = index;
    attached.instanceMatrix.needsUpdate = true;
  }
}

function createMesh(kind: KindId, material: Material, capacity: number) {
  const mesh = new InstancedMesh(geometryOf(kind), material, capacity);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.count = 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
