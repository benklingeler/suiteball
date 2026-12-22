import type { Input } from '../game/simulation';

const STICK_RADIUS = 56;
const DEAD_ZONE = 0.12;

const DIRECTIONS: Record<string, readonly [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

interface Elements {
  surface: HTMLElement;
  stick: HTMLElement;
  knob: HTMLElement;
  dashButton: HTMLElement;
}

/** Keyboard, and a joystick that appears wherever a finger or the mouse presses. */
export class Controls {
  enabled = false;
  private readonly held = new Set<string>();
  private pointer: { id: number; x: number; y: number } | null = null;
  private stickX = 0;
  private stickY = 0;
  private dashRequested = false;

  constructor(private readonly elements: Elements) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.release());

    const { surface, dashButton } = elements;
    surface.addEventListener('pointerdown', this.onPointerDown);
    surface.addEventListener('pointermove', this.onPointerMove);
    surface.addEventListener('pointerup', this.onPointerEnd);
    surface.addEventListener('pointercancel', this.onPointerEnd);
    surface.addEventListener('contextmenu', (event) => event.preventDefault());
    dashButton.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.requestDash();
    });
  }

  read(): Input {
    let x = this.stickX;
    let y = this.stickY;
    for (const code of this.held) {
      const direction = DIRECTIONS[code];
      if (!direction) continue;
      x += direction[0];
      y += direction[1];
    }
    const length = Math.max(Math.hypot(x, y), 1);
    const dash = this.dashRequested;
    this.dashRequested = false;
    return { x: x / length, y: y / length, dash };
  }

  release() {
    this.held.clear();
    this.dashRequested = false;
    this.dropStick();
  }

  private requestDash() {
    if (this.enabled) this.dashRequested = true;
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (!this.enabled || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) this.requestDash();
    }
    if (!(event.code in DIRECTIONS)) return;
    event.preventDefault();
    this.held.add(event.code);
  };

  private onPointerDown = (event: PointerEvent) => {
    if (!this.enabled || this.pointer || event.button !== 0) return;
    this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    this.elements.surface.setPointerCapture(event.pointerId);
    const { stick } = this.elements;
    stick.style.left = `${event.clientX}px`;
    stick.style.top = `${event.clientY}px`;
    stick.hidden = false;
    this.moveKnob(0, 0);
  };

  private onPointerMove = (event: PointerEvent) => {
    if (event.pointerId !== this.pointer?.id) return;
    const dx = event.clientX - this.pointer.x;
    const dy = event.clientY - this.pointer.y;
    const distance = Math.hypot(dx, dy);
    const strength = Math.min(distance / STICK_RADIUS, 1);
    const unitX = distance > 0 ? dx / distance : 0;
    const unitY = distance > 0 ? dy / distance : 0;
    const force = strength < DEAD_ZONE ? 0 : strength;
    this.stickX = unitX * force;
    this.stickY = -unitY * force;
    this.moveKnob(unitX * strength * STICK_RADIUS, unitY * strength * STICK_RADIUS);
  };

  private onPointerEnd = (event: PointerEvent) => {
    if (event.pointerId === this.pointer?.id) this.dropStick();
  };

  private dropStick() {
    this.pointer = null;
    this.stickX = 0;
    this.stickY = 0;
    this.elements.stick.hidden = true;
  }

  private moveKnob(x: number, y: number) {
    this.elements.knob.style.transform = `translate(${x}px, ${y}px)`;
  }
}
