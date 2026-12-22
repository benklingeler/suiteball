import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';

interface Behaviour {
  capacity: number;
  gravity: number;
  drag: number;
  /** Seconds. */
  life: [number, number];
  /** How much larger a piece gets during its life. */
  growth: number;
  /** Share of the force that goes up. */
  lift: [number, number];
}

interface Piece {
  position: Vector3;
  velocity: Vector3;
  spin: number;
  size: number;
  life: number;
  age: number;
}

const matrix = new Matrix4();
const rotation = new Quaternion();
const euler = new Euler();
const scale = new Vector3();
const color = new Color();

const random = ([min, max]: [number, number]) => min + Math.random() * (max - min);

export class Particles {
  readonly mesh: InstancedMesh;
  private readonly pieces: Piece[];
  private next = 0;
  private active = true;

  constructor(
    geometry: BufferGeometry,
    private readonly behaviour: Behaviour,
  ) {
    const { capacity } = behaviour;
    this.pieces = Array.from({ length: capacity }, () => ({
      position: new Vector3(),
      velocity: new Vector3(),
      spin: 0,
      size: 0,
      life: 1,
      age: 1,
    }));
    this.mesh = new InstancedMesh(
      geometry,
      new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }),
      capacity,
    );
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    for (let index = 0; index < capacity; index++) this.mesh.setColorAt(index, color.set('#fff'));
  }

  burst(origin: Vector3, amount: number, force: number, size: number, colors: readonly string[]) {
    for (let count = 0; count < amount; count++) {
      const index = this.next;
      this.next = (this.next + 1) % this.behaviour.capacity;
      const piece = this.pieces[index];
      if (!piece) return;
      const angle = Math.random() * Math.PI * 2;
      const outward = (0.3 + Math.random() * 0.7) * force;
      piece.position.copy(origin);
      piece.velocity.set(
        Math.cos(angle) * outward,
        random(this.behaviour.lift) * force,
        Math.sin(angle) * outward,
      );
      piece.spin = Math.random() * 12;
      piece.size = size * (0.6 + Math.random() * 0.8);
      piece.life = random(this.behaviour.life);
      piece.age = 0;
      this.mesh.setColorAt(index, color.set(colors[count % colors.length] ?? '#ffffff'));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.active = true;
  }

  update(dt: number) {
    if (!this.active) return;
    this.active = false;
    const { gravity, drag, growth } = this.behaviour;
    this.pieces.forEach((piece, index) => {
      const left = Math.max(piece.life - piece.age, 0);
      if (left > 0) {
        this.active = true;
        piece.age += dt;
        piece.velocity.y -= gravity * dt;
        piece.velocity.multiplyScalar(Math.exp(-drag * dt));
        piece.position.addScaledVector(piece.velocity, dt);
        if (piece.position.y < 0.02) piece.position.y = 0.02;
      }
      const share = Math.min(piece.age / piece.life, 1);
      const size = piece.size * (1 + growth * share) * Math.min(left * 4, 1);
      euler.set(left * piece.spin, piece.spin, left * piece.spin * 0.7);
      matrix.compose(piece.position, rotation.setFromEuler(euler), scale.setScalar(size));
      this.mesh.setMatrixAt(index, matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export const createConfetti = () =>
  new Particles(new BoxGeometry(1, 0.12, 0.7), {
    capacity: 380,
    gravity: 9,
    drag: 1.2,
    life: [0.7, 1.4],
    growth: 0,
    lift: [0.4, 1.4],
  });

export const createDust = () =>
  new Particles(new IcosahedronGeometry(0.5, 1), {
    capacity: 130,
    gravity: -0.4,
    drag: 3.5,
    life: [0.35, 0.65],
    growth: 1.6,
    lift: [0.1, 0.5],
  });
