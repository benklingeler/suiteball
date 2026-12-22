import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';

const CAPACITY = 220;

interface Piece {
  position: Vector3;
  velocity: Vector3;
  spin: number;
  size: number;
  life: number;
}

const matrix = new Matrix4();
const rotation = new Quaternion();
const euler = new Euler();
const scale = new Vector3();
const color = new Color();

export class Confetti {
  readonly mesh = new InstancedMesh(
    new BoxGeometry(1, 0.15, 1),
    new MeshLambertMaterial({ color: '#ffffff' }),
    CAPACITY,
  );
  private readonly pieces: Piece[] = Array.from({ length: CAPACITY }, () => ({
    position: new Vector3(),
    velocity: new Vector3(),
    spin: 0,
    size: 0,
    life: 0,
  }));
  private next = 0;
  private active = true;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    for (let index = 0; index < CAPACITY; index++)
      this.mesh.setColorAt(index, color.set('#ffffff'));
  }

  burst(origin: Vector3, amount: number, force: number, size: number, colors: readonly string[]) {
    for (let count = 0; count < amount; count++) {
      const index = this.next;
      this.next = (this.next + 1) % CAPACITY;
      const piece = this.pieces[index];
      if (!piece) return;
      const angle = Math.random() * Math.PI * 2;
      const outward = (0.3 + Math.random() * 0.7) * force;
      piece.position.copy(origin);
      piece.velocity.set(
        Math.cos(angle) * outward,
        (0.4 + Math.random()) * force,
        Math.sin(angle) * outward,
      );
      piece.spin = Math.random() * 12;
      piece.size = size * (0.6 + Math.random() * 0.8);
      piece.life = 0.7 + Math.random() * 0.6;
      this.mesh.setColorAt(index, color.set(colors[count % colors.length] ?? '#ffffff'));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.active = true;
  }

  update(dt: number) {
    if (!this.active) return;
    this.active = false;
    this.pieces.forEach((piece, index) => {
      if (piece.life > 0) {
        this.active = true;
        piece.life -= dt;
        piece.velocity.y -= 9 * dt;
        piece.velocity.multiplyScalar(Math.exp(-1.2 * dt));
        piece.position.addScaledVector(piece.velocity, dt);
        if (piece.position.y < 0.02) piece.position.y = 0.02;
      }
      const size = piece.size * Math.min(Math.max(piece.life, 0) * 4, 1);
      euler.set(piece.life * piece.spin, piece.spin, piece.life * piece.spin * 0.7);
      matrix.compose(piece.position, rotation.setFromEuler(euler), scale.setScalar(size));
      this.mesh.setMatrixAt(index, matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
