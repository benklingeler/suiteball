import { describe, expect, it } from 'vitest';
import { type KindId, kindOf } from '../src/game/catalog';
import { ROOM } from '../src/game/layout';
import {
  DASH_COOLDOWN,
  EXTENSION_SECONDS,
  Game,
  type GameEvent,
  QUARTER_SECONDS,
  START_RADIUS,
  STEP,
} from '../src/game/simulation';
import { playRound } from './bot';

const IDLE = { x: 0, y: 0, dash: false };
const FORWARD = { x: 0, y: 1, dash: false };

/** A round where only the given items exist, placed relative to the ball. */
function sandbox(...placements: [KindId, number, number][]) {
  const game = new Game(1);
  const items = placements.map(([kind, dx, dz]) => {
    const item = game.items.find((candidate) => candidate.kind === kind && !candidate.support);
    if (!item) throw new Error(`No ${kind} in the layout`);
    item.x = game.ball.x + dx;
    item.z = game.ball.z + dz;
    return item;
  });
  game.items.splice(0, game.items.length, ...items);
  return { game, items };
}

function run(game: Game, seconds: number, input = IDLE) {
  const events: GameEvent[] = [];
  for (let step = 0; step < seconds / STEP; step++) events.push(...game.step(input));
  return events;
}

const ofType = (events: GameEvent[], type: GameEvent['type']) =>
  events.filter((event) => event.type === type);

describe('rolling', () => {
  it('moves forward, away from the camera', () => {
    const { game } = sandbox();
    run(game, 0.5, FORWARD);
    expect(game.ball.z).toBeLessThan(8);
    expect(game.ball.x).toBeCloseTo(0);
  });

  it('stays inside the room', () => {
    const { game } = sandbox();
    run(game, 15, FORWARD);
    expect(game.ball.z).toBeGreaterThanOrEqual(-ROOM.halfZ + START_RADIUS - 1e-9);
  });

  it('dashes faster than normal and then needs a break', () => {
    const { game } = sandbox();
    const dash = { ...FORWARD, dash: true };
    expect(ofType(game.step(dash), 'dash')).toHaveLength(1);
    expect(game.speed).toBeGreaterThan(game.maxSpeed * 1.5);
    expect(ofType(run(game, DASH_COOLDOWN - 0.2, dash), 'dash')).toHaveLength(0);
    expect(ofType(run(game, 0.4, dash), 'dash')).toHaveLength(1);
  });
});

describe('swallowing', () => {
  it('swallows small things, grows and adds the cost', () => {
    const { game, items } = sandbox(['tag', 0, -0.3]);
    const events = run(game, 0.2);
    expect(ofType(events, 'absorb')).toHaveLength(1);
    expect(game.radius).toBeGreaterThan(START_RADIUS);
    expect(game.cost).toBe(items[0]?.cost);
  });

  it('bumps into things that are too big', () => {
    const { game, items } = sandbox(['trial', 0, -1.5]);
    const events = run(game, 1.5, FORWARD);
    expect(ofType(events, 'absorb')).toHaveLength(0);
    expect(ofType(events, 'bump').length).toBeGreaterThan(0);
    expect(game.ball.z).toBeGreaterThan((items[0]?.z ?? 0) + 0.4);
  });

  it('pushes things that are only a little too big', () => {
    const { game, items } = sandbox(['trial', 0, -2.5]);
    game.radius = 0.8;
    const before = items[0]?.z ?? 0;
    run(game, 1, FORWARD);
    expect(items[0]?.z).toBeLessThan(before - 0.2);
  });

  it('lets a small ball roll below a desk', () => {
    const { game } = sandbox(['desk', 0, -2]);
    const events = run(game, 1.5, FORWARD);
    expect(ofType(events, 'bump')).toHaveLength(0);
    expect(game.ball.z).toBeLessThan(5);
  });

  it('extends the quarter with a calendar', () => {
    const { game } = sandbox(['calendar', 0, -0.3]);
    run(game, 0.5);
    expect(game.timeLeft).toBeCloseTo(QUARTER_SECONDS + EXTENSION_SECONDS - 0.5, 1);
  });

  it('drops what stood on a desk when the desk is gone', () => {
    const game = new Game(1);
    const desk = game.items.find(({ kind }) => kind === 'desk');
    const onTop = game.items.filter((item) => item.support === desk?.id);
    if (!desk) throw new Error('No desk in the layout');
    game.items.splice(0, game.items.length, desk, ...onTop);
    game.radius = 1.5;
    game.ball.x = desk.x;
    game.ball.z = desk.z + 1.5;
    run(game, 3);
    expect(desk.state).toBe('stuck');
    expect(onTop.length).toBeGreaterThan(0);
    for (const item of onTop) expect(item.state === 'stuck' || item.y === 0).toBe(true);
  });
});

describe('procurement', () => {
  function meetProcurement(radius: number) {
    const { game } = sandbox();
    const tools = new Game(2).items.filter(({ kind }) => kind === 'funnel').slice(0, 6);
    for (const tool of tools) tool.state = 'stuck';
    game.items.push(...tools);
    game.stuck.push(...tools);
    game.cost = tools.reduce((sum, { cost }) => sum + cost, 0);
    game.radius = radius;
    const events: GameEvent[] = [];
    while (ofType(events, 'procurement').length === 0) events.push(...game.step(IDLE));
    const visitor = game.items.at(-1);
    if (!visitor) throw new Error('Nobody came');
    visitor.x = game.ball.x + radius + 0.2;
    visitor.z = game.ball.z;
    const costBefore = game.cost;
    return { game, visitor, costBefore, events: run(game, 2) };
  }

  it('cancels contracts of a small ball and shrinks it', () => {
    const { game, costBefore, events } = meetProcurement(0.9);
    const [cancel] = ofType(events, 'cancel');
    expect(cancel?.type === 'cancel' && cancel.items.length).toBeGreaterThan(0);
    expect(game.cost).toBeLessThan(costBefore);
    expect(game.radius).toBeLessThan(0.9);
  });

  it('is swallowed by a big ball', () => {
    const { visitor, events } = meetProcurement(kindOf('procurement').need + 0.1);
    expect(ofType(events, 'cancel')).toHaveLength(0);
    expect(visitor.state).toBe('stuck');
  });
});

describe('the CMO', () => {
  function meetCmo(radius: number, distance: number) {
    const { game, items } = sandbox(['cmo', 0, -distance]);
    game.radius = radius;
    const [cmo] = items;
    if (!cmo) throw new Error('No CMO');
    return { game, cmo };
  }

  it('is the goal until swallowed', () => {
    const { game, cmo } = meetCmo(START_RADIUS, 5);
    expect(game.goal).toBe(cmo);
    expect(game.canSwallow(cmo)).toBe(false);
  });

  it('runs away from a ball that is big enough', () => {
    const { game, cmo } = meetCmo(kindOf('cmo').need, 6);
    run(game, 1.5);
    expect(Math.hypot(cmo.x - game.ball.x, cmo.z - game.ball.z)).toBeGreaterThan(8);
    expect(Math.abs(cmo.x)).toBeLessThan(ROOM.halfX);
    expect(Math.abs(cmo.z)).toBeLessThan(ROOM.halfZ);
  });

  it('is followed by auditors from different sides', () => {
    const { game, cmo } = meetCmo(kindOf('cmo').need, 1);
    const arrivals = ofType(run(game, 5), 'procurement');
    expect(cmo.state).toBe('stuck');
    expect(arrivals).toHaveLength(2);
    const [first, second] = game.items.filter(({ kind }) => kind === 'procurement');
    if (!first || !second) throw new Error('Auditors are missing');
    expect(Math.hypot(first.x - second.x, first.z - second.z)).toBeGreaterThan(2);
  });
});

describe('a round', () => {
  it('ends once when the quarter is over', () => {
    const { game } = sandbox();
    const events = run(game, QUARTER_SECONDS + 1);
    expect(ofType(events, 'end')).toHaveLength(1);
    expect(game.ended).toBe(true);
  });

  it('keeps cost and swallowed items consistent', () => {
    const game = new Game(3);
    playRound(game, { reaction: 0.5, effort: 0.8 });
    expect(game.cost).toBe(game.stuck.reduce((sum, { cost }) => sum + cost, 0));
    expect(new Set(game.stuck).size).toBe(game.stuck.length);
    for (const { x, z } of game.items) {
      expect(Math.abs(x)).toBeLessThanOrEqual(ROOM.halfX + game.radius);
      expect(Math.abs(z)).toBeLessThanOrEqual(ROOM.halfZ + game.radius);
    }
  });
});
