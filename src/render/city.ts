import {
  BackSide,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { between, createRng, pick } from '../game/rng';

export const HAZE = '#d9eff5';

const ZENITH = '#7cc4e8';
const STREET_LEVEL = -30;
const BUILDINGS = 170;
const CLOUDS = 16;
const PUFFS = 5;
const FACADES = ['#ffffff', '#f6dfc4', '#e8a792', '#b9d9cd', '#a9c8dc', '#f3cf86'];

const matrix = new Matrix4();
const position = new Vector3();
const scale = new Vector3();
const upright = new Quaternion();
const color = new Color();

function createSky() {
  const geometry = new SphereGeometry(260, 24, 16);
  const points = geometry.getAttribute('position');
  const colors = new Float32Array(points.count * 3);
  const horizon = new Color(HAZE);
  const zenith = new Color(ZENITH);
  for (let index = 0; index < points.count; index++) {
    const height = Math.min(Math.max(points.getY(index) / 130, 0), 1);
    color.lerpColors(horizon, zenith, height).toArray(colors, index * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return new Mesh(
    geometry,
    new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false }),
  );
}

function createFacade() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#7fa3b5';
  for (let index = 0; index < 16; index++) {
    c.fillRect((index % 4) * 32 + 7, Math.floor(index / 4) * 32 + 6, 18, 20);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(1.5, 4);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createBuildings() {
  const rng = createRng(7);
  const mesh = new InstancedMesh(
    new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    new MeshStandardMaterial({ map: createFacade(), roughness: 0.8 }),
    BUILDINGS,
  );
  for (let index = 0; index < BUILDINGS; index++) {
    const angle = (index / BUILDINGS) * Math.PI * 2 * 5;
    const distance = 58 + (index / BUILDINGS) * 110 + between(rng, -6, 6);
    position.set(Math.cos(angle) * distance, STREET_LEVEL, Math.sin(angle) * distance);
    scale.set(between(rng, 8, 15), between(rng, 20, 34 + distance * 0.14), between(rng, 8, 15));
    mesh.setMatrixAt(index, matrix.compose(position, upright, scale));
    mesh.setColorAt(index, color.set(pick(rng, FACADES)));
  }
  mesh.frustumCulled = false;
  return mesh;
}

function createClouds() {
  const rng = createRng(11);
  const mesh = new InstancedMesh(
    new IcosahedronGeometry(1, 2),
    new MeshBasicMaterial({ color: '#ffffff', fog: false }),
    CLOUDS * PUFFS,
  );
  for (let cloud = 0; cloud < CLOUDS; cloud++) {
    const angle = (cloud / CLOUDS) * Math.PI * 2;
    const distance = between(rng, 150, 210);
    const height = between(rng, 26, 62);
    const size = between(rng, 5, 9);
    for (let puff = 0; puff < PUFFS; puff++) {
      const along = (puff - (PUFFS - 1) / 2) * size * 0.85;
      position.set(
        Math.cos(angle) * distance - Math.sin(angle) * along,
        height,
        Math.sin(angle) * distance + Math.cos(angle) * along,
      );
      const width = size * (1.15 - Math.abs(puff - 2) * 0.24) * between(rng, 0.9, 1.1);
      scale.set(width, width * 0.62, width);
      mesh.setMatrixAt(cloud * PUFFS + puff, matrix.compose(position, upright, scale));
    }
  }
  mesh.frustumCulled = false;
  return mesh;
}

/** The view from the windows. The office is on a high floor. */
export class City {
  readonly group = new Group();
  private readonly clouds = createClouds();

  constructor() {
    const street = new Mesh(
      new CircleGeometry(260, 48),
      new MeshStandardMaterial({ color: '#9cc9b4', roughness: 1 }),
    );
    street.rotation.x = -Math.PI / 2;
    street.position.y = STREET_LEVEL;
    this.group.add(createSky(), street, createBuildings(), this.clouds);
  }

  update(dt: number) {
    this.clouds.rotation.y += dt * 0.006;
  }
}
