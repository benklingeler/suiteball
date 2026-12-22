import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { KindId } from '../game/catalog';
import { BLANK_UV, type PrintId, printRect } from './atlas';
import { COLORS } from './palette';

type Vec3 = [number, number, number];

interface Pose {
  at?: Vec3;
  turn?: Vec3;
  scale?: Vec3;
}

function finish(source: BufferGeometry, color: string, pose: Pose, print?: PrintId) {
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
  const uvs = new Float32Array(count * 2);
  for (let index = 0; index < count; index++) {
    uvs[index * 2] = rect ? rect.u + uv.getX(index) * rect.width : BLANK_UV.u;
    uvs[index * 2 + 1] = rect ? rect.v + uv.getY(index) * rect.height : BLANK_UV.v;
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  return geometry;
}

const box = (width: number, height: number, depth: number, color: string, pose: Pose = {}) =>
  finish(new BoxGeometry(width, height, depth), color, pose);

const soft = (
  width: number,
  height: number,
  depth: number,
  r: number,
  color: string,
  pose: Pose = {},
) => finish(new RoundedBoxGeometry(width, height, depth, 1, r), color, pose);

const cylinder = (
  top: number,
  bottom: number,
  height: number,
  color: string,
  pose: Pose = {},
  sides = 16,
) => finish(new CylinderGeometry(top, bottom, height, sides), color, pose);

const tube = (top: number, bottom: number, height: number, color: string, pose: Pose = {}) =>
  finish(new CylinderGeometry(top, bottom, height, 18, 1, true), color, pose);

const cone = (radius: number, height: number, color: string, pose: Pose = {}) =>
  finish(new ConeGeometry(radius, height, 14), color, pose);

const ball = (radius: number, color: string, pose: Pose = {}, detail = 14) =>
  finish(new SphereGeometry(radius, detail, Math.round(detail * 0.7)), color, pose);

const ringShape = (
  radius: number,
  thickness: number,
  color: string,
  pose: Pose = {},
  arc = Math.PI * 2,
) => finish(new TorusGeometry(radius, thickness, 8, 20, arc), color, pose);

const printed = (id: PrintId, width: number, height: number, pose: Pose = {}) =>
  finish(new PlaneGeometry(width, height), '#ffffff', pose, id);

const FLAT = -Math.PI / 2;

interface Outfit {
  skin: string;
  hair: string;
  top: string;
  legs: string;
  extras?: BufferGeometry[];
}

function person({ skin, hair, top, legs, extras = [] }: Outfit): BufferGeometry[] {
  return [
    box(0.17, 0.7, 0.2, legs, { at: [-0.12, 0.37, 0] }),
    box(0.17, 0.7, 0.2, legs, { at: [0.12, 0.37, 0] }),
    box(0.19, 0.1, 0.32, COLORS.ink, { at: [-0.12, 0.05, 0.05] }),
    box(0.19, 0.1, 0.32, COLORS.ink, { at: [0.12, 0.05, 0.05] }),
    soft(0.54, 0.62, 0.32, 0.1, top, { at: [0, 0.99, 0] }),
    soft(0.13, 0.56, 0.16, 0.05, top, { turn: [0, 0, 0.28], at: [0.36, 0.98, 0] }),
    soft(0.13, 0.56, 0.16, 0.05, top, { turn: [0, 0, -0.28], at: [-0.36, 0.98, 0] }),
    ball(0.08, skin, { at: [0.45, 0.69, 0] }, 8),
    ball(0.08, skin, { at: [-0.45, 0.69, 0] }, 8),
    ball(0.23, skin, { at: [0, 1.52, 0] }),
    ball(0.245, hair, { at: [0, 1.58, -0.045], scale: [1, 0.9, 1] }),
    ball(0.032, COLORS.ink, { at: [-0.08, 1.52, 0.205] }, 6),
    ball(0.032, COLORS.ink, { at: [0.08, 1.52, 0.205] }, 6),
    ...extras,
  ];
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
    cylinder(0.13, 0.14, 0.05, COLORS.cookie, { at: [0, 0.03, 0] }),
    ...[
      [0.02, 0.05],
      [-0.07, -0.02],
      [0.06, -0.05],
      [-0.02, -0.09],
      [-0.05, 0.08],
      [0.09, 0.03],
    ].map(([x = 0, z = 0]) =>
      ball(0.022, COLORS.chocolate, { scale: [1, 0.7, 1], at: [x, 0.056, z] }, 6),
    ),
  ],
  sticky: () => [
    box(0.21, 0.02, 0.21, COLORS.marigold, { at: [0, 0.012, 0] }),
    box(0.13, 0.004, 0.018, COLORS.ink, { at: [0, 0.025, -0.04] }),
    box(0.1, 0.004, 0.018, COLORS.ink, { at: [-0.015, 0.025, 0.01] }),
  ],
  tag: () => [
    box(0.2, 0.03, 0.15, COLORS.tomato, { at: [-0.025, 0.02, 0] }),
    cylinder(0.075, 0.075, 0.03, COLORS.tomato, { at: [0.075, 0.02, 0], scale: [1, 1, 1] }, 4),
    cylinder(0.025, 0.025, 0.036, COLORS.paper, { at: [0.09, 0.02, 0] }, 8),
  ],
  calendar: () => [
    soft(0.32, 0.3, 0.08, 0.02, COLORS.tomato, { at: [0, 0.15, 0] }),
    printed('calendar', 0.29, 0.27, { at: [0, 0.15, 0.042] }),
    printed('calendar', 0.29, 0.27, { turn: [0, Math.PI, 0], at: [0, 0.15, -0.042] }),
  ],
  envelope: () => [
    box(0.34, 0.05, 0.24, '#e8efed', { at: [0, 0.028, 0] }),
    printed('envelope', 0.34, 0.24, { turn: [FLAT, 0, 0], at: [0, 0.056, 0] }),
  ],
  mug: () => [
    cylinder(0.09, 0.08, 0.19, COLORS.blue, { at: [0, 0.095, 0] }),
    cylinder(0.075, 0.075, 0.01, COLORS.chocolate, { at: [0, 0.188, 0] }),
    ringShape(0.055, 0.016, COLORS.blue, { at: [0.1, 0.1, 0] }),
  ],
  app: () => [
    soft(0.18, 0.32, 0.03, 0.014, COLORS.ink, { turn: [-0.2, 0, 0], at: [0, 0.165, 0] }),
    ...[0, 1, 2, 3, 4, 5].map((index) =>
      box(
        0.055,
        0.055,
        0.01,
        [COLORS.tomato, COLORS.marigold, COLORS.mint, COLORS.sky, COLORS.blue, COLORS.paper][
          index
        ] ?? COLORS.paper,
        {
          at: [-0.04 + (index % 2) * 0.08, 0.075 - Math.floor(index / 2) * 0.08, 0.016],
        },
      )
        .rotateX(-0.2)
        .translate(0, 0.165, 0),
    ),
  ],
  magnet: () => [
    ringShape(0.13, 0.055, COLORS.tomato, { turn: [Math.PI, 0, 0], at: [0, 0.2, 0] }, Math.PI),
    cylinder(0.055, 0.055, 0.1, COLORS.tomato, { at: [-0.13, 0.25, 0] }, 10),
    cylinder(0.055, 0.055, 0.1, COLORS.tomato, { at: [0.13, 0.25, 0] }, 10),
    cylinder(0.057, 0.057, 0.08, COLORS.paper, { at: [-0.13, 0.34, 0] }, 10),
    cylinder(0.057, 0.057, 0.08, COLORS.paper, { at: [0.13, 0.34, 0] }, 10),
  ],
  funnel: () => [
    cylinder(0.25, 0.07, 0.26, COLORS.marigold, { at: [0, 0.32, 0] }, 20),
    cylinder(0.06, 0.05, 0.2, COLORS.marigold, { at: [0, 0.1, 0] }, 12),
    cylinder(0.21, 0.21, 0.01, '#b98412', { at: [0, 0.452, 0] }, 20),
    ringShape(0.24, 0.02, '#ffdd7e', { turn: [FLAT, 0, 0], at: [0, 0.45, 0] }),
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
    printed('dashboard', 0.42, 0.26, { turn: [-0.25, 0, 0], at: [0, 0.172, -0.167] }),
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
    cylinder(
      0.18,
      0.18,
      0.01,
      COLORS.slate,
      { turn: [Math.PI / 2, 0, 0], at: [0, 0.27, 0.325] },
      18,
    ),
    cylinder(0.08, 0.08, 0.14, COLORS.tomato, { turn: [Math.PI / 2, 0, 0], at: [0, 0.27, -0.2] }),
    box(0.06, 0.22, 0.09, COLORS.ink, { at: [0, 0.11, -0.05] }),
  ],
  bucket: () => [
    cylinder(0.3, 0.22, 0.46, COLORS.teal, { at: [0, 0.23, 0] }, 20),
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
    ringShape(0.17, 0.03, COLORS.marigold, { turn: [FLAT, 0, 0], at: [0, 0.17, 0] }),
    ball(0.29, '#9b7be0', { at: [0, 0.44, 0] }, 20),
    ball(0.07, '#e4d9ff', { at: [-0.12, 0.58, 0.19] }, 8),
    ball(0.035, '#e4d9ff', { at: [-0.02, 0.63, 0.2] }, 6),
  ],
  trophy: () => [
    box(0.26, 0.12, 0.26, COLORS.ink, { at: [0, 0.06, 0] }),
    cylinder(0.04, 0.07, 0.2, COLORS.marigold, { at: [0, 0.22, 0] }, 10),
    cylinder(0.2, 0.08, 0.32, COLORS.marigold, { at: [0, 0.47, 0] }),
    cylinder(0.17, 0.17, 0.01, '#b98412', { at: [0, 0.632, 0] }),
    ringShape(0.09, 0.02, COLORS.marigold, { at: [0.2, 0.5, 0] }),
    ringShape(0.09, 0.02, COLORS.marigold, { at: [-0.2, 0.5, 0] }),
  ],
  monitor: () => [
    box(0.3, 0.03, 0.2, COLORS.slate, { at: [0, 0.015, 0] }),
    box(0.06, 0.18, 0.05, COLORS.slate, { at: [0, 0.1, -0.03] }),
    soft(0.72, 0.46, 0.05, 0.02, COLORS.slate, { at: [0, 0.39, 0] }),
    printed('dashboard', 0.66, 0.4, { at: [0, 0.39, 0.027] }),
  ],
  coffee: () => [
    soft(0.5, 0.72, 0.36, 0.05, COLORS.tomato, { at: [0, 0.36, -0.08] }),
    soft(0.5, 0.2, 0.56, 0.04, COLORS.tomato, { at: [0, 0.64, 0] }),
    soft(0.5, 0.08, 0.56, 0.03, COLORS.slate, { at: [0, 0.04, 0] }),
    cylinder(0.03, 0.03, 0.08, COLORS.steel, { at: [0, 0.51, 0.16] }, 8),
    cylinder(0.07, 0.06, 0.14, COLORS.paper, { at: [0, 0.15, 0.16] }, 12),
  ],
  trial: () => [
    box(0.86, 0.8, 0.86, '#d9a566', { at: [0, 0.4, 0] }),
    box(0.88, 0.02, 0.16, '#f0d9a8', { at: [0, 0.81, 0] }),
    ...[0, 1, 2, 3].map((side) =>
      printed('trial', 0.8, 0.74, { at: [0, 0.4, 0.432] }).rotateY((side * Math.PI) / 2),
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
    cylinder(0.21, 0.21, 0.44, '#7fc8ea', { at: [0, 1.22, 0] }),
    cylinder(0.1, 0.21, 0.08, '#7fc8ea', { at: [0, 0.98, 0] }),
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
        ringShape(0.25, 0.03, COLORS.ink, { at: [0, 1.56, 0] }, Math.PI),
        ball(0.07, COLORS.ink, { at: [0.25, 1.52, 0] }, 8),
        ball(0.07, COLORS.ink, { at: [-0.25, 1.52, 0] }, 8),
      ],
    }),
  consultant: () =>
    person({
      skin: COLORS.skinDark,
      hair: COLORS.ink,
      top: COLORS.slate,
      legs: COLORS.slate,
      extras: [
        box(0.16, 0.3, 0.02, COLORS.paper, { at: [0, 1.12, 0.16] }),
        box(0.06, 0.28, 0.02, COLORS.tomato, { at: [0, 1.1, 0.172] }),
        soft(0.42, 0.3, 0.12, 0.03, COLORS.woodDark, { at: [0.48, 0.48, 0] }),
      ],
    }),
  procurement: () =>
    person({
      skin: COLORS.skin,
      hair: COLORS.steel,
      top: COLORS.tomato,
      legs: COLORS.ink,
      extras: [
        box(0.42, 0.54, 0.03, COLORS.woodDark, { turn: [-0.3, 0, 0], at: [0, 1.06, 0.36] }),
        box(0.36, 0.46, 0.02, COLORS.paper, { turn: [-0.3, 0, 0], at: [0, 1.06, 0.38] }),
        box(0.22, 0.03, 0.02, COLORS.tomato, { turn: [-0.3, 0, 0], at: [0, 1.16, 0.37] }),
        box(0.22, 0.03, 0.02, COLORS.tomato, { turn: [-0.3, 0, 0], at: [0, 1.06, 0.395] }),
        ringShape(0.075, 0.015, COLORS.ink, { at: [-0.085, 1.52, 0.23] }),
        ringShape(0.075, 0.015, COLORS.ink, { at: [0.085, 1.52, 0.23] }),
        box(0.11, 0.025, 0.02, COLORS.ink, { turn: [0, 0, -0.4], at: [-0.09, 1.63, 0.23] }),
        box(0.11, 0.025, 0.02, COLORS.ink, { turn: [0, 0, 0.4], at: [0.09, 1.63, 0.23] }),
      ],
    }),
  cmo: () =>
    person({
      skin: COLORS.skin,
      hair: COLORS.paper,
      top: '#7a4fd0',
      legs: '#5b37a6',
      extras: [
        box(0.17, 0.32, 0.02, COLORS.paper, { at: [0, 1.12, 0.16] }),
        box(0.42, 0.09, 0.03, COLORS.ink, { at: [0, 1.53, 0.235] }),
        cylinder(0.2, 0.2, 0.1, COLORS.marigold, { at: [0, 1.79, -0.02] }, 12),
        ...Array.from({ length: 6 }, (_, index) =>
          cone(0.06, 0.14, COLORS.marigold, { at: [0.15, 1.88, 0] })
            .rotateY((index * Math.PI) / 3)
            .translate(0, 0, -0.02),
        ),
      ],
    }).map((part) => part.scale(1.28, 1.28, 1.28)),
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
    ...legsOf(1.7, 0.78, 0.73, COLORS.paper),
  ],
  table: () => [
    soft(4.2, 0.1, 1.7, 0.04, COLORS.woodDark, { at: [0, 0.77, 0] }),
    ...legsOf(3.8, 1.3, 0.73, COLORS.slate),
  ],
  sofa: () => [
    soft(2.4, 0.42, 1, 0.1, COLORS.marigold, { at: [0, 0.31, 0] }),
    soft(2.4, 0.6, 0.28, 0.12, COLORS.marigold, { at: [0, 0.65, -0.36] }),
    soft(0.28, 0.6, 1, 0.12, '#e8a913', { at: [-1.06, 0.4, 0] }),
    soft(0.28, 0.6, 1, 0.12, '#e8a913', { at: [1.06, 0.4, 0] }),
    soft(0.4, 0.4, 0.16, 0.07, COLORS.teal, { turn: [-0.3, 0, 0.2], at: [0.6, 0.68, -0.1] }),
  ],
  counter: () => [
    soft(2.2, 0.08, 0.9, 0.03, COLORS.paper, { at: [0, 0.96, 0] }),
    box(2.1, 0.92, 0.8, COLORS.blue, { at: [0, 0.46, 0] }),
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
    cylinder(0.12, 0.12, 1.1, COLORS.steel, { at: [-1.2, 0.55, 0] }, 10),
    cylinder(0.12, 0.12, 1.1, COLORS.steel, { at: [1.2, 0.55, 0] }, 10),
    box(0.7, 0.1, 0.7, COLORS.slate, { at: [-1.2, 0.05, 0] }),
    box(0.7, 0.1, 0.7, COLORS.slate, { at: [1.2, 0.05, 0] }),
  ],
  silo: () => [
    finish(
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

export function buildProp(kind: KindId): BufferGeometry {
  const parts = BUILDERS[kind]();
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
