import { describe, expect, it } from 'vitest';
import { overlap, sliceRadius } from '../src/game/geometry';

const pillar = { x: 0, z: 0, radius: 1, halfX: 0, halfZ: 0 };
const desk = { x: 0, z: 0, radius: 0, halfX: 2, halfZ: 1 };

describe('overlap', () => {
  it('returns null when shapes are apart or only touch', () => {
    expect(overlap(3, 0, 1, pillar)).toBeNull();
    expect(overlap(2, 0, 1, pillar)).toBeNull();
    expect(overlap(0, 2.5, 1, desk)).toBeNull();
  });

  it('pushes a circle away from a round obstacle', () => {
    const contact = overlap(1.5, 0, 1, pillar);
    expect(contact?.nx).toBeCloseTo(1);
    expect(contact?.nz).toBeCloseTo(0);
    expect(contact?.depth).toBeCloseTo(0.5);
  });

  it('pushes a circle out of a box through the nearest side', () => {
    expect(overlap(0, 1.5, 1, desk)).toMatchObject({ nz: 1, depth: 0.5 });
    const inside = overlap(0.2, -0.8, 0.5, desk);
    expect(inside?.nz).toBe(-1);
    expect(inside?.depth).toBeCloseTo(0.7);
  });
});

describe('sliceRadius', () => {
  it('is zero for a ball that fits below a desk', () => {
    expect(sliceRadius(0.3, 0.7, 0.8)).toBe(0);
  });

  it('is the full radius when the object reaches the middle of the ball', () => {
    expect(sliceRadius(1, 0, 1.5)).toBe(1);
  });

  it('is smaller for something flat on the floor', () => {
    const slice = sliceRadius(1, 0, 0.1);
    expect(slice).toBeGreaterThan(0);
    expect(slice).toBeLessThan(0.5);
  });
});
