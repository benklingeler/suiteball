import {
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
} from 'three';
import { COLORS } from './palette';

const ARROW: readonly [number, number][] = [
  [0, 0.62],
  [0.56, 0],
  [0.22, 0],
  [0.22, -0.5],
  [-0.22, -0.5],
  [-0.22, 0],
  [-0.56, 0],
];

/** An arrow lying flat that points to positive z, `grow` metres wider on every side. */
function arrow(depth: number, grow: number) {
  const shape = new Shape();
  for (const [index, [x, y]] of ARROW.entries()) {
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new ExtrudeGeometry(shape, {
    depth,
    bevelSize: 0.05 + grow,
    bevelThickness: 0.05,
    bevelSegments: 4,
  }).rotateX(Math.PI / 2);
}

/** Floats above the ball and shows the way to the next goal. */
export class Pointer {
  readonly group = new Group();

  constructor() {
    const face = new Mesh(
      arrow(0.1, 0),
      new MeshStandardMaterial({
        color: COLORS.pink,
        emissive: COLORS.pink,
        emissiveIntensity: 0.4,
        roughness: 0.35,
      }),
    );
    const outline = new Mesh(arrow(0.02, 0.075), new MeshBasicMaterial({ color: COLORS.ink }));
    outline.position.y = -0.08;
    this.group.add(face, outline);
    this.hide();
  }

  hide() {
    this.group.visible = false;
  }

  show(x: number, y: number, z: number, yaw: number, size: number) {
    this.group.visible = true;
    this.group.position.set(x, y, z);
    this.group.scale.setScalar(size);
    this.group.rotation.set(0, yaw, 0);
  }
}
