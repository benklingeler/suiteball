import { kindOf } from '../src/game/catalog';
import { overlap, sliceRadius } from '../src/game/geometry';
import type { Item } from '../src/game/layout';
import type { Game, GameEvent, Input } from '../src/game/simulation';

const MAX_PATH_CHECKS = 25;

export interface BotOptions {
  /** Seconds of hesitation before choosing the next target. */
  reaction: number;
  /** Aims at a lower share of full speed. */
  effort: number;
}

/** Decides the next input by heading for the item with the best growth per metre. */
export function createBot(game: Game, options: BotOptions = { reaction: 0.3, effort: 1 }) {
  let target: Item | null = null;
  let nextDecision = 0;
  let giveUpAt = 0;
  const avoided = new Map<number, number>();

  return (): Input => {
    if (target && (target.state === 'stuck' || game.elapsed >= giveUpAt)) {
      avoided.set(target.id, game.elapsed + 6);
      target = null;
      nextDecision = game.elapsed + options.reaction;
    }
    if (!target && game.elapsed >= nextDecision) {
      target = chooseTarget(game, avoided);
      giveUpAt = game.elapsed + 4;
    }
    return target ? steerTo(game, target, options.effort) : { x: 0, y: 0, dash: false };
  };
}

export function playRound(
  game: Game,
  options?: BotOptions,
  onEvents: (events: GameEvent[]) => void = () => {},
) {
  const decide = createBot(game, options);
  while (!game.ended) onEvents(game.step(decide()));
}

function chooseTarget(game: Game, avoided: Map<number, number>): Item | null {
  const candidates: { item: Item; value: number }[] = [];
  for (const item of game.items) {
    if (item.state !== 'resting' || !game.canSwallow(item) || item.y > 0) continue;
    if ((avoided.get(item.id) ?? 0) > game.elapsed) continue;
    const distance = Math.hypot(item.x - game.ball.x, item.z - game.ball.z);
    candidates.push({ item, value: kindOf(item.kind).growth / (distance + 0.5) ** 1.5 });
  }
  candidates.sort((a, b) => b.value - a.value);
  const best = candidates.slice(0, MAX_PATH_CHECKS);
  return (best.find(({ item }) => isPathClear(game, item)) ?? best[0])?.item ?? null;
}

function isPathClear(game: Game, target: Item): boolean {
  const { ball, radius } = game;
  const dx = target.x - ball.x;
  const dz = target.z - ball.z;
  const steps = Math.ceil(Math.hypot(dx, dz) / (radius * 0.7));
  const obstacles = game.items.filter(
    (item) => item.state === 'resting' && item.y === 0 && !game.canSwallow(item),
  );
  for (let step = 1; step < steps; step++) {
    const x = ball.x + (dx * step) / steps;
    const z = ball.z + (dz * step) / steps;
    for (const item of obstacles) {
      const { height, clearance = 0 } = kindOf(item.kind);
      if (overlap(x, z, sliceRadius(radius, clearance, height), item)) return false;
    }
  }
  return true;
}

function steerTo(game: Game, target: Item, effort: number): Input {
  let dx = target.x - game.ball.x;
  let dz = target.z - game.ball.z;
  for (const item of game.items) {
    if (item.kind !== 'procurement' || item.state === 'stuck' || game.canSwallow(item)) continue;
    const awayX = game.ball.x - item.x;
    const awayZ = game.ball.z - item.z;
    const distance = Math.hypot(awayX, awayZ);
    if (distance > game.radius + 2.5) continue;
    // Dodges to the side that leads back into the room, not straight into a corner.
    const side = Math.sign(game.ball.x * awayZ - game.ball.z * awayX) || 1;
    dx = awayX - awayZ * side;
    dz = awayZ + awayX * side;
  }
  const distance = Math.hypot(dx, dz) || 1;
  dx = (dx / distance) * game.maxSpeed - game.ball.vx * 0.7;
  dz = (dz / distance) * game.maxSpeed - game.ball.vz * 0.7;
  const length = Math.hypot(dx, dz) || 1;
  const sin = Math.sin(game.heading);
  const cos = Math.cos(game.heading);
  const x = (dx * cos - dz * sin) / length;
  const y = (-dx * sin - dz * cos) / length;
  return { x: x * effort, y: y * effort, dash: distance > 6 && y > 0.95 };
}
