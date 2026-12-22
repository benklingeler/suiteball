import { type Kind, type KindId, kindOf, UNLOCK_ORDER } from './catalog';
import { overlap, sliceRadius } from './geometry';
import { type Area, buildLayout, type Item, PROCUREMENT_ENTRANCES, ROOM, START } from './layout';
import { between, createRng, type Rng } from './rng';

export const STEP = 1 / 60;
export const QUARTER_SECONDS = 150;
export const START_RADIUS = 0.28;
export const DASH_COOLDOWN = 2.5;
export const EXTENSION_SECONDS = 5;

const GRAVITY = 14;
const FULL_ROOM: Area = {
  minX: -ROOM.halfX,
  maxX: ROOM.halfX,
  minZ: -ROOM.halfZ,
  maxZ: ROOM.halfZ,
};
const PROCUREMENT_ARRIVALS = [35, 70, 100];
/** Somebody who protects the CMO as soon as the ball is big enough for the hunt. */
const SECURITY_DELAY = 1;
/** Auditors who come when the CMO is gone, and the seconds until they do. */
export const AUDITORS = 3;
const AUDIT_DELAY = 3;
export const MOST_VISITORS = PROCUREMENT_ARRIVALS.length + 1 + AUDITORS;
/** They keep up with a growing ball, which gets faster as well. */
const PROCUREMENT_SPEED = 1.8;
const PROCUREMENT_SPEED_PER_RADIUS = 1.1;
/** Seconds without a chase after cancelling contracts. Every visit buys a longer break. */
const PROCUREMENT_REST = 14;
const PROCUREMENT_EXTRA_REST = 8;
/** Seconds of a chase, and of the break after giving up. */
const PROCUREMENT_STAMINA = 9;
const PROCUREMENT_BREATHER = 5;
/** Share of the ball volume a single visit from procurement can cost. */
const PROCUREMENT_CUT = 0.1;
const MAX_CANCELLED = 10;
/** The CMO sprints away at this share of the ball's speed and then has to catch some breath. */
const CMO_SPRINT = 0.8;
const CMO_JOG = 0.38;
const CMO_SPRINT_SECONDS = 3.6;
const CMO_BREATH_SECONDS = 1.4;
const CMO_CAUTION = 7;
/** Seconds of the effects of swallowed tools. */
export const BOOST_SECONDS = { magnet: 3.5, coffee: 4 } as const;
/** A machine keeps you awake for longer than a mug. */
const MACHINE_COFFEE_SECONDS = 9;
const COFFEE_SPEED = 1.22;
/** Metres from the surface of the ball in which a magnet works. */
const MAGNET_REACH = 2.4;
/** Seconds until the next catch before a bundle is over. */
export const BUNDLE_SECONDS = 1.6;
/** Every time a bundle grows by this many tools, the dash is ready again. */
export const BUNDLE_STEP = 10;
const ESCAPE_ROUTES = 16;
/** Things this much too big can still be pushed, so they never trap the ball. */
const PUSHABLE = 1.35;
/** Share of the speed lost per step while pushing. */
const PUSH_DRAG = 0.12;
const BUMP_PAUSE = 0.35;
const ERP_EPILOGUE_SECONDS = 2.5;

export interface Input {
  /** Steering to the right, -1 to 1, as seen by the camera. */
  x: number;
  /** Forward, -1 to 1. */
  y: number;
  dash: boolean;
}

/** Share of its volume that a tool adds to the ball. It decides how long a round stays exciting. */
const SMALL_TOOL_GROWTH = 0.6;
const LARGE_TOOL_GROWTH = 0.78;
const LARGE_FROM = 0.9;

const growthOf = ({ growth, need }: Kind) =>
  growth * (need < LARGE_FROM ? SMALL_TOOL_GROWTH : LARGE_TOOL_GROWTH);

export type Boost = keyof typeof BOOST_SECONDS;

export type VisitReason = 'contracts' | 'security' | 'audit';

export type GameEvent =
  | { type: 'absorb'; item: Item }
  | { type: 'boost'; boost: Boost }
  | { type: 'bundle'; size: number }
  | { type: 'bump'; item: Item; speed: number }
  | { type: 'push'; item: Item }
  | { type: 'cancel'; items: Item[] }
  | { type: 'unlock'; kind: KindId }
  | { type: 'procurement'; item: Item; reason: VisitReason }
  | { type: 'dash' }
  | { type: 'end' };

interface Walker {
  targetX: number;
  targetZ: number;
  pause: number;
  /** Seconds of chasing since the last pause, or of running away. */
  chased: number;
  /** How often procurement has cancelled contracts. */
  visits: number;
}

export class Game {
  readonly items: Item[];
  /** Swallowed items, oldest first. */
  readonly stuck: Item[] = [];
  readonly ball = { x: START.x as number, z: START.z as number, vx: 0, vz: 0 };
  radius = START_RADIUS;
  /** Direction the camera looks, in radians. Zero looks towards negative z. */
  heading = 0;
  timeLeft = QUARTER_SECONDS;
  elapsed = 0;
  dashCooldown = 0;
  cost = 0;
  ended = false;
  /** Seconds left of each effect. */
  readonly boosts: Record<Boost, number> = { magnet: 0, coffee: 0 };
  /** Tools swallowed in quick succession, and the seconds left for the next one. */
  bundle = 0;
  bundleLeft = 0;

  private readonly rng: Rng;
  /** Furniture that people walk around. */
  private readonly solids: Item[];
  private readonly walkers = new Map<number, Walker>();
  private events: GameEvent[] = [];
  private unlocked = 0;
  private readonly arrivals: { at: number; reason: VisitReason }[] = PROCUREMENT_ARRIVALS.map(
    (at) => ({ at, reason: 'contracts' }),
  );
  private lastBump = Number.NEGATIVE_INFINITY;
  private epilogue: number | null = null;

  constructor(seed: number) {
    this.rng = createRng(seed + 1);
    this.items = buildLayout(seed);
    this.solids = this.items.filter(({ kind, y }) => {
      const { height, person } = kindOf(kind);
      return y === 0 && height >= 0.75 && !person;
    });
  }

  get speed() {
    return Math.hypot(this.ball.vx, this.ball.vz);
  }

  /** Without coffee. */
  private get baseSpeed() {
    return 3.6 + this.radius * 2.7;
  }

  get maxSpeed() {
    return this.baseSpeed * (this.boosts.coffee > 0 ? COFFEE_SPEED : 1);
  }

  /** What to swallow to win: first the CMO, then the ERP. */
  get goal() {
    const kind = this.has('cmo') ? 'erp' : 'cmo';
    return this.items.find((item) => item.kind === kind && item.state !== 'stuck');
  }

  has(kind: KindId) {
    return this.stuck.some((item) => item.kind === kind);
  }

  canSwallow(item: Item) {
    return this.radius >= kindOf(item.kind).need;
  }

  step(input: Input, dt = STEP): GameEvent[] {
    this.events = [];
    if (this.ended) return this.events;
    this.elapsed += dt;
    if (this.epilogue === null) this.timeLeft = Math.max(this.timeLeft - dt, 0);
    else this.epilogue -= dt;

    this.wearOff(dt);
    this.steer(input, dt);
    this.movePeople(dt);
    this.pullTools();
    this.moveFlying(dt);
    this.touchItems(dt);
    this.sendProcurement();
    this.announceUnlocks();

    if (this.timeLeft <= 0 || (this.epilogue !== null && this.epilogue <= 0)) {
      this.ended = true;
      this.events.push({ type: 'end' });
    }
    return this.events;
  }

  private wearOff(dt: number) {
    const { boosts } = this;
    boosts.magnet = Math.max(boosts.magnet - dt, 0);
    boosts.coffee = Math.max(boosts.coffee - dt, 0);
    this.bundleLeft = Math.max(this.bundleLeft - dt, 0);
    if (this.bundleLeft === 0) this.bundle = 0;
  }

  private startBoost(boost: Boost, seconds: number) {
    this.boosts[boost] = Math.max(this.boosts[boost], seconds);
    this.events.push({ type: 'boost', boost });
  }

  /** A lead magnet makes everything small enough jump towards the ball. */
  private pullTools() {
    if (this.boosts.magnet === 0) return;
    const { ball, radius } = this;
    for (const item of this.items) {
      if (item.state === 'stuck' || item.immune > 0 || !this.canSwallow(item)) continue;
      const { height, person } = kindOf(item.kind);
      if (person || height > radius * 1.3) continue;
      const dx = ball.x - item.x;
      const dz = ball.z - item.z;
      const distance = Math.hypot(dx, dz) || 1;
      if (distance > radius + MAGNET_REACH) continue;
      const speed = 3 + this.speed * 0.7;
      const lift = item.y < 0.05 ? 1.6 : item.vy;
      this.launch(item, (dx / distance) * speed, lift, (dz / distance) * speed);
    }
  }

  private steer(input: Input, dt: number) {
    const { ball } = this;
    const force = Math.min(Math.hypot(input.x, input.y), 1);
    this.heading -= input.x * 1.9 * dt;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    const directionX = input.x * cos - input.y * sin;
    const directionZ = -input.x * sin - input.y * cos;
    const { maxSpeed } = this;

    ball.vx += directionX * maxSpeed * 3.4 * dt;
    ball.vz += directionZ * maxSpeed * 3.4 * dt;

    this.dashCooldown = Math.max(this.dashCooldown - dt, 0);
    if (input.dash && this.dashCooldown === 0) {
      const length = Math.hypot(directionX, directionZ);
      const dashX = length > 0.1 ? directionX / length : -sin;
      const dashZ = length > 0.1 ? directionZ / length : -cos;
      ball.vx = dashX * maxSpeed * 2.3;
      ball.vz = dashZ * maxSpeed * 2.3;
      this.dashCooldown = DASH_COOLDOWN;
      this.events.push({ type: 'dash' });
    }

    const limit = maxSpeed * Math.max(force, 0.001);
    const { speed } = this;
    if (speed > limit) {
      const eased = limit + (speed - limit) * Math.exp(-(force > 0.05 ? 4 : 2) * dt);
      ball.vx *= eased / speed;
      ball.vz *= eased / speed;
    }

    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;
    this.keepBallInside();
  }

  private keepBallInside() {
    const { ball } = this;
    const limitX = ROOM.halfX - this.radius;
    const limitZ = ROOM.halfZ - this.radius;
    if (Math.abs(ball.x) > limitX) {
      ball.x = Math.sign(ball.x) * limitX;
      ball.vx *= -0.3;
    }
    if (Math.abs(ball.z) > limitZ) {
      ball.z = Math.sign(ball.z) * limitZ;
      ball.vz *= -0.3;
    }
  }

  private touchItems(dt: number) {
    const { ball } = this;
    for (const item of this.items) {
      if (item.state === 'stuck') continue;
      if (item.immune > 0) {
        item.immune -= dt;
        continue;
      }
      const margin = this.radius * 1.1 + item.radius + 0.1;
      if (Math.abs(ball.x - item.x) > margin + item.halfX) continue;
      if (Math.abs(ball.z - item.z) > margin + item.halfZ) continue;
      const kind = kindOf(item.kind);
      const slice = sliceRadius(this.radius, item.y + (kind.clearance ?? 0), item.y + kind.height);
      const swallowable = this.canSwallow(item);
      const reach = swallowable ? slice + 0.04 + this.radius * 0.08 : slice;
      if (slice === 0) continue;
      const contact = overlap(ball.x, ball.z, reach, item);
      if (!contact) continue;
      if (swallowable) this.absorb(item, kind);
      else if (item.kind === 'procurement') this.cancelContracts(item, contact.nx, contact.nz);
      else if (item.state === 'resting')
        this.bumpInto(item, contact.nx, contact.nz, contact.depth, dt);
    }
  }

  private absorb(item: Item, kind: Kind) {
    item.state = 'stuck';
    this.stuck.push(item);
    this.radius = Math.cbrt(this.radius ** 3 + growthOf(kind));
    this.cost += item.cost;
    this.dropContents(item);
    if (item.kind === 'calendar') this.timeLeft += EXTENSION_SECONDS;
    if (item.kind === 'cmo') {
      const audit = { at: this.elapsed + AUDIT_DELAY, reason: 'audit' } as const;
      for (let index = 0; index < AUDITORS; index++) this.arrivals.push(audit);
    }
    if (this.has('cmo') && this.has('erp')) this.epilogue ??= ERP_EPILOGUE_SECONDS;
    this.events.push({ type: 'absorb', item });
    if (item.kind === 'magnet') this.startBoost('magnet', BOOST_SECONDS.magnet);
    if (item.kind === 'mug') this.startBoost('coffee', BOOST_SECONDS.coffee);
    if (item.kind === 'coffee') this.startBoost('coffee', MACHINE_COFFEE_SECONDS);
    this.growBundle();
  }

  private growBundle() {
    this.bundle++;
    this.bundleLeft = BUNDLE_SECONDS;
    if (this.bundle % BUNDLE_STEP !== 0) return;
    this.dashCooldown = 0;
    this.events.push({ type: 'bundle', size: this.bundle });
  }

  private dropContents(support: Item) {
    for (const item of this.items) {
      if (item.support !== support.id || item.state === 'stuck') continue;
      this.launch(
        item,
        between(this.rng, -1, 1),
        between(this.rng, 1, 2.5),
        between(this.rng, -1, 1),
      );
    }
  }

  private launch(item: Item, vx: number, vy: number, vz: number, immune = 0) {
    item.state = 'flying';
    item.support = null;
    item.vx = vx;
    item.vy = vy;
    item.vz = vz;
    item.immune = immune;
  }

  private bumpInto(item: Item, nx: number, nz: number, depth: number, dt: number) {
    const { ball } = this;
    // Growing below a desk can leave the ball deep inside it, so it slides out instead of jumping.
    const push = Math.min(depth, Math.max(this.speed * dt * 1.5, 7 * dt));
    const pushable = this.canPush(item);
    if (pushable) {
      this.slide(item, -nx * push * 0.55, -nz * push * 0.55);
      ball.x += nx * push * 0.45;
      ball.z += nz * push * 0.45;
    } else {
      ball.x += nx * push;
      ball.z += nz * push;
    }
    this.keepBallInside();
    const approach = -(ball.vx * nx + ball.vz * nz);
    if (approach <= 0) return;
    const bounce = pushable ? PUSH_DRAG : 1.35;
    ball.vx += nx * approach * bounce;
    ball.vz += nz * approach * bounce;
    if (approach < 1.2 || this.elapsed - this.lastBump < BUMP_PAUSE) return;
    this.lastBump = this.elapsed;
    this.shakeOff(item, nx, nz, approach);
    this.events.push({ type: 'bump', item, speed: approach });
  }

  private canPush(item: Item) {
    const { need, person } = kindOf(item.kind);
    return item.y === 0 && !person && need <= this.radius * PUSHABLE;
  }

  private slide(item: Item, dx: number, dz: number) {
    const x = clamp(
      item.x + dx,
      item.halfX + item.radius - ROOM.halfX,
      ROOM.halfX - item.halfX - item.radius,
    );
    const z = clamp(
      item.z + dz,
      item.halfZ + item.radius - ROOM.halfZ,
      ROOM.halfZ - item.halfZ - item.radius,
    );
    for (const other of this.items) {
      if (other.support !== item.id) continue;
      other.x += x - item.x;
      other.z += z - item.z;
      this.events.push({ type: 'push', item: other });
    }
    item.x = x;
    item.z = z;
    this.events.push({ type: 'push', item });
  }

  private shakeOff(support: Item, nx: number, nz: number, speed: number) {
    let loose = Math.floor(speed / 2.2);
    for (const item of this.items) {
      if (loose === 0) return;
      if (item.support !== support.id || item.state !== 'resting') continue;
      const force = between(this.rng, 1.4, 2.4);
      const side = between(this.rng, -0.8, 0.8);
      this.launch(item, nx * force - nz * side, 2.6, nz * force + nx * side, 0.35);
      loose--;
    }
  }

  private cancelContracts(procurement: Item, nx: number, nz: number) {
    const walker = this.walkerOf(procurement);
    if (walker.pause > 0) return;
    walker.pause = PROCUREMENT_REST + walker.visits * PROCUREMENT_EXTRA_REST;
    walker.visits++;
    walker.chased = 0;
    this.ball.vx = nx * 6;
    this.ball.vz = nz * 6;
    this.bundle = this.bundleLeft = 0;

    const cancelled = this.pickContractsToCancel();
    for (const item of cancelled) {
      this.stuck.splice(this.stuck.indexOf(item), 1);
      this.cost -= item.cost;
      this.radius = Math.cbrt(
        Math.max(this.radius ** 3 - growthOf(kindOf(item.kind)), START_RADIUS ** 3),
      );
      const angle = this.rng() * Math.PI * 2;
      const force = between(this.rng, 2, 4.5);
      item.x = this.ball.x + Math.cos(angle) * this.radius;
      item.z = this.ball.z + Math.sin(angle) * this.radius;
      item.y = this.radius;
      this.launch(
        item,
        Math.cos(angle) * force,
        between(this.rng, 3, 6),
        Math.sin(angle) * force,
        1,
      );
    }
    this.events.push({ type: 'cancel', items: cancelled });
  }

  private pickContractsToCancel(): Item[] {
    let budget = this.radius ** 3 * PROCUREMENT_CUT;
    const picked: Item[] = [];
    for (const item of this.stuck.toReversed()) {
      const kind = kindOf(item.kind);
      if (kind.person || item.kind === 'calendar' || growthOf(kind) > budget) continue;
      budget -= growthOf(kind);
      picked.push(item);
      if (picked.length === MAX_CANCELLED) break;
    }
    return picked;
  }

  private moveFlying(dt: number) {
    for (const item of this.items) {
      if (item.state !== 'flying') continue;
      item.vy -= GRAVITY * dt;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.z += item.vz * dt;
      const margin = Math.max(item.radius, item.halfX, item.halfZ);
      item.x = clamp(item.x, -ROOM.halfX + margin, ROOM.halfX - margin);
      item.z = clamp(item.z, -ROOM.halfZ + margin, ROOM.halfZ - margin);
      if (item.y > 0) continue;
      item.y = 0;
      if (item.vy < -2.5) {
        item.vy *= -0.35;
        item.vx *= 0.5;
        item.vz *= 0.5;
      } else {
        item.state = 'resting';
        item.vx = item.vy = item.vz = 0;
      }
    }
  }

  private walkerOf(item: Item): Walker {
    let walker = this.walkers.get(item.id);
    if (!walker) {
      walker = { targetX: item.x, targetZ: item.z, pause: this.rng() * 3, chased: 0, visits: 0 };
      this.walkers.set(item.id, walker);
    }
    return walker;
  }

  private movePeople(dt: number) {
    for (const item of this.items) {
      if (!item.home || item.state !== 'resting') continue;
      const walker = this.walkerOf(item);
      const awayX = item.x - this.ball.x;
      const awayZ = item.z - this.ball.z;
      const distance = Math.hypot(awayX, awayZ) || 1;
      const caution = item.kind === 'cmo' ? CMO_CAUTION : 5;
      const scared = this.canSwallow(item) && distance < this.radius + caution;
      walker.pause = Math.max(walker.pause - dt, 0);

      let speed = 0;
      let directionX = 0;
      let directionZ = 0;
      if (scared && item.kind === 'cmo') {
        walker.chased = (walker.chased + dt) % (CMO_SPRINT_SECONDS + CMO_BREATH_SECONDS);
        speed = this.baseSpeed * (walker.chased < CMO_SPRINT_SECONDS ? CMO_SPRINT : CMO_JOG);
        [directionX, directionZ] = this.findEscape(item, awayX / distance, awayZ / distance);
      } else if (scared) {
        speed = 2.6;
        directionX = awayX / distance;
        directionZ = awayZ / distance;
      } else if (walker.pause === 0) {
        if (item.kind === 'procurement') {
          speed = PROCUREMENT_SPEED + this.radius * PROCUREMENT_SPEED_PER_RADIUS;
          directionX = -awayX / distance;
          directionZ = -awayZ / distance;
          walker.chased += dt;
          if (walker.chased > PROCUREMENT_STAMINA) {
            walker.chased = 0;
            walker.pause = PROCUREMENT_BREATHER;
          }
        } else {
          speed = 0.9;
          const toX = walker.targetX - item.x;
          const toZ = walker.targetZ - item.z;
          const left = Math.hypot(toX, toZ);
          if (left < 0.2) {
            walker.targetX = between(this.rng, item.home.minX, item.home.maxX);
            walker.targetZ = between(this.rng, item.home.minZ, item.home.maxZ);
            walker.pause = between(this.rng, 0.5, 3);
          } else {
            directionX = toX / left;
            directionZ = toZ / left;
          }
        }
      }

      item.vx = directionX * speed;
      item.vz = directionZ * speed;
      if (item.vx === 0 && item.vz === 0) continue;
      item.x += item.vx * dt;
      item.z += item.vz * dt;
      item.yaw = turnTowards(item.yaw, Math.atan2(item.vx, item.vz), 9 * dt);
      this.keepPersonClear(item, walker);
    }
  }

  /** The direction that leads away from the ball without ending at a wall or at furniture. */
  private findEscape(person: Item, awayX: number, awayZ: number): [number, number] {
    let best: [number, number] = [awayX, awayZ];
    let bestScore = Number.NEGATIVE_INFINITY;
    for (let route = 0; route < ESCAPE_ROUTES; route++) {
      const angle = (route / ESCAPE_ROUTES) * Math.PI * 2;
      const x = Math.sin(angle);
      const z = Math.cos(angle);
      // Turning takes effort, so nobody dithers between two equally good routes.
      const ahead = x * Math.sin(person.yaw) + z * Math.cos(person.yaw);
      let score = x * awayX + z * awayZ + ahead * 0.3;
      for (const reach of [1.2, 3, 5]) {
        const toX = person.x + x * reach;
        const toZ = person.z + z * reach;
        if (Math.abs(toX) > ROOM.halfX - 0.6 || Math.abs(toZ) > ROOM.halfZ - 0.6) score -= 1;
        else if (reach < 4 && this.isBlocked(toX, toZ, person.radius)) score -= 0.7;
      }
      if (score <= bestScore) continue;
      bestScore = score;
      best = [x, z];
    }
    return best;
  }

  private isBlocked(x: number, z: number, radius: number) {
    return this.solids.some(
      (other) => other.state === 'resting' && overlap(x, z, radius, other) !== null,
    );
  }

  private keepPersonClear(person: Item, walker: Walker) {
    for (const other of this.solids) {
      if (other.state !== 'resting') continue;
      const contact = overlap(person.x, person.z, person.radius, other);
      if (!contact) continue;
      person.x += contact.nx * contact.depth;
      person.z += contact.nz * contact.depth;
      // Sidestep along the obstacle, so nobody walks against a desk forever.
      const along = Math.sign(-contact.nz * person.vx + contact.nx * person.vz) || 1;
      person.x += -contact.nz * along * 0.02;
      person.z += contact.nx * along * 0.02;
      if (person.kind !== 'procurement') {
        walker.targetX = person.x + contact.nx * 1.5 - contact.nz * along * 2;
        walker.targetZ = person.z + contact.nz * 1.5 + contact.nx * along * 2;
      }
    }
    person.x = clamp(person.x, -ROOM.halfX + 0.5, ROOM.halfX - 0.5);
    person.z = clamp(person.z, -ROOM.halfZ + 0.5, ROOM.halfZ - 0.5);
  }

  private sendProcurement() {
    const due = this.arrivals.findIndex(({ at }) => this.elapsed >= at);
    const [arrival] = due === -1 ? [] : this.arrivals.splice(due, 1);
    if (!arrival) return;
    // Several visitors at once come from different sides.
    const isTaken = ([x, z]: readonly [number, number]) =>
      this.items.some(
        (item) =>
          item.kind === 'procurement' &&
          item.state === 'resting' &&
          Math.hypot(item.x - x, item.z - z) < 2,
      );
    const entrances = [...PROCUREMENT_ENTRANCES].sort(
      (a, b) => this.distanceTo(b) - this.distanceTo(a),
    );
    const entrance = entrances.find((place) => !isTaken(place)) ?? entrances[0];
    if (!entrance) return;
    const item: Item = {
      id: this.items.length,
      kind: 'procurement',
      name: 'Procurement',
      cost: kindOf('procurement').cost[0],
      x: entrance[0],
      z: entrance[1],
      radius: 0.4,
      halfX: 0,
      halfZ: 0,
      y: 0,
      yaw: 0,
      state: 'resting',
      support: null,
      home: FULL_ROOM,
      vx: 0,
      vy: 0,
      vz: 0,
      immune: 0,
    };
    this.items.push(item);
    this.walkerOf(item).pause = 1.5;
    this.events.push({ type: 'procurement', item, reason: arrival.reason });
  }

  private distanceTo([x, z]: readonly [number, number]) {
    return Math.hypot(x - this.ball.x, z - this.ball.z);
  }

  private announceUnlocks() {
    let latest: KindId | null = null;
    for (;;) {
      const next = UNLOCK_ORDER[this.unlocked];
      if (next === undefined || this.radius < kindOf(next).need) break;
      if (next === 'cmo' && !this.has('cmo'))
        this.arrivals.push({ at: this.elapsed + SECURITY_DELAY, reason: 'security' });
      latest = next;
      this.unlocked++;
    }
    if (latest) this.events.push({ type: 'unlock', kind: latest });
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function turnTowards(from: number, to: number, maxTurn: number) {
  const difference = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + clamp(difference, -maxTurn, maxTurn);
}
