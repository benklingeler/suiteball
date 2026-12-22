import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readBest, readMuted, saveBest, saveMuted } from '../src/ui/storage';

const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it('keeps the record and the sound setting from before the rename', () => {
  stored.set('stack-overload:best', JSON.stringify({ tools: 90, cost: 5000 }));
  stored.set('stack-overload:muted', 'yes');
  expect(readBest()).toEqual({ tools: 90, cost: 5000 });
  expect(readMuted()).toBe(true);
  expect(saveBest({ tools: 40, cost: 3000 })).toBe(false);
});

it('prefers what was saved under the new name', () => {
  stored.set('stack-overload:best', JSON.stringify({ tools: 90, cost: 5000 }));
  stored.set('stack-overload:muted', 'yes');
  expect(saveBest({ tools: 120, cost: 9000 })).toBe(true);
  saveMuted(false);
  expect(readBest()).toEqual({ tools: 120, cost: 9000 });
  expect(readMuted()).toBe(false);
});
