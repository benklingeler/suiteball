import {
  CanvasTexture,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  Quaternion,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { COLORS } from './palette';

const STIFFNESS = 260;
const DAMPING = 15;
const LARGEST_STRETCH = 0.34;

const ahead = new Vector3(1, 0, 0);
const axis = new Vector3();
const spin = new Quaternion();
const back = new Quaternion();

/**
 * The player. It rolls, and it also stretches along a direction in the world like a rubber ball:
 * the outer group is turned to that direction and scaled, the inner one turns back and rolls.
 */
export class Ball {
  readonly group = new Group();
  /** Everything that sticks to the ball belongs in here. */
  readonly surface = new Group();
  /** How far the ball has rolled. */
  readonly turn = new Quaternion();
  private readonly core: Mesh;
  private readonly direction = new Vector3(1, 0, 0);
  private stretch = 0;
  private stretchSpeed = 0;
  private gulp = 0;

  constructor(private readonly calm: boolean) {
    this.core = new Mesh(
      new SphereGeometry(1, 56, 40),
      new MeshPhysicalMaterial({
        map: createDots(),
        roughness: 0.42,
        clearcoat: 0.7,
        clearcoatRoughness: 0.18,
      }),
    );
    this.core.castShadow = true;
    this.core.receiveShadow = true;
    this.surface.add(this.core);
    this.group.add(this.surface);
  }

  reset() {
    this.turn.identity();
    this.stretch = this.stretchSpeed = this.gulp = 0;
  }

  /** Swallowing makes the ball swell for a moment. */
  swell(amount: number) {
    this.gulp = Math.min(this.gulp + amount, 0.13);
  }

  /** Positive amounts stretch the ball along the direction, negative ones flatten it. */
  kick(x: number, z: number, amount: number) {
    const length = Math.hypot(x, z);
    if (length < 0.01) return;
    this.direction.set(x / length, 0, z / length);
    this.stretch = 0;
    this.stretchSpeed = amount * 16;
  }

  roll(dx: number, dz: number, radius: number) {
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-5) return;
    axis.set(dz / distance, 0, -dx / distance);
    this.turn.premultiply(spin.setFromAxisAngle(axis, distance / radius)).normalize();
  }

  update(x: number, z: number, radius: number, dt: number) {
    this.gulp *= Math.exp(-9 * dt);
    this.stretchSpeed += (-STIFFNESS * this.stretch - DAMPING * this.stretchSpeed) * dt;
    this.stretch += this.stretchSpeed * dt;
    const stretch = this.calm
      ? 0
      : Math.min(Math.max(this.stretch, -LARGEST_STRETCH), LARGEST_STRETCH);
    const size = this.calm ? 1 : 1 + this.gulp;
    const across = size / Math.sqrt(1 + stretch);

    this.group.position.set(x, radius * across, z);
    this.group.quaternion.setFromUnitVectors(ahead, this.direction);
    this.group.scale.set(size * (1 + stretch), across, across);
    this.surface.quaternion.copy(back.copy(this.group.quaternion).invert()).multiply(this.turn);
    this.core.scale.setScalar(radius);
  }
}

function createDots() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = COLORS.pink;
  c.fillRect(0, 0, 1024, 512);
  c.fillStyle = '#ffd9e5';
  for (let row = 0; row < 5; row++) {
    const latitude = ((row + 0.5) / 5 - 0.5) * Math.PI;
    // Dots are drawn wider towards the poles, where the sphere squeezes the texture.
    const width = 1 / Math.max(Math.cos(latitude), 0.3);
    const count = Math.round(10 * Math.cos(latitude));
    for (let column = 0; column <= count; column++) {
      const x = ((column + (row % 2) * 0.5) / count) * 1024;
      c.beginPath();
      c.ellipse(x, ((row + 0.5) / 5) * 512, 25 * width, 25, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
