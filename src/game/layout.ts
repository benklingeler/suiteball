import { type KindId, kindOf } from './catalog';
import { type Footprint, overlap } from './geometry';
import { between, createRng, pick, type Rng } from './rng';

export const ROOM = { halfX: 34, halfZ: 24 } as const;
export const START = { x: 0, z: 8 } as const;

export interface Area {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const ZONES = {
  floor: { minX: -11, maxX: 13, minZ: -9, maxZ: 23 },
  desks: { minX: -33, maxX: -12, minZ: -8.5, maxZ: 10 },
  studio: { minX: -33, maxX: -14, minZ: 12, maxZ: 23.5 },
  meeting: { minX: -33, maxX: -14, minZ: -23.5, maxZ: -11 },
  cmo: { minX: -10, maxX: 10, minZ: -23.5, maxZ: -12 },
  servers: { minX: 13, maxX: 33.5, minZ: -23.5, maxZ: -11 },
  expo: { minX: 15, maxX: 33, minZ: -8.5, maxZ: 7 },
  kitchen: { minX: 15, maxX: 33.5, minZ: 9.5, maxZ: 23.5 },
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
  /** Where a person or an AI agent moves around. */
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

export class LayoutBuilder {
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

  /** Scatters several kinds in the same area. */
  scatterAll(area: Area, counts: Partial<Record<KindId, number>>) {
    for (const [kind, count] of Object.entries(counts)) this.scatter(kind as KindId, count, area);
  }

  /** People and AI agents who stay in their part of the office. */
  populate(area: Area, counts: Partial<Record<KindId, number>>) {
    for (const [kind, count] of Object.entries(counts))
      this.scatter(kind as KindId, count, area, { home: area });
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
  b.trail('tag', 8, [-3, 9], [-8, 3], -1);
  b.trail('utm', 8, [3, 9], [9, 3], 1);
  b.trail('envelope', 7, [2.5, 13], [11, 16], 0);
  b.ring('cookie', 10, -5, -3.5, 1.2);
  b.ring('tag', 10, 6.5, -4, 1.3);
  b.ring('envelope', 8, 0, 17.5, 1.4);
  b.ring('envelope', 7, 0, -5.5, 1);
  b.ring('utm', 9, -7.5, 14, 1.3);
  b.add('calendar', 0, 17.5);
  b.add('target', -5, -3.5);
  b.add('funnel', 6.5, -4);
  b.add('magnet', -7.5, 14);
  b.scatter('plant', 5, ZONES.floor);
  b.populate(ZONES.floor, { marketer: 6, agent: 3 });
  b.scatterAll(ZONES.floor, {
    magnet: 5,
    funnel: 5,
    abtest: 5,
    crm: 3,
    laptop: 3,
    seo: 8,
    like: 8,
    app: 9,
    mug: 7,
    envelope: 12,
    cookie: 26,
    utm: 22,
    tag: 22,
  });
}

function buildDesk(b: LayoutBuilder, x: number, z: number, yaw: number) {
  const side = yaw === 0 ? 1 : -1;
  const desk = b.add('desk', x, z, { yaw });
  b.putOn(desk, b.rng() < 0.75 ? 'monitor' : 'crystal', -0.35 * side, -0.12 * side, yaw);
  b.putOn(desk, b.rng() < 0.6 ? 'laptop' : 'app', 0.4 * side, 0.05 * side, yaw);
  b.putOn(desk, 'mug', 0.75 * side, 0.3 * side, yaw);
  b.putOn(desk, 'utm', 0.05 * side, 0.28 * side, yaw);
  b.add('chair', x + between(b.rng, -0.3, 0.3), z + 1.05 * side, { yaw });
}

function buildDesks(b: LayoutBuilder) {
  for (const x of [-30, -25, -20, -15]) {
    for (const z of [-3.5, 4.5]) {
      buildDesk(b, x, z, 0);
      buildDesk(b, x, z - 1, FACING_BACK);
    }
  }
  b.add('whiteboard', -33.2, 0.5, { yaw: QUARTER });
  b.add('whiteboard', -33.2, 8.5, { yaw: QUARTER });
  b.add('cooler', -33.3, -8);
  b.scatter('plant', 4, ZONES.desks);
  b.populate(ZONES.desks, { marketer: 7, agent: 3 });
  b.scatterAll(ZONES.desks, {
    crm: 5,
    bucket: 4,
    target: 4,
    megaphone: 2,
    magnet: 4,
    funnel: 4,
    abtest: 4,
    calendar: 1,
    seo: 5,
    app: 5,
    envelope: 12,
    utm: 14,
    tag: 16,
  });
}

function buildStudio(b: LayoutBuilder) {
  const table = b.add('table', -26, 18);
  for (const offset of [-1.3, 0, 1.3]) {
    b.putOn(table, 'podcast', offset, 0.1);
    b.add('chair', -26 + offset, 19.6, { yaw: 0 });
  }
  b.putOn(table, 'laptop', -0.65, -0.45, FACING_BACK);
  b.putOn(table, 'mug', 0.65, -0.4);
  b.add('sofa', -18, 22.8, { yaw: FACING_BACK });
  b.add('ringlight', -28.4, 15.6);
  b.add('ringlight', -23.6, 15.6);
  b.add('ringlight', -20.3, 22.6, { yaw: FACING_BACK });
  b.add('ringlight', -15.7, 22.6, { yaw: FACING_BACK });
  b.ring('like', 9, -18, 17, 1.7);
  b.add('podcast', -18, 17);
  b.scatter('plant', 2, ZONES.studio);
  b.populate(ZONES.studio, { marketer: 4 });
  b.scatterAll(ZONES.studio, {
    podcast: 3,
    megaphone: 4,
    laptop: 2,
    calendar: 1,
    like: 10,
    app: 5,
    cookie: 12,
  });
}

function buildMeeting(b: LayoutBuilder) {
  const table = b.add('table', -23.5, -17);
  for (const offset of [-1.5, -0.5, 0.5, 1.5]) {
    b.add('chair', -23.5 + offset, -15.5, { yaw: 0 });
    b.add('chair', -23.5 + offset, -18.5, { yaw: FACING_BACK });
    b.putOn(table, 'laptop', offset, 0.45);
    b.putOn(table, 'mug', offset + 0.35, -0.5);
  }
  b.add('whiteboard', -23.5, -23.3);
  b.add('whiteboard', -18.5, -23.3);
  b.add('sofa', -31, -22.8);
  b.add('cooler', -33.3, -12);
  b.scatter('plant', 3, ZONES.meeting);
  b.populate(ZONES.meeting, { consultant: 5, marketer: 1 });
  b.scatterAll(ZONES.meeting, { crystal: 3, crm: 3, calendar: 1, funnel: 4, abtest: 4, utm: 14 });
}

function buildCmoOffice(b: LayoutBuilder) {
  for (const x of [-8.8, -6.3, 6.3, 8.8]) b.add('glass', x, -12);
  for (const z of [-13.4, -15.9, -18.4, -20.9]) {
    b.add('glass', -10.1, z, { yaw: QUARTER });
    b.add('glass', 10.1, z, { yaw: QUARTER });
  }
  const desk = b.add('desk', 0, -19);
  b.putOn(desk, 'trophy', -0.6, 0);
  b.putOn(desk, 'trophy', 0, 0);
  b.putOn(desk, 'trophy', 0.6, 0);
  b.add('cmo', 0, -21, { home: { minX: -7, maxX: 7, minZ: -22.5, maxZ: -14 } });
  b.add('sofa', -7.4, -22.7);
  b.add('sofa', 7.4, -22.7);
  b.add('plant', -9.3, -12.9);
  b.add('plant', 9.3, -12.9);
  for (const x of [-4.1, -3.3, 3.3, 4.1]) b.add('trophy', x, -23.2);
  b.ring('calendar', 1, 3.5, -15.5, 0);
  b.scatterAll(ZONES.cmo, { magnet: 3, megaphone: 2, podcast: 1 });
}

function buildServerRoom(b: LayoutBuilder) {
  for (const z of [-14, -17.2]) {
    for (const x of [15.8, 17.1, 18.4, 19.7]) b.add('rack', x, z);
  }
  b.add('erp', 31, -21.5);
  b.add('silo', 26.6, -22.2);
  b.add('silo', 23.7, -22.2);
  b.add('silo', 32.2, -16.8);
  b.populate(ZONES.servers, { agent: 3 });
  b.scatterAll(ZONES.servers, {
    bucket: 9,
    crystal: 4,
    chatbot: 3,
    crm: 3,
    calendar: 1,
    cookie: 20,
    tag: 16,
  });
}

function buildExpo(b: LayoutBuilder) {
  b.add('billboard', 33.2, -4.5, { yaw: -QUARTER });
  b.add('billboard', 33.2, 2.8, { yaw: -QUARTER });
  for (const z of [-6, -0.5, 5]) {
    const counter = b.add('counter', 29.5, z, { yaw: QUARTER });
    b.putOn(counter, 'crystal', 0, -0.6);
    b.putOn(counter, 'app', 0, 0);
    b.putOn(counter, 'magnet', 0, 0.6);
  }
  b.scatter('chatbot', 6, ZONES.expo);
  b.scatter('trial', 9, ZONES.expo, { yaw: 0 });
  b.populate(ZONES.expo, { consultant: 3, marketer: 3, agent: 2 });
  b.scatterAll(ZONES.expo, {
    megaphone: 6,
    target: 6,
    magnet: 4,
    funnel: 5,
    abtest: 4,
    seo: 6,
    app: 6,
    like: 6,
    calendar: 1,
    utm: 10,
  });
}

function buildKitchen(b: LayoutBuilder) {
  for (const x of [19, 21.3, 23.6]) {
    const counter = b.add('counter', x, 23.3, { yaw: FACING_BACK });
    b.putOn(counter, x === 21.3 ? 'coffee' : 'trophy', 0, 0, FACING_BACK);
    b.putOn(counter, 'mug', -0.7, -0.1);
    b.putOn(counter, 'mug', 0.7, -0.1);
  }
  b.add('sofa', 32.8, 16.5, { yaw: -QUARTER });
  b.add('cooler', 16, 23.3);
  b.add('coffee', 26.5, 23.2, { yaw: FACING_BACK });
  b.add('coffee', 30, 23.2, { yaw: FACING_BACK });
  b.ring('chair', 5, 23, 16.5, 1.5);
  b.ring('cookie', 16, 23, 16.5, 2.9);
  b.add('trial', 23, 16.5);
  b.scatter('plant', 3, ZONES.kitchen);
  b.populate(ZONES.kitchen, { marketer: 4 });
  b.scatterAll(ZONES.kitchen, { calendar: 1, mug: 12, cookie: 36 });
}

export function buildLayout(seed: number): Item[] {
  const builder = new LayoutBuilder(createRng(seed));
  buildDesks(builder);
  buildStudio(builder);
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
  [14, 8.3],
  [-12, -10],
  [-12.8, 11],
];
