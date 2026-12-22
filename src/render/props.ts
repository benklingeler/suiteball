import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { KindId } from '../game/catalog';
import { type Finish, finishUv, type PrintId, printRect } from './atlas';
import { COLORS } from './palette';

type Vec3 = [number, number, number];

interface Pose {
  at?: Vec3;
  turn?: Vec3;
  scale?: Vec3;
  finish?: Finish;
}

/** Materials that always reflect light in the same way. Everything else is satin. */
const COLOR_FINISHES: Partial<Record<string, Finish>> = {
  [COLORS.steel]: 'metal',
  [COLORS.glass]: 'gloss',
  [COLORS.cookie]: 'matte',
  [COLORS.chocolate]: 'matte',
  [COLORS.skin]: 'matte',
  [COLORS.skinDark]: 'matte',
};

function shape(source: BufferGeometry, color: string, pose: Pose, print?: PrintId) {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (pose.scale) geometry.scale(...pose.scale);
  if (pose.turn) geometry.rotateX(pose.turn[0]).rotateY(pose.turn[1]).rotateZ(pose.turn[2]);
  if (pose.at) geometry.translate(...pose.at);

  const count = geometry.getAttribute('position').count;
  const { r, g, b } = new Color(color);
  const colors = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) colors.set([r, g, b], index * 3);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));

  const uv = geometry.getAttribute('uv');
  const rect = print ? printRect(print) : null;
  const blank = finishUv(pose.finish ?? COLOR_FINISHES[color] ?? 'satin');
  const uvs = new Float32Array(count * 2);
  for (let index = 0; index < count; index++) {
    uvs[index * 2] = rect ? rect.u + uv.getX(index) * rect.width : blank.u;
    uvs[index * 2 + 1] = rect ? rect.v + uv.getY(index) * rect.height : blank.v;
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  return geometry;
}

const box = (width: number, height: number, depth: number, color: string, pose: Pose = {}) =>
  shape(new BoxGeometry(width, height, depth), color, pose);

/** Small edges only need a bevel, large ones are properly round. */
const soft = (
  width: number,
  height: number,
  depth: number,
  r: number,
  color: string,
  pose: Pose = {},
) => shape(new RoundedBoxGeometry(width, height, depth, r < 0.1 ? 1 : 3, r), color, pose);

const cylinder = (
  top: number,
  bottom: number,
  height: number,
  color: string,
  pose: Pose = {},
  sides = 16,
) => shape(new CylinderGeometry(top, bottom, height, sides), color, pose);

const tube = (top: number, bottom: number, height: number, color: string, pose: Pose = {}) =>
  shape(new CylinderGeometry(top, bottom, height, 28, 1, true), color, pose);

const cone = (radius: number, height: number, color: string, pose: Pose = {}) =>
  shape(new ConeGeometry(radius, height, 14), color, pose);

const ball = (radius: number, color: string, pose: Pose = {}, detail = 14) =>
  shape(new SphereGeometry(radius, detail, Math.round(detail * 0.7)), color, pose);

const ringShape = (
  radius: number,
  thickness: number,
  color: string,
  pose: Pose = {},
  arc = Math.PI * 2,
) => shape(new TorusGeometry(radius, thickness, 8, 20, arc), color, pose);

const printed = (id: PrintId, width: number, height: number, pose: Pose = {}) =>
  shape(new PlaneGeometry(width, height), '#ffffff', pose, id);

/** Something round with a print on it, facing positive z. */
const badge = (id: PrintId, radius: number, pose: Pose = {}) =>
  shape(new CircleGeometry(radius, 24), '#ffffff', pose, id);

/** A band with a print around it. */
const wrap = (id: PrintId, top: number, bottom: number, height: number, pose: Pose = {}) =>
  shape(new CylinderGeometry(top, bottom, height, 24, 1, true), '#ffffff', pose, id);

const FLAT = -Math.PI / 2;

/** Seen from above, with the bite at the right. */
function bittenCookie(radius: number, height: number) {
  const outline = new Shape();
  const bite = 0.55;
  outline.absarc(0, 0, radius, bite, Math.PI * 2 - bite, false);
  const x = Math.cos(bite) * radius;
  const y = Math.sin(bite) * radius;
  outline.absarc(x + radius * 0.06, -y * 0.52, y * 0.5, -Math.PI * 0.62, -Math.PI * 1.45, true);
  outline.absarc(x + radius * 0.06, y * 0.52, y * 0.5, -Math.PI * 0.55, -Math.PI * 1.38, true);
  const geometry = new ExtrudeGeometry(outline, {
    depth: height - 0.02,
    bevelSize: 0.01,
    bevelThickness: 0.01,
    bevelSegments: 1,
    curveSegments: 9,
  });
  return geometry.rotateX(FLAT).translate(0, 0.01, 0);
}

/** The slices of a sales funnel, from awareness at the top to the one lead that is left. */
const FUNNEL_SLICES = [
  { color: COLORS.blue, top: 0.25, bottom: 0.196, y: 0.4 },
  { color: COLORS.mint, top: 0.186, bottom: 0.132, y: 0.3 },
  { color: COLORS.marigold, top: 0.122, bottom: 0.068, y: 0.2 },
  { color: COLORS.tomato, top: 0.058, bottom: 0.05, y: 0.076 },
];

const HIP = 0.72;
const SHOULDER = 1.22;

/** Marks a part as an arm, a leg or, by default, as something that does not swing. */
function limb(part: BufferGeometry, joint = 0, swing = 0, isArm = 0) {
  const { count } = part.getAttribute('position');
  const values = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) values.set([joint, swing, isArm], index * 3);
  part.setAttribute('limb', new Float32BufferAttribute(values, 3));
  return part;
}

interface Outfit {
  skin: string;
  hair: string;
  top: string;
  legs: string;
  mood?: 'happy' | 'grim';
  size?: number;
  extras?: BufferGeometry[];
  /** Things carried in the hand on the positive x side. */
  luggage?: BufferGeometry[];
}

function person(outfit: Outfit): BufferGeometry[] {
  const { skin, hair, top, legs, mood = 'happy', size = 1, extras = [], luggage = [] } = outfit;
  const leg = (side: number) =>
    [
      soft(0.18, 0.68, 0.2, 0.06, legs, { at: [side * 0.125, 0.4, 0] }),
      soft(0.2, 0.13, 0.35, 0.05, COLORS.ink, { at: [side * 0.125, 0.065, 0.05], finish: 'gloss' }),
    ].map((part) => limb(part, HIP, side));
  const arm = (side: number, carried: BufferGeometry[] = []) =>
    [
      soft(0.15, 0.56, 0.17, 0.07, top, { turn: [0, 0, side * 0.24], at: [side * 0.35, 0.98, 0] }),
      ball(0.09, skin, { at: [side * 0.43, 0.69, 0] }, 10),
      ...carried,
    ].map((part) => limb(part, SHOULDER, -side, 1));
  const mouth =
    mood === 'happy'
      ? ringShape(0.075, 0.014, COLORS.ink, { turn: [0, 0, Math.PI], at: [0, 1.5, 0.252] }, Math.PI)
      : ringShape(0.06, 0.014, COLORS.ink, { at: [0, 1.4, 0.24] }, Math.PI);
  const body = [
    soft(0.54, 0.64, 0.34, 0.15, top, { at: [0, 0.99, 0] }),
    cylinder(0.09, 0.1, 0.12, skin, { at: [0, 1.31, 0] }, 10),
    ball(0.27, skin, { at: [0, 1.55, 0] }, 20),
    ball(0.288, hair, { at: [0, 1.62, -0.055], scale: [1, 0.9, 1] }, 18),
    ball(0.04, COLORS.ink, { at: [-0.095, 1.56, 0.243], finish: 'gloss' }, 8),
    ball(0.04, COLORS.ink, { at: [0.095, 1.56, 0.243], finish: 'gloss' }, 8),
    mouth,
    ...extras,
  ].map((part) => limb(part));
  const parts = [...body, ...leg(-1), ...leg(1), ...arm(-1), ...arm(1, luggage)];
  if (size === 1) return parts;
  for (const part of parts) {
    part.scale(size, size, size);
    const joints = part.getAttribute('limb');
    for (let index = 0; index < joints.count; index++)
      joints.setX(index, joints.getX(index) * size);
  }
  return parts;
}

const legsOf = (width: number, depth: number, height: number, color: string) =>
  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([x = 0, z = 0]) =>
    box(0.08, height, 0.08, color, { at: [(x * width) / 2, height / 2, (z * depth) / 2] }),
  );

const BUILDERS: Record<KindId, () => BufferGeometry[]> = {
  cookie: () => [
    shape(bittenCookie(0.17, 0.05), COLORS.cookie, {}),
    ...[
      [0.02, 0.06],
      [-0.08, -0.03],
      [0.05, -0.05],
      [-0.02, -0.11],
      [-0.07, 0.09],
      [0.03, 0.13],
      [-0.13, 0.03],
    ].map(([x = 0, z = 0]) =>
      ball(0.026, COLORS.chocolate, { scale: [1, 0.7, 1], at: [x, 0.053, z] }, 6),
    ),
  ],
  utm: () => [
    soft(0.27, 0.05, 0.27, 0.02, COLORS.marigold, { at: [0, 0.025, 0] }),
    printed('utm', 0.24, 0.24, { turn: [FLAT, 0, 0], at: [0, 0.054, 0] }),
  ],
  tag: () => [
    box(0.24, 0.04, 0.2, COLORS.tomato, { at: [-0.05, 0.02, 0] }),
    cylinder(0.1414, 0.1414, 0.04, COLORS.tomato, { at: [0.07, 0.02, 0] }, 4),
    printed('tag', 0.2, 0.18, { turn: [FLAT, 0, 0], at: [-0.055, 0.044, 0] }),
    ringShape(0.028, 0.012, COLORS.paper, { turn: [FLAT, 0, 0], at: [0.125, 0.042, 0] }),
  ],
  calendar: () => [
    soft(0.32, 0.3, 0.08, 0.02, COLORS.tomato, { at: [0, 0.15, 0] }),
    printed('calendar', 0.29, 0.27, { at: [0, 0.15, 0.044] }),
    printed('calendar', 0.29, 0.27, { turn: [0, Math.PI, 0], at: [0, 0.15, -0.044] }),
  ],
  envelope: () => [
    box(0.4, 0.08, 0.28, '#e8efed', { at: [0, 0.042, 0] }),
    printed('envelope', 0.4, 0.28, { turn: [FLAT, 0, 0], at: [0, 0.086, 0] }),
  ],
  mug: () => [
    cylinder(0.105, 0.095, 0.23, COLORS.blue, { at: [0, 0.115, 0], finish: 'gloss' }),
    ringShape(0.097, 0.011, COLORS.paper, { turn: [FLAT, 0, 0], at: [0, 0.23, 0] }),
    cylinder(0.088, 0.088, 0.01, COLORS.chocolate, { at: [0, 0.228, 0], finish: 'gloss' }),
    ringShape(0.065, 0.019, COLORS.blue, { at: [0.118, 0.12, 0], finish: 'gloss' }),
  ],
  app: () => [
    ...[
      soft(0.23, 0.42, 0.035, 0.016, COLORS.ink, { at: [0, 0.21, 0] }),
      printed('push', 0.195, 0.375, { at: [0, 0.21, 0.0205] }),
      ball(0.058, COLORS.tomato, { at: [0.105, 0.4, 0.02], finish: 'gloss' }, 12),
    ].map((part) => part.rotateX(-0.2).translate(0, 0.004, 0.03)),
  ],
  seo: () =>
    [
      ringShape(0.15, 0.026, COLORS.ink, { at: [0, 0.15, 0], finish: 'gloss' }),
      badge('seo', 0.145, { at: [0, 0.15, 0.006] }),
      badge('seo', 0.145, { turn: [0, Math.PI, 0], at: [0, 0.15, -0.006] }),
      cylinder(0.024, 0.024, 0.06, COLORS.steel, { at: [0, -0.04, 0] }, 10),
      cylinder(0.036, 0.03, 0.17, COLORS.tomato, { at: [0, -0.14, 0], finish: 'gloss' }, 12),
    ].map((part) => part.rotateZ(0.5).rotateX(-0.12).translate(-0.02, 0.23, 0)),
  like: () => [
    soft(0.4, 0.3, 0.13, 0.05, COLORS.tomato, { at: [0, 0.27, 0], finish: 'gloss' }),
    printed('like', 0.28, 0.24, { at: [0, 0.27, 0.0685] }),
    printed('like', 0.28, 0.24, { turn: [0, Math.PI, 0], at: [0, 0.27, -0.0685] }),
    cylinder(0.07, 0.008, 0.15, COLORS.tomato, { at: [0, 0.075, 0], finish: 'gloss' }, 4),
  ],
  abtest: () =>
    (['variantA', 'variantB'] as const).flatMap((id, index) => {
      const color = index ? COLORS.marigold : COLORS.blue;
      const cube = [
        soft(0.23, 0.23, 0.23, 0.02, color, { at: [0, 0.115, 0] }),
        ...[0, 1, 2, 3].map((side) =>
          printed(id, 0.19, 0.19, { at: [0, 0.115, 0.1185] }).rotateY((side * Math.PI) / 2),
        ),
        printed(id, 0.19, 0.19, { turn: [FLAT, 0, 0], at: [0, 0.2335, 0] }),
      ];
      return cube.map((part) =>
        part.rotateY(index ? -0.25 : 0.2).translate(index ? 0.135 : -0.135, 0, index ? 0.03 : 0),
      );
    }),
  agent: () => [
    cylinder(0.24, 0.26, 0.14, COLORS.paper, { at: [0, 0.1, 0], finish: 'gloss' }, 24),
    cylinder(0.262, 0.262, 0.04, '#7a4fd0', { at: [0, 0.07, 0] }, 24),
    cylinder(0.05, 0.05, 0.1, COLORS.steel, { at: [0, 0.2, 0] }, 10),
    soft(0.36, 0.26, 0.26, 0.09, '#7a4fd0', { at: [0, 0.35, 0], finish: 'gloss' }),
    printed('face', 0.25, 0.15, { at: [0, 0.35, 0.134] }),
    printed('ai', 0.17, 0.17, { turn: [0, Math.PI, 0], at: [0, 0.35, -0.134] }),
    cylinder(0.01, 0.01, 0.1, COLORS.steel, { at: [0, 0.52, 0] }, 6),
    ball(0.035, COLORS.marigold, { at: [0, 0.58, 0], finish: 'gloss' }, 10),
  ],
  crm: () => [
    soft(0.5, 0.26, 0.3, 0.02, COLORS.teal, { at: [0, 0.13, 0] }),
    printed('crm', 0.44, 0.2, { at: [0, 0.13, 0.154] }),
    printed('crm', 0.44, 0.2, { turn: [0, Math.PI, 0], at: [0, 0.13, -0.154] }),
    ...[COLORS.tomato, COLORS.marigold, COLORS.blue, COLORS.mint].flatMap((color, index) => {
      const z = -0.1 + index * 0.065;
      const y = 0.31 - index * 0.022;
      return [
        box(0.42, 0.16, 0.014, COLORS.paper, { at: [0, y, z] }),
        box(0.12, 0.06, 0.022, color, { at: [-0.14 + index * 0.093, y + 0.085, z] }),
      ];
    }),
  ],
  magnet: () => [
    ringShape(
      0.13,
      0.055,
      COLORS.tomato,
      { turn: [Math.PI, 0, 0], at: [0, 0.2, 0], finish: 'gloss' },
      Math.PI,
    ),
    ...[-0.13, 0.13].flatMap((x) => [
      cylinder(0.055, 0.055, 0.1, COLORS.tomato, { at: [x, 0.25, 0], finish: 'gloss' }, 12),
      cylinder(0.057, 0.057, 0.08, COLORS.steel, { at: [x, 0.34, 0] }, 12),
    ]),
  ],
  funnel: () => [
    ...FUNNEL_SLICES.map(({ color, top, bottom, y }, index) =>
      cylinder(
        top,
        bottom,
        index === 3 ? 0.15 : 0.092,
        color,
        { at: [0, y, 0], finish: 'gloss' },
        24,
      ),
    ),
    cylinder(0.05, 0.05, 0.4, COLORS.ink, { at: [0, 0.22, 0] }, 12),
    cylinder(0.21, 0.21, 0.01, '#1d4478', { at: [0, 0.45, 0], finish: 'matte' }, 24),
    ringShape(0.238, 0.018, '#8fbcf0', { turn: [FLAT, 0, 0], at: [0, 0.445, 0], finish: 'gloss' }),
  ],
  target: () => [
    ...[
      [0.29, COLORS.tomato],
      [0.21, COLORS.paper],
      [0.13, COLORS.tomato],
      [0.05, COLORS.paper],
    ].map(([radius, color], index) =>
      cylinder(radius as number, radius as number, 0.05 + index * 0.012, color as string, {
        turn: [Math.PI / 2, 0, 0],
        at: [0, 0.33, 0],
      }),
    ),
    box(0.04, 0.36, 0.04, COLORS.woodDark, { turn: [0.4, 0, 0], at: [0, 0.17, -0.1] }),
    cylinder(0.012, 0.012, 0.3, COLORS.ink, { turn: [1.2, 0, 0], at: [0.05, 0.4, 0.16] }, 6),
    cone(0.05, 0.1, COLORS.blue, { turn: [1.2, 0, 0], at: [0.05, 0.45, 0.3] }),
  ],
  laptop: () => [
    soft(0.46, 0.03, 0.32, 0.012, COLORS.steel, { at: [0, 0.018, 0.02] }),
    box(0.4, 0.006, 0.17, COLORS.slate, { at: [0, 0.036, -0.02] }),
    soft(0.46, 0.3, 0.02, 0.01, COLORS.steel, { turn: [-0.25, 0, 0], at: [0, 0.17, -0.18] }),
    printed('journey', 0.42, 0.23, { turn: [-0.25, 0, 0], at: [0, 0.172, -0.167] }),
  ],
  megaphone: () => [
    cylinder(
      0.24,
      0.07,
      0.42,
      COLORS.paper,
      { turn: [Math.PI / 2, 0, 0], at: [0, 0.27, 0.08] },
      18,
    ),
    cylinder(
      0.25,
      0.24,
      0.05,
      COLORS.tomato,
      { turn: [Math.PI / 2, 0, 0], at: [0, 0.27, 0.3] },
      18,
    ),
    badge('ad', 0.2, { at: [0, 0.27, 0.33] }),
    cylinder(0.08, 0.08, 0.14, COLORS.tomato, { turn: [Math.PI / 2, 0, 0], at: [0, 0.27, -0.2] }),
    box(0.06, 0.22, 0.09, COLORS.ink, { at: [0, 0.11, -0.05] }),
  ],
  bucket: () => [
    cylinder(0.3, 0.22, 0.46, COLORS.teal, { at: [0, 0.23, 0] }, 24),
    wrap('data', 0.2975, 0.2525, 0.26, { at: [0, 0.29, 0] }),
    cylinder(0.27, 0.27, 0.02, '#7fd9e8', { at: [0, 0.455, 0] }, 20),
    ringShape(0.29, 0.02, '#36b0b0', { turn: [FLAT, 0, 0], at: [0, 0.46, 0] }),
    ringShape(0.27, 0.014, COLORS.steel, { turn: [-0.5, 0, 0], at: [0, 0.45, 0.02] }, Math.PI),
    ...[
      [0.08, 0.05],
      [-0.1, 0.08],
      [0, -0.1],
    ].map(([x = 0, z = 0], index) =>
      box(0.09, 0.09, 0.09, index === 1 ? COLORS.marigold : COLORS.paper, {
        turn: [0.4, index, 0.3],
        at: [x, 0.49, z],
      }),
    ),
  ],
  crystal: () => [
    cylinder(0.17, 0.24, 0.16, COLORS.woodDark, { at: [0, 0.08, 0] }),
    ringShape(0.17, 0.03, COLORS.marigold, {
      turn: [FLAT, 0, 0],
      at: [0, 0.17, 0],
      finish: 'metal',
    }),
    ball(0.29, '#9b7be0', { at: [0, 0.44, 0], finish: 'gloss' }, 28),
    soft(0.2, 0.12, 0.05, 0.012, '#7a4fd0', { at: [0, 0.09, 0.215] }),
    printed('ai', 0.17, 0.1, { at: [0, 0.09, 0.2445] }),
    ball(0.07, '#e4d9ff', { at: [-0.12, 0.58, 0.19] }, 8),
    ball(0.035, '#e4d9ff', { at: [-0.02, 0.63, 0.2] }, 6),
  ],
  podcast: () => [
    cylinder(0.24, 0.27, 0.06, COLORS.ink, { at: [0, 0.03, 0], finish: 'gloss' }, 24),
    cylinder(0.026, 0.026, 0.4, COLORS.steel, { at: [0, 0.25, 0] }, 10),
    cylinder(0.14, 0.12, 0.2, COLORS.ink, { at: [0, 0.52, 0], finish: 'gloss' }, 24),
    wrap('onAir', 0.143, 0.127, 0.15, { at: [0, 0.53, 0] }),
    ball(0.17, COLORS.steel, { at: [0, 0.76, 0], scale: [1, 1.1, 1] }, 20),
    ringShape(0.166, 0.022, COLORS.tomato, { turn: [FLAT, 0, 0], at: [0, 0.71, 0] }),
  ],
  ringlight: () => [
    ...[0, 1, 2].map((index) =>
      cylinder(
        0.018,
        0.018,
        0.62,
        COLORS.ink,
        { turn: [0.62, 0, 0], at: [0, 0.26, -0.18] },
        8,
      ).rotateY((index * Math.PI * 2) / 3),
    ),
    cylinder(0.02, 0.02, 0.6, COLORS.steel, { at: [0, 0.77, 0] }, 8),
    ringShape(0.3, 0.052, COLORS.ink, { at: [0, 1.36, -0.02] }),
    shape(new TorusGeometry(0.3, 0.05, 10, 32), '#ffffff', { at: [0, 1.36, 0.012] }, 'lamp'),
    soft(0.15, 0.28, 0.025, 0.012, COLORS.ink, { at: [0, 1.34, 0] }),
    printed('push', 0.125, 0.25, { at: [0, 1.34, 0.0165] }),
    cylinder(0.014, 0.014, 0.2, COLORS.steel, { at: [0, 1.14, 0] }, 8),
  ],
  trophy: () => [
    soft(0.26, 0.12, 0.26, 0.02, COLORS.ink, { at: [0, 0.06, 0], finish: 'gloss' }),
    cylinder(0.04, 0.07, 0.2, COLORS.marigold, { at: [0, 0.22, 0], finish: 'metal' }, 12),
    cylinder(0.2, 0.08, 0.32, COLORS.marigold, { at: [0, 0.47, 0], finish: 'metal' }, 24),
    cylinder(0.17, 0.17, 0.01, '#8f6207', { at: [0, 0.632, 0] }, 24),
    ringShape(0.09, 0.02, COLORS.marigold, { at: [0.2, 0.5, 0], finish: 'metal' }),
    ringShape(0.09, 0.02, COLORS.marigold, { at: [-0.2, 0.5, 0], finish: 'metal' }),
  ],
  monitor: () => [
    box(0.3, 0.03, 0.2, COLORS.slate, { at: [0, 0.015, 0] }),
    box(0.06, 0.18, 0.05, COLORS.slate, { at: [0, 0.1, -0.03] }),
    soft(0.72, 0.46, 0.05, 0.02, COLORS.slate, { at: [0, 0.39, 0] }),
    printed('dashboard', 0.66, 0.4, { at: [0, 0.39, 0.03] }),
  ],
  coffee: () => [
    soft(0.5, 0.69, 0.36, 0.05, COLORS.tomato, { at: [0, 0.375, -0.08], finish: 'gloss' }),
    soft(0.5, 0.2, 0.56, 0.04, COLORS.tomato, { at: [0, 0.64, 0], finish: 'gloss' }),
    box(0.3, 0.07, 0.01, COLORS.ink, { at: [0, 0.65, 0.281], finish: 'gloss' }),
    ball(0.02, COLORS.mint, { at: [0.09, 0.65, 0.286] }, 6),
    soft(0.5, 0.08, 0.56, 0.03, COLORS.slate, { at: [0, 0.04, 0] }),
    cylinder(0.03, 0.03, 0.08, COLORS.steel, { at: [0, 0.51, 0.16] }, 8),
    cylinder(0.07, 0.06, 0.14, COLORS.paper, { at: [0, 0.15, 0.16] }, 12),
  ],
  trial: () => [
    soft(0.86, 0.8, 0.86, 0.02, '#d9a566', { at: [0, 0.4, 0], finish: 'matte' }),
    box(0.87, 0.02, 0.16, '#f0d9a8', { at: [0, 0.797, 0], finish: 'gloss' }),
    ...[0, 1, 2, 3].map((side) =>
      printed('trial', 0.8, 0.74, { at: [0, 0.4, 0.4345] }).rotateY((side * Math.PI) / 2),
    ),
  ],
  plant: () => [
    cylinder(0.25, 0.19, 0.42, COLORS.paper, { at: [0, 0.21, 0] }),
    cylinder(0.22, 0.22, 0.02, COLORS.chocolate, { at: [0, 0.42, 0] }),
    ...Array.from({ length: 9 }, (_, index) =>
      ball(
        0.3,
        index % 2 ? COLORS.leaf : '#267f42',
        { scale: [0.36, 1.35, 0.14], at: [0, 0.36, 0] },
        8,
      )
        .rotateX(index < 3 ? 0.25 : 0.72)
        .rotateY(index * 2.4)
        .translate(0, 0.42, 0),
    ),
  ],
  chair: () => [
    soft(0.56, 0.1, 0.54, 0.04, COLORS.blue, { at: [0, 0.52, 0] }),
    soft(0.52, 0.56, 0.09, 0.04, COLORS.blue, { turn: [0.12, 0, 0], at: [0, 0.86, 0.29] }),
    cylinder(0.035, 0.035, 0.36, COLORS.steel, { at: [0, 0.3, 0] }, 8),
    ...Array.from({ length: 5 }, (_, index) =>
      box(0.06, 0.05, 0.32, COLORS.slate, { at: [0, 0.09, 0.16] }).rotateY(
        (index * Math.PI * 2) / 5,
      ),
    ),
  ],
  chatbot: () => [
    soft(0.62, 0.52, 0.46, 0.12, COLORS.paper, { at: [0, 0.36, 0] }),
    soft(0.78, 0.56, 0.56, 0.16, COLORS.paper, { at: [0, 0.9, 0] }),
    printed('face', 0.56, 0.38, { at: [0, 0.9, 0.283] }),
    cylinder(0.02, 0.02, 0.14, COLORS.steel, { at: [0, 1.22, 0] }, 6),
    ball(0.055, COLORS.tomato, { at: [0, 1.3, 0] }, 8),
    cylinder(
      0.12,
      0.12,
      0.12,
      COLORS.slate,
      { turn: [0, 0, Math.PI / 2], at: [-0.24, 0.12, 0] },
      12,
    ),
    cylinder(
      0.12,
      0.12,
      0.12,
      COLORS.slate,
      { turn: [0, 0, Math.PI / 2], at: [0.24, 0.12, 0] },
      12,
    ),
    ball(0.09, COLORS.mint, { at: [0.4, 0.42, 0.06] }, 8),
    ball(0.09, COLORS.mint, { at: [-0.4, 0.42, 0.06] }, 8),
  ],
  cooler: () => [
    soft(0.46, 0.95, 0.44, 0.05, COLORS.paper, { at: [0, 0.48, 0] }),
    cylinder(0.21, 0.21, 0.4, '#7fc8ea', { at: [0, 1.22, 0], finish: 'gloss' }, 24),
    cylinder(0.15, 0.21, 0.05, '#a5dcf4', { at: [0, 1.445, 0], finish: 'gloss' }, 24),
    cylinder(0.215, 0.215, 0.03, '#a5dcf4', { at: [0, 1.22, 0], finish: 'gloss' }, 24),
    cylinder(0.1, 0.21, 0.08, '#7fc8ea', { at: [0, 0.98, 0], finish: 'gloss' }, 24),
    box(0.3, 0.05, 0.12, COLORS.slate, { at: [0, 0.62, 0.24] }),
    box(0.06, 0.08, 0.06, COLORS.blue, { at: [-0.08, 0.78, 0.24] }),
    box(0.06, 0.08, 0.06, COLORS.tomato, { at: [0.08, 0.78, 0.24] }),
  ],
  marketer: () =>
    person({
      skin: COLORS.skin,
      hair: COLORS.chocolate,
      top: COLORS.marigold,
      legs: COLORS.blue,
      extras: [
        ringShape(0.295, 0.03, COLORS.ink, { at: [0, 1.6, 0] }, Math.PI),
        ball(0.08, COLORS.tomato, { at: [0.29, 1.56, 0] }, 10),
        ball(0.08, COLORS.tomato, { at: [-0.29, 1.56, 0] }, 10),
        box(0.13, 0.17, 0.02, COLORS.paper, { at: [0.12, 1.06, 0.175] }),
      ],
    }),
  consultant: () =>
    person({
      skin: COLORS.skinDark,
      hair: COLORS.ink,
      top: COLORS.slate,
      legs: COLORS.slate,
      extras: [
        box(0.17, 0.32, 0.02, COLORS.paper, { at: [0, 1.12, 0.168] }),
        box(0.065, 0.3, 0.02, COLORS.tomato, { at: [0, 1.1, 0.18] }),
      ],
      luggage: [
        soft(0.12, 0.3, 0.42, 0.03, COLORS.woodDark, { at: [0.45, 0.46, 0] }),
        ringShape(0.06, 0.014, COLORS.marigold, {
          turn: [0, Math.PI / 2, 0],
          at: [0.45, 0.62, 0],
          finish: 'metal',
        }),
      ],
    }),
  procurement: () =>
    person({
      skin: COLORS.skin,
      hair: COLORS.steel,
      top: COLORS.tomato,
      legs: COLORS.ink,
      mood: 'grim',
      extras: [
        box(0.16, 0.3, 0.02, COLORS.paper, { at: [0, 1.13, 0.168] }),
        box(0.065, 0.28, 0.02, COLORS.ink, { at: [0, 1.11, 0.18] }),
        ringShape(0.085, 0.016, COLORS.ink, { at: [-0.1, 1.56, 0.262] }),
        ringShape(0.085, 0.016, COLORS.ink, { at: [0.1, 1.56, 0.262] }),
        box(0.13, 0.03, 0.03, COLORS.ink, { turn: [0, 0, -0.4], at: [-0.1, 1.69, 0.26] }),
        box(0.13, 0.03, 0.03, COLORS.ink, { turn: [0, 0, 0.4], at: [0.1, 1.69, 0.26] }),
      ],
      luggage: [
        box(0.03, 0.5, 0.4, COLORS.woodDark, { at: [0.55, 0.62, 0.06] }),
        box(0.02, 0.42, 0.34, COLORS.paper, { at: [0.572, 0.61, 0.06] }),
        ...[0.7, 0.6, 0.5].map((y) =>
          box(0.02, 0.035, 0.22, COLORS.tomato, { at: [0.576, y, 0.06] }),
        ),
      ],
    }),
  cmo: () =>
    person({
      skin: COLORS.skin,
      hair: COLORS.paper,
      top: '#7a4fd0',
      legs: '#5b37a6',
      size: 1.25,
      extras: [
        box(0.18, 0.34, 0.02, COLORS.paper, { at: [0, 1.12, 0.168] }),
        box(0.07, 0.28, 0.02, COLORS.marigold, { at: [0, 1.11, 0.18] }),
        soft(0.48, 0.12, 0.05, 0.03, COLORS.ink, { at: [0, 1.57, 0.27], finish: 'gloss' }),
        cylinder(0.21, 0.2, 0.12, COLORS.marigold, { at: [0, 1.87, -0.05], finish: 'metal' }, 18),
        ...Array.from({ length: 6 }, (_, index) =>
          cone(0.065, 0.15, COLORS.marigold, { at: [0.155, 1.98, 0], finish: 'metal' })
            .rotateY((index * Math.PI) / 3)
            .translate(0, 0, -0.05),
        ),
        ball(0.035, COLORS.tomato, { at: [0, 1.87, 0.155], finish: 'gloss' }, 8),
      ],
    }),
  whiteboard: () => [
    soft(1.96, 1.15, 0.07, 0.03, COLORS.steel, { at: [0, 1.24, 0] }),
    printed('whiteboard', 1.84, 1.03, { at: [0, 1.24, 0.038] }),
    box(0.06, 1.3, 0.06, COLORS.steel, { at: [-0.85, 0.65, -0.05] }),
    box(0.06, 1.3, 0.06, COLORS.steel, { at: [0.85, 0.65, -0.05] }),
    box(0.08, 0.05, 0.5, COLORS.slate, { at: [-0.85, 0.03, 0] }),
    box(0.08, 0.05, 0.5, COLORS.slate, { at: [0.85, 0.03, 0] }),
  ],
  desk: () => [
    soft(1.9, 0.08, 0.95, 0.03, COLORS.wood, { at: [0, 0.76, 0] }),
    box(1.62, 0.05, 0.04, COLORS.paper, { at: [0, 0.69, 0.37] }),
    box(1.62, 0.05, 0.04, COLORS.paper, { at: [0, 0.69, -0.37] }),
    ...legsOf(1.7, 0.78, 0.73, COLORS.paper),
  ],
  table: () => [
    soft(4.2, 0.1, 1.7, 0.04, COLORS.woodDark, { at: [0, 0.77, 0] }),
    ...legsOf(3.8, 1.3, 0.73, COLORS.slate),
  ],
  sofa: () => [
    box(2.1, 0.12, 0.8, COLORS.woodDark, { at: [0, 0.06, 0] }),
    soft(2.4, 0.3, 1, 0.1, '#e8a913', { at: [0, 0.25, 0], finish: 'matte' }),
    soft(0.92, 0.2, 0.76, 0.09, COLORS.marigold, { at: [-0.47, 0.46, 0.09], finish: 'matte' }),
    soft(0.92, 0.2, 0.76, 0.09, COLORS.marigold, { at: [0.47, 0.46, 0.09], finish: 'matte' }),
    soft(2.3, 0.62, 0.28, 0.12, COLORS.marigold, { at: [0, 0.65, -0.34], finish: 'matte' }),
    soft(0.28, 0.6, 1, 0.12, '#e8a913', { at: [-1.06, 0.4, 0], finish: 'matte' }),
    soft(0.28, 0.6, 1, 0.12, '#e8a913', { at: [1.06, 0.4, 0], finish: 'matte' }),
    soft(0.4, 0.4, 0.16, 0.07, COLORS.teal, { turn: [-0.3, 0, 0.2], at: [0.6, 0.68, -0.1] }),
  ],
  counter: () => [
    soft(2.2, 0.08, 0.9, 0.03, COLORS.paper, { at: [0, 0.96, 0], finish: 'gloss' }),
    soft(2.1, 0.82, 0.8, 0.03, COLORS.blue, { at: [0, 0.51, 0] }),
    box(2, 0.1, 0.72, COLORS.ink, { at: [0, 0.05, 0] }),
    printed('counter', 1.1, 0.8, { at: [0, 0.48, 0.405] }),
  ],
  glass: () => [
    box(2.4, 0.1, 0.12, COLORS.slate, { at: [0, 0.05, 0] }),
    box(2.4, 0.08, 0.12, COLORS.slate, { at: [0, 2.26, 0] }),
    box(0.07, 2.2, 0.1, COLORS.slate, { at: [-1.16, 1.15, 0] }),
    box(0.07, 2.2, 0.1, COLORS.slate, { at: [1.16, 1.15, 0] }),
    box(2.26, 0.34, 0.03, COLORS.glass, { at: [0, 1.1, 0] }),
    box(2.26, 0.06, 0.03, COLORS.glass, { at: [0, 1.44, 0] }),
    box(2.26, 0.06, 0.03, COLORS.glass, { at: [0, 0.78, 0] }),
  ],
  rack: () => [
    soft(1, 2.18, 1.1, 0.04, '#26343b', { at: [0, 1.1, 0] }),
    printed('rack', 0.92, 2.06, { at: [0, 1.1, 0.556] }),
    printed('rack', 0.92, 2.06, { turn: [0, Math.PI, 0], at: [0, 1.1, -0.556] }),
  ],
  billboard: () => [
    box(3.9, 2.05, 0.2, COLORS.slate, { at: [0, 2.05, 0] }),
    printed('billboard', 3.7, 1.85, { at: [0, 2.05, 0.105] }),
    cylinder(0.12, 0.12, 1.06, COLORS.steel, { at: [-1.2, 0.57, 0] }, 10),
    cylinder(0.12, 0.12, 1.06, COLORS.steel, { at: [1.2, 0.57, 0] }, 10),
    box(0.7, 0.1, 0.7, COLORS.slate, { at: [-1.2, 0.05, 0] }),
    box(0.7, 0.1, 0.7, COLORS.slate, { at: [1.2, 0.05, 0] }),
  ],
  silo: () => [
    shape(
      new CylinderGeometry(1.08, 1.08, 2.5, 28, 1, true),
      '#ffffff',
      { at: [0, 1.25, 0] },
      'silo',
    ),
    ball(1.08, COLORS.steel, { scale: [1, 0.8, 1], at: [0, 2.5, 0] }, 24),
    tube(1.12, 1.12, 0.12, COLORS.blue, { at: [0, 2.45, 0] }),
    tube(1.12, 1.12, 0.16, COLORS.blue, { at: [0, 0.08, 0] }),
  ],
  erp: () => [
    box(3.4, 3.3, 2.6, '#c9c2a8', { at: [0, 1.75, 0] }),
    box(3.5, 0.14, 2.7, '#8d876f', { at: [0, 0.07, 0] }),
    box(3.5, 0.12, 2.7, '#8d876f', { at: [0, 3.36, 0] }),
    printed('erp', 2.3, 2.3, { at: [-0.4, 1.8, 1.31] }),
    ...[0, 1, 2].map((index) =>
      cylinder(0.24, 0.24, 0.06, COLORS.slate, {
        turn: [Math.PI / 2, 0, 0],
        at: [1.25, 2.7 - index * 0.75, 1.32],
      }),
    ),
  ],
};

const DARKEST = 0.58;
const SHADED_HEIGHT = 0.45;

/** Darkens the lower part, where less light arrives, so props sit on the floor. */
function shadeTowardsFloor(geometry: BufferGeometry) {
  geometry.computeBoundingBox();
  const height = geometry.boundingBox?.max.y ?? 1;
  const reach = Math.min(height * 0.6, SHADED_HEIGHT);
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  for (let index = 0; index < position.count; index++) {
    const share = Math.min(Math.max(position.getY(index) / reach, 0), 1);
    const light = DARKEST + (1 - DARKEST) * share * (2 - share);
    color.setXYZ(
      index,
      color.getX(index) * light,
      color.getY(index) * light,
      color.getZ(index) * light,
    );
  }
}

export function buildProp(kind: KindId): BufferGeometry {
  const parts = BUILDERS[kind]();
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  shadeTowardsFloor(merged);
  return merged;
}
