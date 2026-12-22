export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

export type Screen =
  'loading' | 'title' | 'briefing' | 'playing' | 'paused' | 'end' | 'share' | 'error';

export function showScreen(screen: Screen) {
  document.body.dataset.screen = screen;
}
