import { describe, expect, it } from 'vitest';
import type { KindId } from '../src/game/catalog';
import { type Item, LayoutBuilder } from '../src/game/layout';
import { hidesBall } from '../src/render/line-of-sight';

const CAMERA = { x: 0, y: 4.9, z: 6.5 };
const RADIUS = 1;
const BALL = { x: 0, y: RADIUS, z: 0 };

const place = (kind: KindId, x: number, z: number): Item =>
  new LayoutBuilder(() => 0).add(kind, x, z);

describe('line of sight', () => {
  it.each<[string, KindId, number, number, boolean]>([
    ['a person in front of the ball', 'marketer', 0, 1.6, true],
    ['the edge of a wide billboard', 'billboard', 1.8, 2.4, true],
    ['a person right below the camera', 'marketer', 0, 6.4, false],
    ['a person next to the ball', 'marketer', 2.4, 0, false],
    ['a person behind the ball', 'marketer', 0, -1.6, false],
    ['a cookie in front of the ball', 'cookie', 0, 1.4, false],
  ])('%s', (_, kind, x, z, hides) => {
    expect(hidesBall(place(kind, x, z), CAMERA, BALL, RADIUS)).toBe(hides);
  });
});
