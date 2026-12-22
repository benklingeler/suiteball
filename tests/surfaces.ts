import { type BufferGeometry, Color, InstancedMesh, Matrix4, Mesh, type Object3D } from 'three';

type Point = readonly [number, number];

interface Triangle {
  owner: string;
  look: string;
  offset: number;
  points: [Point, Point, Point];
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
  centre: string;
}

/** Overlaps smaller than this many square metres are not visible. */
const SMALLEST_AREA = 2e-5;
const NORMAL_STEPS = 200;

/** Collects triangles and finds differently coloured ones that lie on top of each other. */
export class SurfaceScan {
  private readonly planes = new Map<string, Triangle[]>();

  addObject(root: Object3D) {
    root.updateMatrixWorld(true);
    root.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const { color, side } = object.material;
      const base = `${object.material.map ? object.material.uuid : ''}#${color?.getHexString()}`;
      const instances = object instanceof InstancedMesh ? object.count : 1;
      for (let index = 0; index < instances; index++) {
        const matrix = object.matrixWorld.clone();
        let look = base;
        if (object instanceof InstancedMesh) {
          const local = new Matrix4();
          object.getMatrixAt(index, local);
          matrix.multiply(local);
          const tint = new Color();
          if (object.instanceColor) object.getColorAt(index, tint);
          look += tint.getHexString();
        }
        this.addGeometry(object.geometry, matrix, look, `${object.uuid}/${index}/${side}`);
      }
    });
  }

  addGeometry(geometry: BufferGeometry, matrix: Matrix4, look: string, owner: string) {
    const source = geometry.index ? geometry.toNonIndexed() : geometry;
    const position = source.getAttribute('position');
    const color = source.getAttribute('color');
    const uv = source.getAttribute('uv');
    const m = matrix.elements;
    const corner = (index: number) => {
      const x = position.getX(index);
      const y = position.getY(index);
      const z = position.getZ(index);
      return [0, 1, 2].map(
        (row) =>
          (m[row] as number) * x +
          (m[row + 4] as number) * y +
          (m[row + 8] as number) * z +
          (m[row + 12] as number),
      ) as [number, number, number];
    };
    for (let index = 0; index < position.count; index += 3) {
      const a = corner(index);
      const b = corner(index + 1);
      const c = corner(index + 2);
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
      const f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
      const n = [
        e[1] * f[2] - e[2] * f[1],
        e[2] * f[0] - e[0] * f[2],
        e[0] * f[1] - e[1] * f[0],
      ] as const;
      const length = Math.hypot(...n);
      if (length < SMALLEST_AREA * 2) continue;
      const normal = n.map((value) => value / length) as [number, number, number];
      const axis = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
      const flat = ([x, y, z]: [number, number, number]): Point =>
        axis === 0 ? [y, z] : axis === 1 ? [x, z] : [x, y];
      const points: [Point, Point, Point] = [flat(a), flat(b), flat(c)];
      const us = points.map(([u]) => u);
      const vs = points.map(([, v]) => v);
      const key = normal.map((value) => Math.round(value * NORMAL_STEPS)).join();
      const list = this.planes.get(key) ?? [];
      if (list.length === 0) this.planes.set(key, list);
      list.push({
        owner,
        look: color ? look + shade(color, uv, index) : look,
        offset: normal[0] * a[0] + normal[1] * a[1] + normal[2] * a[2],
        points,
        minU: Math.min(...us),
        maxU: Math.max(...us),
        minV: Math.min(...vs),
        maxV: Math.max(...vs),
        centre: a.map((v, i) => ((v + (b[i] as number) + (c[i] as number)) / 3).toFixed(2)).join(),
      });
    }
  }

  /** Pairs of surfaces that are closer than the gap. With `apart`, only between two owners. */
  conflicts(gap: number, apart = false): string[] {
    const found = new Set<string>();
    for (const [normal, list] of this.planes) {
      // Sorted along one direction, so each surface only meets the ones right next to it.
      list.sort((a, b) => a.minU - b.minU);
      for (let i = 0; i < list.length; i++) {
        const first = list[i] as Triangle;
        for (let j = i + 1; j < list.length; j++) {
          const second = list[j] as Triangle;
          if (second.minU >= first.maxU) break;
          const distanceApart = Math.abs(second.offset - first.offset);
          if (distanceApart >= gap) continue;
          if (first.minV >= second.maxV || second.minV >= first.maxV) continue;
          if (first.look === second.look || (apart && first.owner === second.owner)) continue;
          if (sharedArea(first.points, second.points) < SMALLEST_AREA) continue;
          const distance = distanceApart.toFixed(4);
          found.add(
            `${first.look} | ${second.look} facing ${normal} gap ${distance} at ${first.centre}`,
          );
        }
      }
    }
    return [...found];
  }
}

type Attribute = ReturnType<BufferGeometry['getAttribute']>;

/** The colour without its brightness, because lower parts are darkened, and the place in the atlas. */
function shade(color: Attribute, uv: Attribute, index: number) {
  const rgb = [color.getX(index), color.getY(index), color.getZ(index)];
  const brightest = Math.max(...rgb) || 1;
  const hue = rgb.map((value) => Math.round((value / brightest) * 40)).join('.');
  const printed = uv.getX(index) !== uv.getX(index + 1) || uv.getX(index) !== uv.getX(index + 2);
  return `${hue}${printed ? ' print' : ''}`;
}

function sharedArea(subject: readonly Point[], clip: readonly Point[]) {
  const direction = Math.sign(area(clip)) || 1;
  let polygon = [...subject];
  for (let index = 0; index < clip.length && polygon.length > 0; index++) {
    const from = clip[index] as Point;
    const to = clip[(index + 1) % clip.length] as Point;
    const side = ([u, v]: Point) =>
      direction * ((to[0] - from[0]) * (v - from[1]) - (to[1] - from[1]) * (u - from[0]));
    const next: Point[] = [];
    for (let at = 0; at < polygon.length; at++) {
      const p = polygon[at] as Point;
      const q = polygon[(at + 1) % polygon.length] as Point;
      const sideP = side(p);
      const sideQ = side(q);
      if (sideP >= 0) next.push(p);
      if (sideP >= 0 === sideQ >= 0) continue;
      const share = sideP / (sideP - sideQ);
      next.push([p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share]);
    }
    polygon = next;
  }
  return Math.abs(area(polygon));
}

function area(points: readonly Point[]) {
  let sum = 0;
  points.forEach(([u, v], index) => {
    const [nextU, nextV] = points[(index + 1) % points.length] as Point;
    sum += u * nextV - nextU * v;
  });
  return sum / 2;
}
