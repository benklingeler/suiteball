import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { FLOOR_ORDER } from './layers';

const POOL = 10;
const SECONDS = 0.45;

interface Wave {
  mesh: Mesh<RingGeometry, MeshBasicMaterial>;
  age: number;
  from: number;
  to: number;
}

/** Rings that spread over the floor when something heavy happens. */
export class Shockwaves {
  readonly group = new Group();
  private readonly waves: Wave[];
  private next = 0;

  constructor() {
    const geometry = new RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2);
    this.waves = Array.from({ length: POOL }, (_, index) => {
      const mesh = new Mesh(
        geometry,
        new MeshBasicMaterial({ transparent: true, depthWrite: false }),
      );
      mesh.position.y = 0.03;
      mesh.renderOrder = FLOOR_ORDER.waves + index;
      mesh.visible = false;
      this.group.add(mesh);
      return { mesh, age: SECONDS, from: 0, to: 0 };
    });
  }

  add(x: number, z: number, from: number, to: number, color: string) {
    const wave = this.waves[this.next];
    if (!wave) return;
    this.next = (this.next + 1) % POOL;
    wave.age = 0;
    wave.from = from;
    wave.to = to;
    wave.mesh.position.x = x;
    wave.mesh.position.z = z;
    wave.mesh.material.color.set(color);
    wave.mesh.visible = true;
  }

  update(dt: number) {
    for (const wave of this.waves) {
      if (!wave.mesh.visible) continue;
      wave.age += dt;
      const share = Math.min(wave.age / SECONDS, 1);
      const eased = 1 - (1 - share) ** 3;
      const radius = wave.from + (wave.to - wave.from) * eased;
      wave.mesh.scale.set(radius, 1, radius);
      wave.mesh.material.opacity = (1 - share) * 0.85;
      wave.mesh.visible = share < 1;
    }
  }
}
