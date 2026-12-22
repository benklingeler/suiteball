import { describe, expect, it } from 'vitest';
import { KIND_IDS, kindOf } from '../src/game/catalog';
import { cancelled, isRemarkableBundle, quipFor } from '../src/game/copy';
import { buildLayout, type Item, START } from '../src/game/layout';
import { createReport, shareText, shortEuros } from '../src/game/report';
import { shortenLines } from '../src/ui/share-image';

const office = buildLayout(1);
const take = (kind: Item['kind'], count = 1) =>
  office.filter((item) => item.kind === kind).slice(0, count);

const roundOf = (stuck: Item[]) => ({
  stuck,
  cost: stuck.reduce((sum, { cost }) => sum + cost, 0),
  radius: 1,
});

describe('report', () => {
  it('adds up to the total and lists the most expensive category first', () => {
    const report = createReport(
      roundOf([...take('rack', 2), ...take('cookie', 5), ...take('mug')]),
    );
    expect(report.lines.reduce((sum, { cost }) => sum + cost, 0)).toBe(report.cost);
    expect(report.lines.reduce((sum, { quantity }) => sum + quantity, 0)).toBe(8);
    expect(report.lines[0]).toMatchObject({ label: 'Data platforms', quantity: 2 });
  });

  it('gives a verdict for every outcome', () => {
    const verdict = (...stuck: Item[]) => createReport(roundOf(stuck)).verdict;
    expect(verdict()).toBe('Still on spreadsheets');
    expect(verdict(...take('cookie', 60))).toBe('Budget frozen');
    expect(verdict(...take('cmo'))).toBe('Fully stacked');
    expect(verdict(...take('cmo'), ...take('erp'))).toBe('Total stack overload');
    expect(verdict(...take('cookie', 60), ...take('erp'))).toBe('Budget frozen');
  });

  it('sums up the cheapest categories in the shared picture', () => {
    const line = (label: string, cost: number) => ({ label, quantity: 2, cost });
    const four = [line('A', 40), line('B', 30), line('C', 20), line('D', 10)];
    expect(shortenLines({ lines: four })).toEqual(four);
    expect(shortenLines({ lines: [...four, line('E', 5)] })).toEqual([
      ...four.slice(0, 3),
      { label: 'Everything else', quantity: 4, cost: 15 },
    ]);
  });

  it('mentions the CMO in the shared text only after a win', () => {
    expect(shareText(createReport(roundOf(take('cmo'))))).toContain('swallowed the CMO');
    expect(shareText(createReport(roundOf(take('mug'))))).not.toContain('CMO');
  });

  it('names the game in the shared text', () => {
    expect(shareText(createReport(roundOf(take('mug'))))).toMatch(/\. Suiteball$/);
  });

  it('shortens amounts', () => {
    expect([0, 361.53, 950, 1999, 93_400, 2_345_000].map(shortEuros)).toEqual([
      '€0',
      '€361',
      '€950',
      '€1k',
      '€93k',
      '€2.3m',
    ]);
  });
});

describe('copy', () => {
  it('tells a joke only at its milestone', () => {
    expect(quipFor('rack', 2)).toContain('Second CDP');
    expect(quipFor('rack', 3)).toBeNull();
  });

  it('announces only a few bundles', () => {
    const sizes = Array.from({ length: 30 }, (_, index) => (index + 1) * 10);
    expect(sizes.filter(isRemarkableBundle)).toEqual([10, 50, 100, 200, 300]);
  });

  it('uses the right plural', () => {
    expect(cancelled(1)).toBe('Procurement cancelled 1 contract!');
    expect(cancelled(3)).toBe('Procurement cancelled 3 contracts!');
  });
});

describe('layout', () => {
  it('contains every kind except procurement, which walks in later', () => {
    const missing = KIND_IDS.filter((kind) => !office.some((item) => item.kind === kind));
    expect(missing).toEqual(['procurement']);
  });

  it('is the same for the same seed', () => {
    expect(buildLayout(7)).toEqual(buildLayout(7));
  });

  it('leaves room around the start', () => {
    const blocking = office.filter(
      (item) => item.y === 0 && Math.hypot(item.x - START.x, item.z - START.z) < 0.4,
    );
    expect(blocking).toEqual([]);
  });

  it('puts everything on a support at the height of that support', () => {
    for (const item of office) {
      if (item.support === null) continue;
      const support = office[item.support];
      expect(support && item.y).toBe(support && kindOf(support.kind).height);
    }
  });
});
