import {
  CanvasTexture,
  Group,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { type Area, ROOM, ZONES } from '../game/layout';
import { DISPLAY_FONT } from './atlas';
import { type Sightline, seeThrough } from './materials';
import { COLORS } from './palette';

const WALL_HEIGHT = 6.5;

function checker(light: string, dark: string, width: number, depth: number, tile: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = light;
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = dark;
  c.fillRect(0, 0, 64, 64);
  c.fillRect(64, 64, 64, 64);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(width / (tile * 2), depth / (tile * 2));
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function floorPlane(area: Area, texture: CanvasTexture, layer: number) {
  const mesh = new Mesh(
    new PlaneGeometry(area.maxX - area.minX, area.maxZ - area.minZ),
    new MeshLambertMaterial({ map: texture }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((area.minX + area.maxX) / 2, layer * 0.004, (area.minZ + area.maxZ) / 2);
  mesh.receiveShadow = true;
  return mesh;
}

function zoneFloor(area: Area, light: string, dark: string, tile: number, layer = 1) {
  return floorPlane(
    area,
    checker(light, dark, area.maxX - area.minX, area.maxZ - area.minZ, tile),
    layer,
  );
}

/** Text painted on a floor or wall. Returns a plane of the given height in metres. */
function lettering(text: string, height: number, color: string, opacity = 1) {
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
  return new Mesh(
    new PlaneGeometry((height * canvas.width) / canvas.height, height),
    new MeshLambertMaterial({ map: texture, transparent: true, opacity, depthWrite: false }),
  );
}

function floorLabel(
  text: string,
  x: number,
  z: number,
  height: number,
  color: string,
  opacity = 1,
) {
  const mesh = lettering(text, height, color, opacity);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.012, z);
  mesh.receiveShadow = true;
  return mesh;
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
  const paint = (color: string) => seeThrough(new MeshLambertMaterial({ color }), sightline);
  const surface = new Mesh(new PlaneGeometry(length, WALL_HEIGHT), paint('#f1f4f3'));
  surface.position.y = WALL_HEIGHT / 2;
  const skirting = new Mesh(new PlaneGeometry(length, 0.3), paint(COLORS.ink));
  skirting.position.set(0, 0.15, 0.01);
  const text = lettering(slogan, 2.6, COLORS.ink);
  text.position.set(0, 4.6, 0.02);
  group.add(surface, skirting, text);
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
  room.add(
    zoneFloor(whole, COLORS.carpetLight, COLORS.carpetDark, 1, 0),
    zoneFloor(ZONES.kitchen, '#fbfcfb', '#dfe8e6', 0.8),
    zoneFloor(ZONES.servers, '#46606b', '#405863', 1.2),
    zoneFloor(ZONES.expo, '#6fb2dc', '#67aad5', 1.5),
    zoneFloor(ZONES.meeting, '#d9b98d', '#d2b184', 1),
    zoneFloor({ minX: -9, maxX: 9, minZ: -20, maxZ: -10 }, '#f3c14b', '#edb93f', 1.2),

    floorLabel('Kitchen', 19, 9.6, 2, COLORS.ink, 0.85),
    floorLabel('Server room', 18.5, -9.9, 1.6, '#ffffff', 0.9),
    floorLabel('Vendor expo', 18.5, 5.1, 1.9, '#ffffff', 0.95),
    floorLabel('Meetings', -19, -9.9, 1.6, COLORS.ink, 0.85),
    floorLabel('CMO', 0, -11.2, 2.1, COLORS.ink, 0.9),
    floorLabel('Marketing', -18.5, 17.8, 2, '#ffffff', 0.9),

    wall(ROOM.halfX * 2, 0, -ROOM.halfZ, 0, 'Move fast and buy things', sightline),
    wall(ROOM.halfX * 2, 0, ROOM.halfZ, Math.PI, 'There is a tool for that', sightline),
    wall(ROOM.halfZ * 2, -ROOM.halfX, 0, Math.PI / 2, 'Data-adjacent since 2014', sightline),
    wall(ROOM.halfZ * 2, ROOM.halfX, 0, -Math.PI / 2, 'Synergy lives here', sightline),
  );
  return room;
}
