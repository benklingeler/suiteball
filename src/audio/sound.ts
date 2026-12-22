/** Lift music and effects, all synthesised, so the game ships without audio files. */

import type { Boost } from '../game/simulation';

/** How much faster the music plays while the time runs out. */
const HURRY = 1.35;
const TEMPO = 116;
const BEAT = 60 / TEMPO;
const LOOKAHEAD_SECONDS = 0.25;
const SCHEDULER_MS = 90;

/** Bass note and chord of each bar as MIDI notes: a bossa nova turnaround. */
const BARS = [
  { bass: 48, chord: [64, 67, 71, 74] },
  { bass: 45, chord: [60, 64, 67, 71] },
  { bass: 50, chord: [60, 65, 69, 72] },
  { bass: 43, chord: [59, 65, 69, 76] },
] as const;
const CHORD_STEPS = [0, 3, 6, 10, 13];
const MELODY = [
  [0, 79],
  [3, 76],
  [6, 74],
  [10, 76],
  [16, 72],
  [22, 74],
  [26, 76],
  [32, 77],
  [35, 76],
  [38, 74],
  [42, 72],
  [48, 71],
  [54, 74],
  [58, 67],
] as const;
const STEPS_PER_BAR = 16;

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

interface Tone {
  from: number;
  to?: number;
  length: number;
  volume: number;
  type?: OscillatorType;
  delay?: number;
}

export class Sound {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: number | undefined;
  private step = 0;
  private nextStepAt = 0;
  private combo = 0;
  private lastPop = 0;
  private isHurried = false;

  constructor(private muted: boolean) {}

  /** Browsers allow sound only after a click, tap or key press. */
  unlock() {
    this.prepare();
    if (this.context?.state === 'suspended') void this.context.resume();
  }

  /** Opening the audio device takes up to a second, so this happens before the game starts. */
  prepare() {
    if (this.context || !('AudioContext' in window)) return;
    const context = new AudioContext();
    const master = context.createGain();
    const limiter = context.createDynamicsCompressor();
    master.gain.value = this.muted ? 0 : 0.7;
    master.connect(limiter).connect(context.destination);
    const music = context.createGain();
    music.gain.value = 0.3;
    music.connect(master);

    const noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;

    this.context = context;
    this.master = master;
    this.music = music;
    this.noise = noise;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.7, this.context.currentTime, 0.02);
    }
  }

  startMusic() {
    if (!this.context || this.timer !== undefined) return;
    this.nextStepAt = this.context.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), SCHEDULER_MS);
  }

  stopMusic() {
    window.clearInterval(this.timer);
    this.timer = undefined;
  }

  /** Plays the music faster while the time runs out. */
  hurry(isHurried: boolean) {
    this.isHurried = isHurried;
  }

  restartMusic() {
    this.step = 0;
    this.isHurried = false;
    this.stopMusic();
    this.startMusic();
  }

  pop(size: number) {
    const now = performance.now();
    this.combo = now - this.lastPop < 700 ? Math.min(this.combo + 1, 16) : 0;
    this.lastPop = now;
    const scale = [0, 2, 4, 7, 9];
    const note = 67 + (scale[this.combo % 5] ?? 0) + Math.floor(this.combo / 5) * 12;
    const from = frequency(note - Math.min(size, 3) * 9);
    this.tone({ from, to: from * 1.6, length: 0.11, volume: 0.22, type: 'triangle' });
    if (size > 1) this.tone({ from: 150, to: 55, length: 0.22, volume: 0.4 });
  }

  bump(speed: number) {
    const volume = Math.min(0.12 + speed * 0.04, 0.4);
    this.tone({ from: 130, to: 50, length: 0.16, volume });
    this.hiss(0.06, volume * 0.4, 900);
  }

  dash() {
    this.hiss(0.3, 0.22, 1800);
    this.tone({ from: 220, to: 520, length: 0.2, volume: 0.1, type: 'triangle' });
  }

  cancel() {
    for (const [index, note] of [67, 63, 58, 51].entries()) {
      this.tone({
        from: frequency(note),
        length: 0.17,
        volume: 0.16,
        type: 'square',
        delay: index * 0.09,
      });
    }
    this.hiss(0.18, 0.25, 3000);
  }

  warn() {
    this.tone({ from: 392, length: 0.13, volume: 0.14, type: 'square' });
    this.tone({ from: 392, length: 0.13, volume: 0.14, type: 'square', delay: 0.2 });
  }

  unlockSize() {
    this.tone({ from: frequency(76), length: 0.12, volume: 0.12, type: 'triangle' });
    this.tone({ from: frequency(83), length: 0.2, volume: 0.12, type: 'triangle', delay: 0.09 });
  }

  boost(boost: Boost) {
    if (boost === 'magnet') {
      this.tone({ from: 180, to: 720, length: 0.45, volume: 0.16, type: 'sawtooth' });
      this.tone({ from: 270, to: 1080, length: 0.45, volume: 0.08, type: 'triangle' });
      return;
    }
    this.hiss(0.25, 0.16, 4200);
    for (const [index, note] of [72, 76, 79].entries()) {
      const delay = 0.06 + index * 0.06;
      this.tone({ from: frequency(note), length: 0.12, volume: 0.14, type: 'triangle', delay });
    }
  }

  /** Every bundle in a row sounds higher than the one before. */
  bundle(size: number) {
    const root = 72 + Math.min(Math.floor(size / 10) - 1, 6) * 2;
    for (const [index, step] of [0, 7, 12].entries()) {
      const from = frequency(root + step);
      this.tone({ from, length: 0.22, volume: 0.15, type: 'square', delay: index * 0.07 });
    }
  }

  /** The ball has grown by another metre. */
  milestone() {
    this.tone({ from: 90, to: 45, length: 0.4, volume: 0.4 });
    for (const [index, note] of [67, 74, 79, 83].entries()) {
      const delay = index * 0.07;
      this.tone({ from: frequency(note), length: 0.3, volume: 0.15, type: 'triangle', delay });
    }
  }

  tick() {
    this.tone({ from: 980, length: 0.05, volume: 0.14, type: 'square' });
  }

  fanfare() {
    for (const [index, note] of [60, 64, 67, 72, 76, 79].entries()) {
      const delay = index * 0.09;
      this.tone({ from: frequency(note), length: 0.45, volume: 0.17, type: 'triangle', delay });
    }
  }

  lose() {
    for (const [index, note] of [64, 62, 60, 55].entries()) {
      this.tone({
        from: frequency(note),
        length: 0.4,
        volume: 0.17,
        type: 'triangle',
        delay: index * 0.22,
      });
    }
  }

  private tone(tone: Tone, output = this.master, at?: number) {
    const { context } = this;
    if (!context || !output) return;
    const start = (at ?? context.currentTime) + (tone.delay ?? 0);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = tone.type ?? 'sine';
    oscillator.frequency.setValueAtTime(tone.from, start);
    if (tone.to) oscillator.frequency.exponentialRampToValueAtTime(tone.to, start + tone.length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(tone.volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.length);
    oscillator.connect(gain).connect(output);
    oscillator.start(start);
    oscillator.stop(start + tone.length + 0.02);
  }

  private hiss(length: number, volume: number, cutoff: number, output = this.master, at?: number) {
    const { context, noise } = this;
    if (!context || !output || !noise) return;
    const start = at ?? context.currentTime;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noise;
    filter.type = 'highpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(output);
    source.start(start);
    source.stop(start + length);
  }

  private schedule() {
    const { context } = this;
    if (!context) return;
    // After a pause in a background tab, continue from now instead of catching up.
    this.nextStepAt = Math.max(this.nextStepAt, context.currentTime);
    while (this.nextStepAt < context.currentTime + LOOKAHEAD_SECONDS) {
      this.playStep(this.step, this.nextStepAt);
      this.step = (this.step + 1) % (STEPS_PER_BAR * BARS.length * 2);
      this.nextStepAt += BEAT / 4 / (this.isHurried ? HURRY : 1);
    }
  }

  private playStep(step: number, at: number) {
    const { music } = this;
    const bar = BARS[Math.floor(step / STEPS_PER_BAR) % BARS.length];
    const position = step % STEPS_PER_BAR;
    if (!bar) return;
    if (position === 0 || position === 6 || position === 8 || position === 14) {
      const fifth = position === 6 || position === 8 ? 7 : 0;
      this.tone({ from: frequency(bar.bass + fifth), length: 0.3, volume: 0.5 }, music, at);
    }
    if (CHORD_STEPS.includes(position)) {
      for (const note of bar.chord) {
        this.tone(
          { from: frequency(note), length: 0.2, volume: 0.09, type: 'triangle' },
          music,
          at,
        );
      }
    }
    if (position % 2 === 0) this.hiss(0.04, position % 4 === 0 ? 0.05 : 0.1, 7000, music, at);
    const isSecondRound = step >= STEPS_PER_BAR * BARS.length;
    const melodyStep = step % (STEPS_PER_BAR * BARS.length);
    const note = isSecondRound && MELODY.find(([noteStep]) => noteStep === melodyStep);
    if (note) this.tone({ from: frequency(note[1]), length: 0.34, volume: 0.24 }, music, at);
  }
}
