import { type KindId, kindOf } from './catalog';
import type { Item } from './layout';

/** Jokes for the nth item of a kind on the ball. */
const QUIPS: Partial<Record<KindId, Record<number, string>>> = {
  cookie: {
    1: 'You accepted all cookies.',
    15: 'Your cookie banner needs its own cookie banner.',
    40: 'Legal would like a word.',
  },
  sticky: { 10: 'That is a roadmap now.' },
  tag: { 12: 'Page load time: yes.', 30: 'Nobody knows what half of these tags do.' },
  calendar: { 1: 'Deadline moved by 5 seconds.', 3: 'Q4 now has 14 weeks.' },
  envelope: { 1: 'Hi {{first_name}}!', 10: 'Unsubscribe rate: impressive.' },
  magnet: { 3: 'You attracted three leads. All of them are competitors.' },
  funnel: { 1: 'Top of the funnel.', 6: 'It is funnels all the way down.' },
  target: { 2: 'Now following people who already bought.' },
  megaphone: { 2: 'Reach is up. Nobody asked at what cost.' },
  bucket: { 3: 'Three buckets make a data lake.' },
  crystal: { 1: 'The AI predicts more AI.', 4: 'Four AIs, five different forecasts.' },
  monitor: {
    1: 'A dashboard! Someone will look at it once.',
    6: 'You need a dashboard for your dashboards.',
  },
  coffee: { 1: 'You took the coffee machine. Morale is at 0%.' },
  trial: { 1: 'The free trial ended yesterday.', 5: 'Five trials auto-renewed.' },
  chair: { 5: 'You pay for 50 seats and use 5.' },
  chatbot: { 1: 'Sorry, I did not understand that.', 3: 'The chatbots have started a meeting.' },
  cooler: { 1: 'Real-time data stream connected.' },
  marketer: { 1: 'A marketer joined the stack.', 6: 'Who is still running the campaigns?' },
  consultant: {
    1: 'The consultant bills you for the ride.',
    3: 'Three consultants, one slide deck.',
  },
  desk: { 1: 'Hybrid work, finally.' },
  procurement: { 1: 'Procurement approved itself.', 2: 'Nobody is left to say no.' },
  rack: {
    1: 'Your first CDP. One view of the customer.',
    2: 'Second CDP. Two single views of the customer.',
    4: 'You need a CDP for your CDPs.',
  },
  table: { 1: 'That meeting is over.' },
  silo: { 1: 'Data silo broken down. By you.', 3: 'All silos connected. Technically.' },
  billboard: { 1: 'Brand awareness is hard to measure. This one weighs 2 tonnes.' },
  cmo: { 1: 'You swallowed the CMO! Now get the old ERP.' },
  erp: { 1: 'The ERP moved for the first time since 1997!' },
};

export const quipFor = (kind: KindId, count: number): string | null => QUIPS[kind]?.[count] ?? null;

/** The space does not break, so the unit stays with its number. */
export const metres = (radius: number) => `${(radius * 2).toFixed(2)}\u00a0m`;

export const tooBig = (item: Item) => {
  const { plural, need } = kindOf(item.kind);
  return `Too big. You need ${metres(need)} for ${plural}.`;
};

export const unlocked = (kind: KindId) => `Big enough for ${kindOf(kind).plural}`;

export const growFrom = (radius: number) =>
  `Grow from ${metres(radius)} to ${metres(kindOf('cmo').need)} before the quarter ends.`;

export const goalInReach = (kind: 'cmo' | 'erp') =>
  kind === 'cmo'
    ? 'You are big enough. Hunt down the CMO!'
    : 'You are big enough. Get the ERP in the server room!';

export const procurementArrives = (swallowable: boolean, cmoIsGone: boolean) => {
  if (swallowable) return 'Procurement is coming, and you are big enough. Swallow them!';
  return cmoIsGone
    ? 'The CFO has noticed. Two auditors are after you!'
    : 'Procurement is coming. Keep away from the red suit!';
};

export const cancelled = (count: number) =>
  count === 0
    ? 'Procurement is watching you.'
    : `Procurement cancelled ${count} ${count === 1 ? 'contract' : 'contracts'}!`;
