export interface Best {
  tools: number;
  cost: number;
}

const BEST_KEY = 'stack-overload:best';
const MUTED_KEY = 'stack-overload:muted';

/** Private windows can refuse storage. The game then runs without remembering anything. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

export function readBest(): Best | null {
  try {
    const best = JSON.parse(read(BEST_KEY) ?? 'null');
    return typeof best?.cost === 'number' && typeof best?.tools === 'number' ? best : null;
  } catch {
    return null;
  }
}

/** Keeps the more expensive stack. Returns whether this round is the new best. */
export function saveBest(round: Best): boolean {
  const best = readBest();
  if (round.cost === 0 || (best && best.cost >= round.cost)) return false;
  write(BEST_KEY, JSON.stringify({ tools: round.tools, cost: round.cost }));
  return true;
}

export const readMuted = () => read(MUTED_KEY) === 'yes';
export const saveMuted = (muted: boolean) => write(MUTED_KEY, muted ? 'yes' : 'no');
