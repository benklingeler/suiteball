import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Area, ROOM, START, ZONES } from '../game/layout';
import { DISPLAY_FONT } from './atlas';
import { boards, carpet, confettiCarpet, herringbone, type Pattern, panels, tiles } from './floors';
import { FLOOR_ORDER } from './layers';
import { createMaterial, type Sightline } from './materials';
import { COLORS } from './palette';

export const WALL_HEIGHT = 7;

const BAY = 4;
const WINDOW = { width: 3, bottom: 0.92, top: 4 } as const;
const FRAME = 0.1;
const SKIRTING = 0.2;
const RAIL = 0.24;
const LAYER = 0.004;

function flat(geometry: BufferGeometry, material: MeshStandardMaterial, x: number, z: number) {
  const mesh = new Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0, z);
  mesh.receiveShadow = true;
  return mesh;
}

function floor(area: Area, { texture, size, roughness }: Pattern, layer: number) {
  const width = area.maxX - area.minX;
  const depth = area.maxZ - area.minZ;
  texture.repeat.set(width / size, depth / size);
  const mesh = flat(
    new PlaneGeometry(width, depth),
    new MeshStandardMaterial({ map: texture, roughness }),
    (area.minX + area.maxX) / 2,
    (area.minZ + area.maxZ) / 2,
  );
  mesh.position.y = layer * LAYER;
  return mesh;
}

/** A floor with a trim around it. */
function zone(area: Area, pattern: Pattern, trim: string) {
  const group = new Group();
  const edge = 0.14;
  const border = flat(
    new PlaneGeometry(area.maxX - area.minX + edge * 2, area.maxZ - area.minZ + edge * 2),
    new MeshStandardMaterial({ color: trim, roughness: 0.4 }),
    (area.minX + area.maxX) / 2,
    (area.minZ + area.maxZ) / 2,
  );
  border.position.y = LAYER;
  group.add(border, floor(area, pattern, 2));
  return group;
}

function rug(x: number, z: number) {
  const group = new Group();
  const rings: [number, number, string][] = [
    [0, 2.38, '#237b6d'],
    [2.38, 2.45, '#cfe8dc'],
    [2.45, 2.8, '#1c6f63'],
    [2.8, 2.9, '#cfe8dc'],
  ];
  for (const [inner, outer, color] of rings) {
    const ring = flat(
      new RingGeometry(inner, outer, 64),
      new MeshStandardMaterial({ color, roughness: 1 }),
      x,
      z,
    );
    ring.position.y = LAYER;
    group.add(ring);
  }
  return group;
}

/** Text painted on a floor or wall. Returns a plane of the given height in metres. */
function lettering(
  text: string,
  height: number,
  color: string,
  opacity: number,
  sightline?: Sightline,
) {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  const size = 180;
  c.font = `${size}px ${DISPLAY_FONT}`;
  canvas.width = Math.ceil(c.measureText(text).width) + 40;
  canvas.height = Math.ceil(size * 1.3);
  c.font = `${size}px ${DISPLAY_FONT}`;
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const mesh = new Mesh(
    new PlaneGeometry((height * canvas.width) / canvas.height, height),
    createMaterial(
      { map: texture, transparent: true, opacity, depthWrite: false, roughness: 0.7 },
      { sightline },
    ),
  );
  mesh.receiveShadow = true;
  return mesh;
}

function floorLabel(text: string, x: number, z: number, height: number, color: string) {
  const mesh = lettering(text, height, color, 0.9);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, LAYER * 3, z);
  mesh.renderOrder = FLOOR_ORDER.lettering;
  return mesh;
}

const bar = (width: number, height: number, depth: number, x: number, y: number) =>
  new BoxGeometry(width, height, depth).translate(x, y, depth / 2);

function windowFrame(x: number) {
  const { width, bottom, top } = WINDOW;
  const middle = (bottom + top) / 2;
  const height = top - bottom;
  return [
    bar(width + 0.3, FRAME, 0.34, x, bottom),
    bar(width + FRAME, FRAME, 0.16, x, top),
    bar(FRAME, height, 0.16, x - width / 2, middle),
    bar(FRAME, height, 0.16, x + width / 2, middle),
    bar(0.06, height, 0.1, x, middle),
    bar(width, 0.06, 0.1, x, top - 0.8),
  ];
}

/** Ends inside the skirting and the rail, because surfaces that share a plane flicker. */
function pillar(x: number) {
  const bottom = SKIRTING / 2;
  const top = WALL_HEIGHT - RAIL / 2;
  return bar(0.42, top - bottom, 0.12, x, (bottom + top) / 2).translate(0, 0, 0.02);
}

function wallShape(length: number, windows: number[]) {
  const shape = new Shape();
  shape.moveTo(-length / 2, 0);
  shape.lineTo(length / 2, 0);
  shape.lineTo(length / 2, WALL_HEIGHT);
  shape.lineTo(-length / 2, WALL_HEIGHT);
  for (const x of windows) {
    const hole = new Shape();
    hole.moveTo(x - WINDOW.width / 2, WINDOW.bottom);
    hole.lineTo(x - WINDOW.width / 2, WINDOW.top);
    hole.lineTo(x + WINDOW.width / 2, WINDOW.top);
    hole.lineTo(x + WINDOW.width / 2, WINDOW.bottom);
    shape.holes.push(hole);
  }
  return new ShapeGeometry(shape);
}

function merged(parts: BufferGeometry[]) {
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

function wall(
  length: number,
  x: number,
  z: number,
  angle: number,
  slogan: string,
  sightline: Sightline,
) {
  const group = new Group();
  const bays = length / BAY;
  const windows = Array.from({ length: bays }, (_, index) => (index + 0.5) * BAY - length / 2);
  const pillars = Array.from({ length: bays + 1 }, (_, index) => index * BAY - length / 2);

  const add = (geometry: BufferGeometry, color: string, offset = 0, roughness = 0.8) => {
    const mesh = new Mesh(geometry, createMaterial({ color, roughness }, { sightline }));
    mesh.position.z = offset;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(wallShape(length, windows), '#f4f7f5');
  add(new PlaneGeometry(length, 0.9).translate(0, 0.45, 0), '#bfdccf', 0.012);
  add(merged(pillars.map(pillar)), '#e3ece7');
  add(merged(windows.flatMap(windowFrame)), COLORS.paper, 0, 0.35);
  add(
    merged([
      bar(length, SKIRTING, 0.18, 0, SKIRTING / 2),
      bar(length, RAIL, 0.24, 0, WALL_HEIGHT - RAIL / 2),
    ]),
    COLORS.ink,
    0,
    0.5,
  );

  const glass = new Mesh(
    new PlaneGeometry(length, WINDOW.top - WINDOW.bottom),
    createMaterial(
      { color: '#d8f1fa', transparent: true, opacity: 0.16, depthWrite: false, roughness: 0.05 },
      { sightline },
    ),
  );
  glass.position.set(0, (WINDOW.top + WINDOW.bottom) / 2, -0.02);
  const text = lettering(slogan, 2.2, COLORS.ink, 1, sightline);
  text.position.set(0, 5.45, 0.16);
  group.add(glass, text);

  group.position.set(x, 0, z);
  group.rotation.y = angle;
  return group;
}

export function createRoom(sightline: Sightline): Group {
  const room = new Group();
  const whole: Area = {
    minX: -ROOM.halfX,
    maxX: ROOM.halfX,
    minZ: -ROOM.halfZ,
    maxZ: ROOM.halfZ,
  };
  const { ink, paper, marigold } = COLORS;
  room.add(
    floor(whole, carpet(COLORS.carpetLight, COLORS.carpetDark), 0),
    rug(START.x, START.z),
    zone(ZONES.kitchen, tiles('#fbfdfc', '#bfe0d6', '#a9c4bb', 0.8), paper),
    zone(ZONES.servers, panels('#4c6874', '#3f5964'), '#6fe3a5'),
    zone(ZONES.expo, confettiCarpet('#4f9fd4', ['#7cc0ea', marigold, '#3b86bb', paper]), paper),
    zone(ZONES.meeting, boards('#cf9a62'), COLORS.chocolate),
    zone({ minX: -9, maxX: 9, minZ: -19.9, maxZ: -10 }, herringbone('#eab043'), ink),

    floorLabel('Kitchen', 19, 9.6, 2, ink),
    floorLabel('Server room', 18.5, -9.9, 1.6, paper),
    floorLabel('Vendor expo', 18.5, 5.1, 1.9, paper),
    floorLabel('Meetings', -19, -9.9, 1.6, ink),
    floorLabel('CMO', 0, -11.2, 2.1, ink),
    floorLabel('Marketing', -18.5, 17.8, 2, paper),

    wall(ROOM.halfX * 2, 0, -ROOM.halfZ, 0, 'Move fast and buy things', sightline),
    wall(ROOM.halfX * 2, 0, ROOM.halfZ, Math.PI, 'There is a tool for that', sightline),
    wall(ROOM.halfZ * 2, -ROOM.halfX, 0, Math.PI / 2, 'Data-adjacent since 2014', sightline),
    wall(ROOM.halfZ * 2, ROOM.halfX, 0, -Math.PI / 2, 'Synergy lives here', sightline),
  );
  return room;
}
