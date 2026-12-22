import { CATEGORIES, type Category, kindOf } from './catalog';
import type { Item } from './layout';

export interface InvoiceLine {
  label: string;
  quantity: number;
  cost: number;
}

export interface Report {
  won: boolean;
  verdict: string;
  comment: string;
  stamp: string;
  lines: InvoiceLine[];
  tools: number;
  cost: number;
  radius: number;
}

export interface Round {
  stuck: readonly Item[];
  cost: number;
  radius: number;
}

const wholeEuros = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

export const euros = (value: number) => wholeEuros.format(value);

export function shortEuros(value: number): string {
  if (value >= 1_000_000) return `€${(value / 1_000_000).toFixed(1)}m`;
  if (value >= 1000) return `€${Math.floor(value / 1000)}k`;
  return `€${Math.floor(value)}`;
}

export function createReport(round: Round): Report {
  const has = (kind: Item['kind']) => round.stuck.some((item) => item.kind === kind);
  const won = has('cmo');
  return {
    won,
    ...judge(won, has('erp'), round.stuck.length),
    lines: groupLines(round.stuck),
    tools: round.stuck.length,
    cost: round.cost,
    radius: round.radius,
  };
}

function judge(won: boolean, hasErp: boolean, tools: number) {
  if (won && hasErp) {
    return {
      verdict: 'Total stack overload',
      comment: 'You swallowed the CMO and the ERP. The company now runs on you.',
      stamp: 'Too big to cancel',
    };
  }
  if (won) {
    return {
      verdict: 'Fully stacked',
      comment: 'You swallowed the CMO. All budget requests now go to you.',
      stamp: 'Approved by nobody',
    };
  }
  if (tools < 60) {
    return {
      verdict: 'Still on spreadsheets',
      comment: 'The quarter is over and the CMO has not noticed you yet.',
      stamp: 'Budget denied',
    };
  }
  return {
    verdict: 'Budget frozen',
    comment: 'The quarter is over and the CMO got away.',
    stamp: 'Budget frozen',
  };
}

function groupLines(items: readonly Item[]): InvoiceLine[] {
  const totals = new Map<Category, InvoiceLine>();
  for (const item of items) {
    const { category } = kindOf(item.kind);
    const line = totals.get(category) ?? { label: CATEGORIES[category], quantity: 0, cost: 0 };
    line.quantity++;
    line.cost += item.cost;
    totals.set(category, line);
  }
  return [...totals.values()].sort((a, b) => b.cost - a.cost);
}

export const shareText = (report: Report) =>
  `${report.verdict}: I rolled ${report.tools} marketing tools into one ball for ${shortEuros(report.cost)} a year${
    report.won ? ' and swallowed the CMO' : ''
  }. Suiteball`;
