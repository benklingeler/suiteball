import { type KindId, kindOf } from './catalog';
import { type Footprint, overlap } from './geometry';
import { between, createRng, pick, type Rng } from './rng';

export const ROOM = { halfX: 28, halfZ: 20 } as const;
export const START = { x: 0, z: 8 } as const;

export interface Area {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const ZONES = {
  floor: { minX: -9, maxX: 10, minZ: -7, maxZ: 19 },
  desks: { minX: -27, maxX: -10, minZ: -7, maxZ: 19 },
  meeting: { minX: -27, maxX: -11, minZ: -19, maxZ: -9 },
  cmo: { minX: -9, maxX: 9, minZ: -19.5, maxZ: -10 },
  servers: { minX: 11, maxX: 27.5, minZ: -19.5, maxZ: -9 },
  expo: { minX: 12, maxX: 27, minZ: -7, maxZ: 6 },
  kitchen: { minX: 12, maxX: 27.5, minZ: 8, maxZ: 19.5 },
} as const satisfies Record<string, Area>;

export type ItemState = 'resting' | 'flying' | 'stuck';

export interface Item extends Footprint {
  id: number;
  kind: KindId;
  name: string;
  cost: number;
  y: number;
  yaw: number;
  state: ItemState;
  /** Id of the item it stands on. */
  support: number | null;
  /** Where a person walks around. */
  home: Area | null;
  vx: number;
  vy: number;
  vz: number;
  /** Seconds until the ball can swallow it again. */
  immune: number;
}

interface Placement {
  y?: number;
  yaw?: number;
  support?: Item;
  home?: Area;
}

const isQuarterTurned = (yaw: number) => Math.abs(Math.sin(yaw)) > 0.7;

class LayoutBuilder {
  readonly items: Item[] = [];

  constructor(readonly rng: Rng) {}

  add(kindId: KindId, x: number, z: number, placement: Placement = {}): Item {
    const kind = kindOf(kindId);
    const yaw = placement.yaw ?? 0;
    const turned = isQuarterTurned(yaw);
    const { shape } = kind;
    const item: Item = {
      id: this.items.length,
      kind: kindId,
      name: pick(this.rng, kind.names),
      cost: Math.round(between(this.rng, kind.cost[0], kind.cost[1]) / 10) * 10,
      x,
      z,
      radius: shape.type === 'round' ? shape.radius : 0,
      halfX: shape.type === 'box' ? (turned ? shape.halfZ : shape.halfX) : 0,
      halfZ: shape.type === 'box' ? (turned ? shape.halfX : shape.halfZ) : 0,
      y: placement.y ?? 0,
      yaw,
      state: 'resting',
      support: placement.support?.id ?? null,
      home: placement.home ?? null,
      vx: 0,
      vy: 0,
      vz: 0,
      immune: 0,
    };
    this.items.push(item);
    return item;
  }

  /** Puts something on top of a desk, table or counter, at an offset from its centre. */
  putOn(support: Item, kindId: KindId, offsetX: number, offsetZ: number, yaw = 0) {
    this.add(kindId, support.x + offsetX, support.z + offsetZ, {
      y: kindOf(support.kind).height,
      yaw,
      support,
    });
  }

  isFree(x: number, z: number, radius: number): boolean {
    return this.items.every((item) => item.y > 0 || overlap(x, z, radius, item) === null);
  }

  scatter(kindId: KindId, count: number, area: Area, placement: Placement = {}) {
    const { shape } = kindOf(kindId);
    const radius = shape.type === 'round' ? shape.radius : Math.hypot(shape.halfX, shape.halfZ);
    for (let placed = 0, tries = 0; placed < count && tries < count * 60; tries++) {
      const x = between(this.rng, area.minX + radius, area.maxX - radius);
      const z = between(this.rng, area.minZ + radius, area.maxZ - radius);
      if (!this.isFree(x, z, radius + 0.12)) continue;
      this.add(kindId, x, z, { yaw: this.rng() * Math.PI * 2, ...placement });
      placed++;
    }
  }

  trail(kindId: KindId, count: number, from: [number, number], to: [number, number], bend = 0) {
    for (let index = 0; index < count; index++) {
      const t = count === 1 ? 0 : index / (count - 1);
      const swing = Math.sin(t * Math.PI) * bend;
      const x = from[0] + (to[0] - from[0]) * t + swing;
      const z = from[1] + (to[1] - from[1]) * t;
      if (this.isFree(x, z, 0.1)) this.add(kindId, x, z, { yaw: this.rng() * Math.PI * 2 });
    }
  }

  ring(kindId: KindId, count: number, x: number, z: number, radius: number) {
    for (let index = 0; index < count; index++) {
      const angle = (index / count) * Math.PI * 2;
      this.add(kindId, x + Math.cos(angle) * radius, z + Math.sin(angle) * radius, { yaw: -angle });
    }
  }
}

const FACING_BACK = Math.PI;
const QUARTER = Math.PI / 2;

function buildFloor(b: LayoutBuilder) {
  b.trail('cookie', 9, [0, 6], [0, -1], 1.2);
  b.trail('tag', 8, [-3, 9], [-7.5, 3], -1);
  b.trail('sticky', 8, [3, 9], [8, 3], 1);
  b.ring('cookie', 10, -4.5, -2.5, 1.1);
  b.ring('tag', 10, 5.5, -3, 1.1);
  b.ring('envelope', 8, 0, 15.5, 1.3);
  b.ring('envelope', 7, 0, -4.5, 0.9);
  b.add('calendar', 0, 15.5);
  b.add('target', -4.5, -2.5);
  b.add('funnel', 5.5, -3);
  b.scatter('plant', 4, ZONES.floor);
  b.scatter('marketer', 4, ZONES.floor, { home: ZONES.floor });
  b.scatter('magnet', 7, ZONES.floor);
  b.scatter('funnel', 5, ZONES.floor);
  b.scatter('app', 10, ZONES.floor);
  b.scatter('laptop', 3, ZONES.floor);
  b.scatter('mug', 8, ZONES.floor);
  b.scatter('envelope', 14, ZONES.floor);
  b.scatter('cookie', 24, ZONES.floor);
  b.scatter('sticky', 24, ZONES.floor);
  b.scatter('tag', 22, ZONES.floor);
}

function buildDesk(b: LayoutBuilder, x: number, z: number, yaw: number) {
  const side = yaw === 0 ? 1 : -1;
  const desk = b.add('desk', x, z, { yaw });
  b.putOn(desk, b.rng() < 0.75 ? 'monitor' : 'crystal', -0.35 * side, -0.12 * side, yaw);
  b.putOn(desk, b.rng() < 0.6 ? 'laptop' : 'app', 0.4 * side, 0.05 * side, yaw);
  b.putOn(desk, 'mug', 0.75 * side, 0.3 * side, yaw);
  b.putOn(desk, 'sticky', 0.05 * side, 0.32 * side, yaw);
  b.add('chair', x + between(b.rng, -0.3, 0.3), z + 1.05 * side, { yaw });
}

function buildDesks(b: LayoutBuilder) {
  for (const x of [-24.5, -19, -13.5]) {
    for (const z of [-3, 5, 13]) {
      buildDesk(b, x, z, 0);
      buildDesk(b, x, z - 1, FACING_BACK);
    }
  }
  b.add('whiteboard', -27.2, 1, { yaw: QUARTER });
  b.add('whiteboard', -27.2, 9, { yaw: QUARTER });
  b.add('cooler', -27.3, 17);
  b.scatter('plant', 4, ZONES.desks);
  b.scatter('marketer', 6, ZONES.desks, { home: ZONES.desks });
  b.scatter('bucket', 5, ZONES.desks);
  b.scatter('target', 4, ZONES.desks);
  b.scatter('megaphone', 3, ZONES.desks);
  b.scatter('magnet', 6, ZONES.desks);
  b.scatter('funnel', 5, ZONES.desks);
  b.scatter('calendar', 1, ZONES.desks);
  b.scatter('app', 6, ZONES.desks);
  b.scatter('envelope', 14, ZONES.desks);
  b.scatter('sticky', 18, ZONES.desks);
  b.scatter('tag', 14, ZONES.desks);
}

function buildMeeting(b: LayoutBuilder) {
  const table = b.add('table', -19, -14);
  for (const offset of [-1.5, -0.5, 0.5, 1.5]) {
    b.add('chair', -19 + offset, -12.5, { yaw: 0 });
    b.add('chair', -19 + offset, -15.5, { yaw: FACING_BACK });
    b.putOn(table, 'laptop', offset, 0.45);
    b.putOn(table, 'mug', offset + 0.35, -0.5);
  }
  b.add('whiteboard', -19, -19.3);
  b.add('whiteboard', -14.5, -19.3);
  b.add('sofa', -25.5, -18.8);
  b.add('cooler', -27.3, -10);
  b.scatter('plant', 2, ZONES.meeting);
  b.scatter('consultant', 4, ZONES.meeting, { home: ZONES.meeting });
  b.scatter('crystal', 2, ZONES.meeting);
  b.scatter('calendar', 1, ZONES.meeting);
  b.scatter('funnel', 3, ZONES.meeting);
  b.scatter('sticky', 12, ZONES.meeting);
}

function buildCmoOffice(b: LayoutBuilder) {
  for (const x of [-7.8, -5.3, 5.3, 7.8]) b.add('glass', x, -10);
  for (const z of [-11.4, -13.9, -16.4]) {
    b.add('glass', -9.1, z, { yaw: QUARTER });
    b.add('glass', 9.1, z, { yaw: QUARTER });
  }
  const desk = b.add('desk', 0, -15.5);
  b.putOn(desk, 'trophy', -0.6, 0);
  b.putOn(desk, 'trophy', 0, 0);
  b.putOn(desk, 'trophy', 0.6, 0);
  b.add('cmo', 0, -17.5, { home: { minX: -6, maxX: 6, minZ: -18.5, maxZ: -12 } });
  b.add('sofa', -6.6, -18.7);
  b.add('sofa', 6.6, -18.7);
  b.add('plant', -8.3, -10.9);
  b.add('plant', 8.3, -10.9);
  for (const x of [-3.5, -2.7, 2.7, 3.5]) b.add('trophy', x, -19.2);
  b.ring('calendar', 1, 3.5, -13, 0);
  b.scatter('magnet', 3, ZONES.cmo);
  b.scatter('megaphone', 2, ZONES.cmo);
}

function buildServerRoom(b: LayoutBuilder) {
  for (const z of [-11.5, -14.5]) {
    for (const x of [13.5, 14.8, 16.1, 17.4]) b.add('rack', x, z);
  }
  b.add('erp', 25.2, -17.6);
  b.add('silo', 21.6, -18.2);
  b.add('silo', 18.9, -18.2);
  b.add('silo', 26.2, -13.8);
  b.scatter('bucket', 9, ZONES.servers);
  b.scatter('crystal', 3, ZONES.servers);
  b.scatter('chatbot', 2, ZONES.servers);
  b.scatter('cookie', 16, ZONES.servers);
  b.scatter('tag', 12, ZONES.servers);
}

function buildExpo(b: LayoutBuilder) {
  b.add('billboard', 27.2, -3.5, { yaw: -QUARTER });
  b.add('billboard', 27.2, 2.8, { yaw: -QUARTER });
  for (const z of [-5, 0, 4.5]) {
    const counter = b.add('counter', 24, z, { yaw: QUARTER });
    b.putOn(counter, 'crystal', 0, -0.6);
    b.putOn(counter, 'app', 0, 0);
    b.putOn(counter, 'magnet', 0, 0.6);
  }
  b.scatter('chatbot', 5, ZONES.expo);
  b.scatter('trial', 9, ZONES.expo, { yaw: 0 });
  b.scatter('consultant', 2, ZONES.expo, { home: ZONES.expo });
  b.scatter('marketer', 2, ZONES.expo, { home: ZONES.expo });
  b.scatter('megaphone', 7, ZONES.expo);
  b.scatter('target', 6, ZONES.expo);
  b.scatter('magnet', 6, ZONES.expo);
  b.scatter('funnel', 6, ZONES.expo);
  b.scatter('app', 6, ZONES.expo);
  b.scatter('calendar', 1, ZONES.expo);
  b.scatter('sticky', 8, ZONES.expo);
}

function buildKitchen(b: LayoutBuilder) {
  for (const x of [16, 18.3, 20.6]) {
    const counter = b.add('counter', x, 19.3, { yaw: FACING_BACK });
    b.putOn(counter, x === 18.3 ? 'coffee' : 'trophy', 0, 0, FACING_BACK);
    b.putOn(counter, 'mug', -0.7, -0.1);
    b.putOn(counter, 'mug', 0.7, -0.1);
  }
  b.add('sofa', 26.8, 13.5, { yaw: -QUARTER });
  b.add('cooler', 13, 19.3);
  b.add('coffee', 23.5, 19.2, { yaw: FACING_BACK });
  b.ring('chair', 5, 19, 13, 1.5);
  b.ring('cookie', 16, 19, 13, 2.9);
  b.add('trial', 19, 13);
  b.scatter('plant', 2, ZONES.kitchen);
  b.scatter('marketer', 2, ZONES.kitchen, { home: ZONES.kitchen });
  b.scatter('calendar', 1, ZONES.kitchen);
  b.scatter('mug', 14, ZONES.kitchen);
  b.scatter('cookie', 34, ZONES.kitchen);
}

export function buildLayout(seed: number): Item[] {
  const builder = new LayoutBuilder(createRng(seed));
  buildDesks(builder);
  buildMeeting(builder);
  buildCmoOffice(builder);
  buildServerRoom(builder);
  buildExpo(builder);
  buildKitchen(builder);
  buildFloor(builder);
  builder.items
    .filter((item) => Math.hypot(item.x - START.x, item.z - START.z) < 1 && item.y === 0)
    .forEach((item) => {
      item.z += 1.4;
    });
  return builder.items;
}

export const PROCUREMENT_ENTRANCES: readonly [number, number][] = [
  [11, 7],
  [-10, -8.3],
];
