import { type KindId, kindOf } from '../game/catalog';
import { metres } from '../game/copy';
import type { Item } from '../game/layout';
import { shortEuros } from '../game/report';
import { DASH_COOLDOWN, type Game, START_RADIUS } from '../game/simulation';
import { byId } from './dom';
import { pulse } from './motion';

const URGENT_SECONDS = 15;
/** Growth of the ball that is worth a pulse of the size readout. */
const NOTABLE_GROWTH = 1.02;
const FEED_LENGTH = 3;
const FEED_SECONDS = 2.6;

export type Priority = 0 | 1 | 2;

const clockText = (seconds: number) => {
  const whole = Math.ceil(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

export class Hud {
  private readonly size = byId('size');
  private readonly progress = byId('progress');
  private readonly goal = byId('goal');
  private readonly time = byId('time');
  private readonly clock = byId('time').parentElement as HTMLElement;
  private readonly cost = byId('cost');
  private readonly message = byId('message');
  private readonly feed = byId('feed');
  private readonly dash = byId('dash');
  private messagePriority: Priority = 0;
  private messageUntil = 0;
  private feedUntil = 0;
  private shownCost = 0;
  private lastRadius = START_RADIUS;
  private dashWasReady = true;

  reset() {
    this.message.classList.remove('visible');
    this.message.textContent = '';
    this.feed.replaceChildren();
    this.messageUntil = 0;
    this.shownCost = 0;
    this.lastRadius = START_RADIUS;
  }

  /** Called every second when the time is nearly over. */
  tick() {
    pulse(this.time, 1.3, 420);
  }

  update(game: Game, now: number) {
    setText(this.size, metres(game.radius));
    if (game.radius > this.lastRadius * NOTABLE_GROWTH) pulse(this.size);
    if (game.radius > this.lastRadius * NOTABLE_GROWTH || game.radius < this.lastRadius)
      this.lastRadius = game.radius;
    const { goal } = game;
    const need = goal ? kindOf(goal.kind).need : START_RADIUS;
    const share = goal ? Math.min((game.radius - START_RADIUS) / (need - START_RADIUS), 1) : 1;
    this.progress.style.transform = `scaleX(${share.toFixed(3)})`;
    setText(this.goal, goalText(goal?.kind, need, share === 1));
    setText(this.time, clockText(game.timeLeft));
    this.clock.classList.toggle('urgent', game.timeLeft <= URGENT_SECONDS);
    const missing = game.cost - this.shownCost;
    this.shownCost = Math.abs(missing) < 20 ? game.cost : this.shownCost + missing * 0.16;
    setText(this.cost, shortEuros(this.shownCost));
    const dashIsReady = game.dashCooldown === 0;
    if (dashIsReady && !this.dashWasReady) pulse(this.dash, 1.12, 260);
    this.dashWasReady = dashIsReady;
    this.dash.style.setProperty('--ready', (1 - game.dashCooldown / DASH_COOLDOWN).toFixed(2));
    if (this.messageUntil && now > this.messageUntil) {
      this.message.classList.remove('visible');
      this.messageUntil = 0;
    }
    if (this.feedUntil && now > this.feedUntil) {
      for (const line of this.feed.children) line.classList.add('old');
      this.feedUntil = 0;
    }
  }

  /** A message only replaces another one of the same or a lower priority. */
  say(text: string, now: number, priority: Priority = 1) {
    if (this.messageUntil && priority < this.messagePriority) return;
    this.message.textContent = text;
    this.message.classList.remove('visible');
    void this.message.offsetWidth;
    this.message.classList.add('visible');
    this.messagePriority = priority;
    this.messageUntil = now + 1400 + text.length * 32;
  }

  addToFeed(item: Item, now: number) {
    const line = document.createElement('li');
    line.textContent = item.cost > 0 ? `${item.name}, ${shortEuros(item.cost)}` : item.name;
    this.feed.append(line);
    while (this.feed.children.length > FEED_LENGTH) this.feed.firstElementChild?.remove();
    this.feedUntil = now + FEED_SECONDS * 1000;
  }
}

function goalText(kind: KindId | undefined, need: number, isInReach: boolean) {
  if (!kind) return 'Nothing left to buy';
  const name = kind.toUpperCase();
  return isInReach ? `Swallow the ${name} now!` : `Grow to ${metres(need)} to swallow the ${name}`;
}

function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}
