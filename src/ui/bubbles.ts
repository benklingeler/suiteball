import type { Item } from '../game/layout';

const MOST_BUBBLES = 3;
const SECONDS = 2.4;

export interface Place {
  x: number;
  y: number;
}

interface Bubble {
  item: Item;
  element: HTMLElement;
  left: number;
}

/** Speech bubbles that stay above the heads of the people who talk. */
export class Bubbles {
  private readonly bubbles: Bubble[] = [];

  constructor(private readonly layer: HTMLElement) {}

  isTalking(item: Item) {
    return this.bubbles.some((bubble) => bubble.item === item);
  }

  get isFull() {
    return this.bubbles.length >= MOST_BUBBLES;
  }

  say(item: Item, text: string, isScared: boolean) {
    const element = document.createElement('p');
    element.textContent = text;
    element.classList.toggle('scared', isScared);
    this.layer.append(element);
    this.bubbles.push({ item, element, left: SECONDS });
  }

  update(dt: number, locate: (item: Item) => Place | null) {
    for (const bubble of [...this.bubbles]) {
      bubble.left -= dt;
      const place = bubble.item.state === 'resting' ? locate(bubble.item) : null;
      if (bubble.left <= 0 || !place) {
        bubble.element.remove();
        this.bubbles.splice(this.bubbles.indexOf(bubble), 1);
        continue;
      }
      bubble.element.style.translate = `calc(${place.x.toFixed(1)}px - 50%) calc(${place.y.toFixed(1)}px - 100%)`;
    }
  }

  clear() {
    this.bubbles.length = 0;
    this.layer.replaceChildren();
  }
}
