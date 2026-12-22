const prefersCalm = matchMedia('(prefers-reduced-motion: reduce)');

/** Makes an element jump up in size for a moment. Does nothing with reduced motion. */
export function pulse(element: HTMLElement, size = 1.16, duration = 220) {
  if (prefersCalm.matches) return;
  for (const running of element.getAnimations()) if (running.id === 'pulse') running.cancel();
  element.animate([{ scale: size }, { scale: 1 }], {
    id: 'pulse',
    duration,
    easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.2)',
  });
}

const LARGEST_NUMBER = 7;

/** Prices that rise from the place where something was swallowed, and milestones, which stand alone. */
export class Popups {
  constructor(private readonly layer: HTMLElement) {}

  show(text: string, { x, y }: { x: number; y: number }, isMilestone = false) {
    if (prefersCalm.matches) return;
    if (isMilestone) this.clear();
    const isBusy = this.layer.childElementCount >= LARGEST_NUMBER;
    if (isBusy || this.layer.querySelector('.milestone')) return;
    const popup = document.createElement('span');
    popup.classList.toggle('milestone', isMilestone);
    popup.textContent = text;
    popup.style.left = `${x}px`;
    popup.style.top = `${y}px`;
    popup.addEventListener('animationend', () => popup.remove());
    this.layer.append(popup);
  }

  clear() {
    this.layer.replaceChildren();
  }
}
