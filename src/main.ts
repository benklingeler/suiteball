import './ui/style.css';
import { Sound } from './audio/sound';
import { type KindId, kindOf } from './game/catalog';
import {
  bundled,
  cancelled,
  goalInReach,
  growFrom,
  isRemarkableBundle,
  procurementArrives,
  quipFor,
  remark,
  tooBig,
  unlocked,
} from './game/copy';
import type { Item } from './game/layout';
import { createReport, euros, type Report, shortEuros } from './game/report';
import { EXTENSION_SECONDS, Game, type GameEvent, STEP } from './game/simulation';
import { Controls } from './input/controls';
import { DISPLAY_FONT } from './render/atlas';
import { Stage } from './render/stage';
import { Bubbles, type Place } from './ui/bubbles';
import { byId, type Screen, showScreen } from './ui/dom';
import { fillEndScreen } from './ui/end-screen';
import { Hud } from './ui/hud';
import { Popups } from './ui/motion';
import { ShareDialog } from './ui/share-dialog';
import { loadLogo, SHARE_HEIGHT, SHARE_WIDTH } from './ui/share-image';
import { readBest, readMuted, saveMuted } from './ui/storage';

const MAX_FRAME_SECONDS = 0.1;
const TICKING_SECONDS = 10;
const HURRY_SECONDS = 20;
const TOO_BIG_PAUSE_MS = 2500;
/** How long the camera shows the CMO before the first round. */
const BRIEFING_SECONDS = 4;
/** People talk when the ball is this close, measured from its surface. */
const EARSHOT = 5;
const CHAT_PAUSE_SECONDS = 1.6;

class App {
  private readonly canvas = byId<HTMLCanvasElement>('scene');
  private readonly stage = new Stage(
    this.canvas,
    matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  private readonly hud = new Hud();
  private readonly popups = new Popups(byId('popups'));
  private readonly bubbles = new Bubbles(byId('bubbles'));
  private readonly shareDialog = new ShareDialog();
  private readonly sound = new Sound(readMuted());
  private readonly controls = new Controls({
    surface: this.canvas,
    stick: byId('stick'),
    knob: byId('knob'),
    dashButton: byId('dash'),
  });
  private game = new Game(newSeed());
  private report: Report | null = null;
  private screen: Screen = 'loading';
  private lastFrame = performance.now();
  private leftover = 0;
  private previous = { x: 0, z: 0 };
  private readonly counts = new Map<KindId, number>();
  private lastTooBig = 0;
  private lastTick = 0;
  /** Largest size of the ball in this round, in whole metres. */
  private metresReached = 0;
  private chatPause = 0;
  private briefingLeft = 0;
  private briefed = false;

  constructor() {
    this.connectButtons();
    window.addEventListener('resize', () => this.stage.resize());
    // Captured, so the controls already get the key or touch that skips the briefing.
    window.addEventListener('keydown', this.skipBriefing, true);
    window.addEventListener('pointerdown', this.skipBriefing, true);
    window.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
      this.lastFrame = performance.now();
    });
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      showError('The browser stopped the 3D view. Reload the page to continue.');
      this.goTo('error');
    });
    this.updateMuteButton(readMuted());
    this.showTitle();
    this.stage.warmUp();
    this.sound.prepare();
    requestAnimationFrame(this.frame);
  }

  private goTo(screen: Screen) {
    this.screen = screen;
    this.controls.enabled = screen === 'playing';
    this.controls.release();
    showScreen(screen);
  }

  private showTitle() {
    this.stage.loadTitle(this.game);
    const best = readBest();
    byId('best').textContent = best
      ? `Your record: ${best.tools} tools for ${euros(best.cost)} a year`
      : '';
    this.goTo('title');
  }

  private start() {
    this.sound.unlock();
    this.sound.restartMusic();
    this.game = new Game(newSeed());
    this.report = null;
    this.counts.clear();
    this.leftover = 0;
    this.lastTick = this.metresReached = this.chatPause = 0;
    this.previous = { x: this.game.ball.x, z: this.game.ball.z };
    this.stage.load(this.game);
    this.hud.reset();
    this.popups.clear();
    this.bubbles.clear();
    this.hud.update(this.game, performance.now());
    (document.activeElement as HTMLElement | null)?.blur();
    if (this.briefed) this.play();
    else this.brief();
  }

  /** Shows who has to be swallowed. Only before the first round. */
  private brief() {
    this.briefed = true;
    this.briefingLeft = BRIEFING_SECONDS;
    byId('briefing-size').textContent = growFrom(this.game.radius);
    this.stage.show(this.game.goal ?? null);
    this.goTo('briefing');
  }

  private skipBriefing = (event: Event) => {
    if (this.screen !== 'briefing') return;
    if (event instanceof KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.metaKey) return;
      // Would be a dash as soon as the round runs.
      if (event.code === 'Space') event.stopPropagation();
    }
    this.endBriefing();
  };

  private endBriefing() {
    this.stage.show(null);
    this.play();
  }

  private play() {
    this.lastFrame = performance.now();
    this.goTo('playing');
    this.hud.say('Start small: cookies, tags and UTM links', performance.now(), 1);
  }

  private pause() {
    if (this.screen !== 'playing') return;
    this.sound.stopMusic();
    this.goTo('paused');
    byId('resume').focus();
  }

  private resume() {
    if (this.screen !== 'paused') return;
    this.sound.unlock();
    this.sound.startMusic();
    this.lastFrame = performance.now();
    this.goTo('playing');
    (document.activeElement as HTMLElement | null)?.blur();
  }

  private end() {
    this.report = createReport(this.game);
    this.sound.stopMusic();
    if (this.report.won) this.sound.fanfare();
    else this.sound.lose();
    fillEndScreen(this.report);
    // Fetched early, so the picture is there as soon as somebody wants to share it.
    loadLogo().catch(() => undefined);
    this.goTo('end');
    byId('again').focus({ preventScroll: true });
  }

  private share() {
    if (!this.report) return;
    const scene = this.stage.portrait(SHARE_WIDTH, SHARE_HEIGHT);
    this.goTo('share');
    void this.shareDialog.open(this.report, scene);
  }

  private closeShare() {
    this.shareDialog.close();
    this.goTo('end');
    byId('share').focus({ preventScroll: true });
  }

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const dt = Math.min((now - this.lastFrame) / 1000, MAX_FRAME_SECONDS);
    this.lastFrame = now;
    if (this.screen === 'error' || this.screen === 'paused') return;
    if (this.screen === 'title') {
      this.stage.renderTitle(dt);
      return;
    }
    if (this.screen === 'briefing') {
      this.briefingLeft -= dt;
      if (this.briefingLeft <= 0) this.endBriefing();
    } else if (this.screen === 'playing') this.advance(dt, now);
    this.stage.renderGame(this.game, this.leftover / STEP, this.previous, dt);
    if (this.screen === 'playing') this.placeLabels(dt);
  };

  /** Everything that belongs to a place in the office, as soon as the camera has moved. */
  private placeLabels(dt: number) {
    this.hud.follow(this.stage.locateBall());
    this.chat(dt);
    this.bubbles.update(dt, this.placeForBubble);
  }

  private placeForBubble = (item: Item) => {
    const place = this.stage.locate(item);
    return place && hasRoomForBubble(place) && !this.hud.isNextToBoosts(place) ? place : null;
  };

  /** The nearest person comments on the ball, or panics when it is big enough. */
  private chat(dt: number) {
    this.chatPause -= dt;
    if (this.chatPause > 0 || this.bubbles.isFull) return;
    const { ball, radius, heading } = this.game;
    let nearest = radius + EARSHOT;
    let speaker: Item | null = null;
    for (const item of this.game.items) {
      if (!kindOf(item.kind).person || item.kind === 'procurement') continue;
      if (item.state !== 'resting' || this.bubbles.isTalking(item)) continue;
      const dx = item.x - ball.x;
      const dz = item.z - ball.z;
      // A bubble between the camera and the ball would hide the player.
      if (dx * Math.sin(heading) + dz * Math.cos(heading) > 0) continue;
      const distance = Math.hypot(dx, dz);
      if (distance > nearest || !this.placeForBubble(item)) continue;
      nearest = distance;
      speaker = item;
    }
    if (!speaker) return;
    const isScared = this.game.canSwallow(speaker);
    this.bubbles.say(speaker, remark(isScared, Math.random()), isScared);
    this.chatPause = CHAT_PAUSE_SECONDS;
  }

  /** Celebrates every whole metre once. */
  private celebrateSize() {
    const reached = Math.floor(this.game.radius * 2);
    if (reached <= this.metresReached) return;
    this.metresReached = reached;
    this.stage.milestone();
    this.sound.milestone();
    const { x, y, radius } = this.stage.locateBall();
    this.popups.show(`${reached} m`, placeForMilestone(x, y - radius), true);
  }

  private advance(dt: number, now: number) {
    this.leftover += dt;
    while (this.leftover >= STEP && this.screen === 'playing') {
      this.leftover -= STEP;
      this.previous = { x: this.game.ball.x, z: this.game.ball.z };
      for (const event of this.game.step(this.controls.read())) this.react(event, now);
    }
    if (this.screen !== 'playing') return;
    this.celebrateSize();
    this.hud.update(this.game, now);
    this.tickDown();
  }

  private tickDown() {
    const second = Math.ceil(this.game.timeLeft);
    this.sound.hurry(second <= HURRY_SECONDS);
    if (second > TICKING_SECONDS || second === this.lastTick || second === 0) return;
    this.lastTick = second;
    this.sound.tick();
    this.hud.tick();
  }

  /** Extensions and big catches show what they are worth where they were swallowed. */
  private showWorth(item: Item) {
    const text =
      item.kind === 'calendar'
        ? `+${EXTENSION_SECONDS} s`
        : item.cost > 0 && this.stage.isBigCatch(item) && shortEuros(item.cost);
    const place = text && this.stage.locate(item);
    if (text && place && place.y > topOfFreeArea(place.x)) this.popups.show(text, place);
  }

  private react(event: GameEvent, now: number) {
    switch (event.type) {
      case 'absorb': {
        const { item } = event;
        const count = (this.counts.get(item.kind) ?? 0) + 1;
        this.counts.set(item.kind, count);
        this.showWorth(item);
        this.stage.absorb(item);
        this.sound.pop(kindOf(item.kind).height);
        this.hud.addToFeed(item, now);
        const isGoal = item.kind === 'cmo' || item.kind === 'erp';
        const quip = quipFor(item.kind, count);
        if (quip) this.hud.say(quip, now, isGoal ? 2 : 1);
        if (isGoal) {
          this.stage.celebrate();
          this.sound.fanfare();
          navigator.vibrate?.([60, 40, 120]);
        }
        break;
      }
      case 'bump':
        this.stage.bump(event.item, event.speed);
        this.sound.bump(event.speed);
        if (now - this.lastTooBig > TOO_BIG_PAUSE_MS) {
          this.lastTooBig = now;
          this.hud.say(tooBig(event.item), now, 0);
        }
        break;
      case 'push':
        this.stage.push(event.item);
        break;
      case 'cancel':
        this.stage.cancel(event.items);
        for (const { kind } of event.items) this.counts.set(kind, (this.counts.get(kind) ?? 1) - 1);
        this.sound.cancel();
        navigator.vibrate?.(150);
        this.hud.say(cancelled(event.items.length), now, 2);
        break;
      case 'unlock':
        this.stage.unlock(event.kind);
        this.sound.unlockSize();
        this.announce(event.kind, now);
        break;
      case 'procurement':
        this.stage.addPerson(event.item);
        this.sound.warn();
        this.hud.say(procurementArrives(this.game.canSwallow(event.item), event.reason), now, 2);
        break;
      case 'boost':
        this.stage.boost(event.boost);
        this.sound.boost(event.boost);
        break;
      case 'bundle':
        this.stage.bundle();
        this.sound.bundle(event.size);
        if (isRemarkableBundle(event.size)) this.hud.say(bundled(event.size), now, 1);
        navigator.vibrate?.(40);
        break;
      case 'dash':
        this.stage.dash(this.game.ball.vx, this.game.ball.vz);
        this.sound.dash();
        break;
      case 'end':
        this.end();
        break;
    }
  }

  private announce(kind: KindId, now: number) {
    const { goal } = this.game;
    if (kind === goal?.kind && (kind === 'cmo' || kind === 'erp'))
      this.hud.say(goalInReach(kind), now, 2);
    else this.hud.say(unlocked(kind), now, 0);
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyM') this.toggleMute();
    if (event.code === 'Escape' && this.screen === 'share') this.closeShare();
    if (event.code !== 'Escape' && event.code !== 'KeyP') return;
    if (this.screen === 'playing') this.pause();
    else this.resume();
  };

  private connectButtons() {
    byId('play').addEventListener('click', () => this.start());
    byId('again').addEventListener('click', () => this.start());
    byId('restart').addEventListener('click', () => this.start());
    byId('resume').addEventListener('click', () => this.resume());
    byId('pause').addEventListener('click', () => this.pause());
    byId('mute').addEventListener('click', () => this.toggleMute());
    byId('share').addEventListener('click', () => this.share());
    byId('share-close').addEventListener('click', () => this.closeShare());
  }

  private toggleMute() {
    const muted = !readMuted();
    saveMuted(muted);
    this.sound.setMuted(muted);
    this.updateMuteButton(muted);
  }

  private updateMuteButton(muted: boolean) {
    byId('mute').setAttribute('aria-pressed', String(muted));
  }
}

/** Where the readouts at the top end, in pixels. */
function topOfFreeArea(x: number) {
  const { innerWidth: width, innerHeight: height } = window;
  const isBelowReadouts = width < height || Math.abs(x / width - 0.5) < 0.27;
  if (!isBelowReadouts) return height * 0.1;
  return height < 480 ? height * 0.45 : Math.max(height * 0.35, 275);
}

/** Whether a speech bubble fits there without covering the readouts at the top. */
function hasRoomForBubble({ x, y }: Place) {
  const { innerWidth: width, innerHeight: height } = window;
  return x > width * 0.12 && x < width * 0.88 && y > topOfFreeArea(x) && y < height * 0.9;
}

/** Milestones rise by a few percent of the screen, so they start further down than the readouts end. */
function placeForMilestone(x: number, y: number): Place {
  const { innerHeight: height } = window;
  return { x, y: Math.max(y, topOfFreeArea(x) + height * (height < 480 ? 0.16 : 0.08)) };
}

const newSeed = () => Math.floor(Math.random() * 1_000_000);

function showError(text: string) {
  byId('error-text').textContent = text;
  showScreen('error');
}

async function boot() {
  byId('reload').addEventListener('click', () => location.reload());
  // Signs in the office are painted onto canvases, which do not wait for web fonts.
  await document.fonts.load(`40px ${DISPLAY_FONT}`).catch(() => []);
  try {
    const app = new App();
    if (import.meta.env.DEV) Object.assign(window, { app });
  } catch (error) {
    console.error(error);
    showError('This game needs WebGL 2. Turn on hardware acceleration or try another browser.');
  }
}

void boot();
