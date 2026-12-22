import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/simulation';
import { type BotOptions, playRound } from './bot';

const SEEDS = [1, 2, 3, 4];

function wins(options: BotOptions) {
  return SEEDS.filter((seed) => {
    const game = new Game(seed);
    playRound(game, options);
    return game.has('cmo');
  }).length;
}

describe('balance', () => {
  it('lets a skilled player swallow the CMO', { timeout: 20_000 }, () => {
    expect(wins({ reaction: 0.05, effort: 1 })).toBeGreaterThanOrEqual(3);
  });

  it('does not hand the win to a slow player', { timeout: 20_000 }, () => {
    expect(wins({ reaction: 3, effort: 0.35 })).toBeLessThanOrEqual(1);
  });
});
