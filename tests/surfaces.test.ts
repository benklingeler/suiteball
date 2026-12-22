import { BoxGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { KIND_IDS } from '../src/game/catalog';
import { Game } from '../src/game/simulation';
import { buildProp } from '../src/render/props';
import { SurfaceScan } from './surfaces';

/**
 * Surfaces closer than this fight for the same pixels and flicker when the camera moves. It is
 * three depth steps of a 24-bit buffer with the camera's near plane at the longest view distance.
 */
const OFFICE_GAP = 0.0026;
const CITY_GAP = 0.03;

/** Just enough of a canvas to build textures without a browser. */
function stubCanvas() {
  const context = new Proxy(
    {},
    { get: (_, name) => (name === 'measureText' ? () => ({ width: 900 }) : () => context) },
  );
  vi.stubGlobal('document', {
    createElement: () => ({ width: 1, height: 1, getContext: () => context }),
  });
}

describe('surfaces', () => {
  beforeAll(stubCanvas);

  it('finds two colours on the same plane', () => {
    const scan = new SurfaceScan();
    scan.addGeometry(new BoxGeometry(1, 1, 1), new Matrix4(), 'red', 'a');
    scan.addGeometry(new BoxGeometry(0.5, 1, 0.5), new Matrix4(), 'blue', 'b');
    expect(scan.conflicts(OFFICE_GAP).length).toBeGreaterThan(0);
  });

  it.each(KIND_IDS)('do not flicker on: %s', (kind) => {
    const scan = new SurfaceScan();
    scan.addGeometry(buildProp(kind), new Matrix4(), '', kind);
    expect(scan.conflicts(OFFICE_GAP)).toEqual([]);
  });

  it('do not flicker in the room', async () => {
    const { createRoom } = await import('../src/render/room');
    const { createSightline } = await import('../src/render/materials');
    const scan = new SurfaceScan();
    scan.addObject(createRoom(createSightline()));
    expect(scan.conflicts(OFFICE_GAP)).toEqual([]);
  });

  it('do not flicker in the city', async () => {
    const { City } = await import('../src/render/city');
    const scan = new SurfaceScan();
    scan.addObject(new City().group);
    const undersides = 'facing 0,-200,0';
    const visible = scan.conflicts(CITY_GAP).filter((conflict) => !conflict.includes(undersides));
    expect(visible).toEqual([]);
  });

  it.each([1, 2, 3])('do not flicker between things in the furnished office %i', async (seed) => {
    const { createRoom } = await import('../src/render/room');
    const { createSightline } = await import('../src/render/materials');
    const scan = new SurfaceScan();
    scan.addObject(createRoom(createSightline()));
    const props = new Map(KIND_IDS.map((kind) => [kind, buildProp(kind)]));
    for (const { id, kind, x, y, z, yaw } of new Game(seed).items) {
      const turn = new Quaternion().setFromEuler(new Euler(0, yaw, 0));
      const matrix = new Matrix4().compose(new Vector3(x, y, z), turn, new Vector3(1, 1, 1));
      scan.addGeometry(props.get(kind) as BoxGeometry, matrix, '', `${kind} ${id}`);
    }
    expect(scan.conflicts(OFFICE_GAP, true)).toEqual([]);
  });
});
