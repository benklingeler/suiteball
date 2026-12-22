export interface Best {
  tools: number;
  cost: number;
}

type Key = 'best' | 'muted';

const PREFIX = 'suiteball:';
/** From before the game was renamed, so nobody loses a record. */
const OLD_PREFIX = 'stack-overload:';

/** Private windows can refuse storage. The game then runs without remembering anything. */
function read(key: Key): string | null {
  try {
    return localStorage.getItem(PREFIX + key) ?? localStorage.getItem(OLD_PREFIX + key);
  } catch {
    return null;
  }
}

function write(key: Key, value: string) {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {}
}

export function readBest(): Best | null {
  try {
    const best = JSON.parse(read('best') ?? 'null');
    return typeof best?.cost === 'number' && typeof best?.tools === 'number' ? best : null;
  } catch {
    return null;
  }
}

/** Keeps the more expensive stack. Returns whether this round is the new best. */
export function saveBest(round: Best): boolean {
  const best = readBest();
  if (round.cost === 0 || (best && best.cost >= round.cost)) return false;
  write('best', JSON.stringify({ tools: round.tools, cost: round.cost }));
  return true;
}

export const readMuted = () => read('muted') === 'yes';
export const saveMuted = (muted: boolean) => write('muted', muted ? 'yes' : 'no');
