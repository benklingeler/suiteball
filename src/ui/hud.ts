import { type KindId, kindOf } from '../game/catalog';
import { BOOST_NAMES, metres } from '../game/copy';
import type { Item } from '../game/layout';
import { shortEuros } from '../game/report';
import {
  BOOST_SECONDS,
  type Boost,
  DASH_COOLDOWN,
  type Game,
  START_RADIUS,
} from '../game/simulation';
import { byId } from './dom';
import { pulse } from './motion';

const URGENT_SECONDS = 15;
/** Growth of the ball that is worth a pulse of the size readout. */
const NOTABLE_GROWTH = 1.02;
const FEED_LENGTH = 3;
const FEED_SECONDS = 2.6;
/** Shorter bundles happen all the time and are not worth a number. */
const SMALLEST_BUNDLE = 3;

export type Priority = 0 | 1 | 2;

/** The ball on the screen, in CSS pixels. */
export interface BallPlace {
  x: number;
  y: number;
  radius: number;
}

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
  private readonly beside = byId('beside');
  private readonly bundle = byId('bundle');
  private readonly recharge = byId('recharge');
  private readonly boosts = [new BoostMeter('magnet'), new BoostMeter('coffee')];
  private messagePriority: Priority = 0;
  private messageUntil = 0;
  private feedUntil = 0;
  private shownCost = 0;
  private shownBundle = 0;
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
    this.updateDash(game);
    this.updateBundle(game);
    for (const boost of this.boosts) boost.update(game);
    if (this.messageUntil && now > this.messageUntil) {
      this.message.classList.remove('visible');
      this.messageUntil = 0;
    }
    if (this.feedUntil && now > this.feedUntil) {
      for (const line of this.feed.children) line.classList.add('old');
      this.feedUntil = 0;
    }
  }

  /** Keeps what changes quickly right next to the ball, where the player looks anyway. */
  follow({ x, y, radius }: BallPlace) {
    const right = `min(${(x + radius).toFixed(1)}px, 100vw - 100% - var(--edge))`;
    this.beside.style.translate = `${right} calc(${y.toFixed(1)}px - 50%)`;
    this.recharge.style.translate = `calc(${x.toFixed(1)}px - 50%) ${(y + radius).toFixed(1)}px`;
  }

  /** Whether a speech bubble with its tip there would touch the bundle count and the boosts. */
  isNextToBoosts({ x, y }: { x: number; y: number }) {
    const { left, right, top, bottom, height } = this.beside.getBoundingClientRect();
    if (height === 0) return false;
    return x > left - 80 && x < right + 80 && y > top && y < bottom + 45;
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

  private updateDash(game: Game) {
    const isReady = game.dashCooldown === 0;
    const share = 1 - game.dashCooldown / DASH_COOLDOWN;
    if (isReady && !this.dashWasReady) pulse(this.dash, 1.12, 260);
    this.dashWasReady = isReady;
    this.dash.style.setProperty('--ready', share.toFixed(2));
    this.recharge.hidden = isReady;
    fillBar(this.recharge, share);
  }

  private updateBundle({ bundle }: Game) {
    if (bundle === this.shownBundle) return;
    const isGrowing = bundle > this.shownBundle;
    this.shownBundle = bundle;
    this.bundle.hidden = bundle < SMALLEST_BUNDLE;
    this.bundle.textContent = `x${bundle}`;
    if (isGrowing) pulse(this.bundle, 1.3, 180);
  }
}

/** Shows how long the effect of a swallowed tool still lasts. */
class BoostMeter {
  private readonly element: HTMLElement;
  private longest = 0;

  constructor(private readonly boost: Boost) {
    this.element = byId(boost);
    const [name] = this.element.children;
    if (name) name.textContent = BOOST_NAMES[boost];
  }

  update({ boosts }: Game) {
    const left = boosts[this.boost];
    this.longest = left === 0 ? BOOST_SECONDS[this.boost] : Math.max(this.longest, left);
    this.element.hidden = left === 0;
    fillBar(this.element, left / this.longest);
  }
}

function fillBar(meter: HTMLElement, share: number) {
  const bar = meter.querySelector<HTMLElement>('.bar');
  if (bar) bar.style.transform = `scaleX(${share.toFixed(3)})`;
}

function goalText(kind: KindId | undefined, need: number, isInReach: boolean) {
  if (!kind) return 'Nothing left to buy';
  const name = kind.toUpperCase();
  return isInReach ? `Swallow the ${name} now!` : `Grow to ${metres(need)} to swallow the ${name}`;
}

function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}
