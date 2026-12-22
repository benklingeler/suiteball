import outlines from './outlines.json';

/** The same values as in the game's palette. */
export const C = {
  pink: '#ff6b9d',
  pinkDeep: '#e44c82',
  blush: '#ffd3e1',
  ink: '#14302a',
  paper: '#ffffff',
  shade: '#d5dedb',
  carpet: '#43a37e',
  carpetDark: '#3d9875',
  wall: '#f1f4f3',
  yellow: '#ffc531',
  yellowDeep: '#dc9c14',
  red: '#ee4b3a',
  redDeep: '#c9301f',
  blue: '#3f7fd6',
  blueDeep: '#2c61ab',
  cookie: '#d79a55',
  chocolate: '#5a3422',
  crystal: '#9b7be0',
  leaf: '#2f9e52',
  card: '#d9a566',
  suit: '#7a4fd0',
} as const;

const LINE = 5;
const outline = `stroke="${C.ink}" stroke-width="${LINE}" stroke-linejoin="round" stroke-linecap="round"`;

export const phrase = (
  text: keyof typeof outlines.phrases,
  x: number,
  y: number,
  size: number,
  fill: string,
  anchor: 'start' | 'middle' = 'start',
) => {
  const { d, width } = outlines.phrases[text];
  const scale = size / 1000;
  const left = anchor === 'middle' ? x - (width * scale) / 2 : x;
  return `<path d="${d}" transform="translate(${left} ${y}) scale(${scale})" fill="${fill}"/>`;
};

const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}" ${outline}/>`;
const flat = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
const stroke = (d: string, color: string = C.ink, width = LINE) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const disc = (x: number, y: number, r: number, fill: string, lined = false) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${lined ? outline : ''}/>`;
const slab = (x: number, y: number, w: number, h: number, r: number, fill: string, lined = true) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${lined ? outline : ''}/>`;

/** Everything Bundle can pick up. Each drawing stands on (0, 0) and points up. */
export const ITEMS = {
  cookie: () =>
    [
      disc(0, -24, 24, C.cookie, true),
      ...[
        [-9, -32],
        [8, -36],
        [12, -20],
        [-3, -18],
        [-13, -16],
      ].map(([x = 0, y = 0]) => disc(x, y, 3.8, C.chocolate)),
    ].join(''),
  sticky: () =>
    shape('M-21 0V-42H21V-12L10 0Z', C.yellow) +
    shape('M10 0V-12H21Z', C.yellowDeep) +
    stroke('M-11 -30H11M-11 -20H4', C.ink, 4),
  tag: () => shape('M-16 0V-34L0 -52L16 -34V0Z', C.red) + disc(0, -35, 5.5, C.paper, true),
  envelope: () =>
    slab(-29, -38, 58, 38, 4, C.paper) +
    stroke('M-27 -35L0 -14L27 -35') +
    disc(27, -38, 10, C.red, true),
  mug: () =>
    `<path d="M16 -30H24Q32 -30 32 -21Q32 -12 24 -12H16" fill="none" stroke="${C.ink}" stroke-width="13"/>` +
    `<path d="M16 -30H24Q32 -30 32 -21Q32 -12 24 -12H16" fill="none" stroke="${C.blue}" stroke-width="4"/>` +
    shape('M-19 -42H19V-8Q19 0 11 0H-11Q-19 0 -19 -8Z', C.blue) +
    flat('M7 -39H16.500V-8Q16.500 -2.500 11 -2.500H7Z', C.blueDeep),
  magnet: () =>
    shape(
      'M-30 -58H-12V-30Q-12 -18 0 -18Q12 -18 12 -30V-58H30V-30Q30 0 0 0Q-30 0 -30 -30Z',
      C.red,
    ) +
    slab(-30, -60, 18, 15, 1, C.paper) +
    slab(12, -60, 18, 15, 1, C.paper),
  funnel: () =>
    shape('M-7 0V-24L-32 -54H32L7 -24V0Z', C.yellow) +
    flat('M2 -3V-25L23 -51H29L4.500 -24V-3Z', C.yellowDeep) +
    `<ellipse cx="0" cy="-54" rx="32" ry="8" fill="${C.yellowDeep}" ${outline}/>`,
  target: () =>
    disc(0, -31, 31, C.red, true) +
    disc(0, -31, 21, C.paper) +
    disc(0, -31, 12, C.red) +
    stroke('M2 -33L30 -62') +
    shape('M26 -58L28 -72L38 -78L38 -68L48 -67L40 -58Z', C.blue),
  megaphone: () =>
    shape('M-9 -8L-14 -30H4L6 -8Q-1 0 -9 -8Z', C.ink) +
    shape('M-28 -44L26 -66V-10L-28 -28Z', C.paper) +
    shape('M-28 -46H-38Q-44 -36 -38 -26H-28Z', C.red) +
    `<ellipse cx="27" cy="-38" rx="9" ry="29" fill="${C.red}" ${outline}/>`,
  crystal: () =>
    shape('M-24 0L-17 -17H17L24 0Z', C.chocolate) +
    disc(0, -42, 29, C.crystal, true) +
    `<ellipse cx="-11" cy="-53" rx="7" ry="10" transform="rotate(35 -11 -53)" fill="#e4d9ff"/>`,
  dashboard: () =>
    shape('M-13 0L-8 -14H8L13 0Z', C.shade) +
    slab(-38, -62, 76, 50, 6, C.ink) +
    slab(-31, -55, 62, 36, 2, C.paper, false) +
    [8, 13, 11, 28]
      .map((h, i) => slab(-26 + i * 14, -22 - h, 9, h, 1, i === 3 ? C.red : C.blue, false))
      .join(''),
  chair: () =>
    stroke('M0 -26V-8M-18 -2L0 -10L18 -2M0 -10V-1', C.ink, 6) +
    slab(-24, -38, 48, 13, 6, C.blue) +
    slab(-20, -82, 40, 38, 9, C.blue) +
    flat('M8 -79H13Q17 -79 17 -73V-53Q17 -47 12 -47H8Z', C.blueDeep),
  plant: () =>
    [
      'M0 -24Q-40 -40 -36 -78Q-6 -64 0 -24Z',
      'M0 -24Q40 -40 36 -78Q6 -64 0 -24Z',
      'M0 -24Q-20 -60 0 -92Q20 -60 0 -24Z',
    ]
      .map((d) => shape(d, C.leaf))
      .join('') + shape('M-20 -30H20L14 0H-14Z', C.paper),
  trial: () =>
    slab(-40, -70, 80, 70, 3, C.card) +
    flat('M-9 -67.500H9V-55H-9Z', '#f0d9a8') +
    phrase('Free trial', 0, -21, 16.5, C.redDeep, 'middle'),
  cdp: () =>
    slab(-27, -104, 54, 104, 5, '#26343b') +
    phrase('CDP', 0, -80, 21, C.paper, 'middle') +
    [0, 1, 2, 3]
      .map(
        (row) =>
          slab(-20, -72 + row * 17, 40, 11, 2, '#3d505a', false) +
          [0, 1, 2]
            .map((i) =>
              disc(-13 + i * 9, -66.5 + row * 17, 2.6, (row + i) % 3 ? '#6fe3a5' : C.yellow),
            )
            .join(''),
      )
      .join(''),
  chatbot: () =>
    stroke('M0 -76V-88') +
    disc(0, -91, 6, C.red, true) +
    slab(-22, -34, 44, 32, 10, C.paper) +
    slab(-34, -78, 68, 48, 15, C.paper) +
    slab(-24, -70, 48, 31, 7, C.ink, false) +
    disc(-11, -58, 4.5, '#a9e2c4') +
    disc(11, -58, 4.5, '#a9e2c4') +
    stroke('M-9 -49Q0 -42 9 -49', '#a9e2c4', 4),
  trophy: () =>
    stroke('M-18 -56Q-36 -56 -30 -42Q-26 -34 -14 -34M18 -56Q36 -56 30 -42Q26 -34 14 -34') +
    slab(-18, -11, 36, 11, 2, C.ink) +
    shape('M-5 -11V-26H5V-11Z', C.yellow) +
    shape('M-20 -64H20Q20 -24 0 -24Q-20 -24 -20 -64Z', C.yellow),
  /** What is left of the CMO. */
  legs: () =>
    `<g>${shape('M-25 6L-34 -62H-10L-3 6Z', C.suit)}${shape('M3 6L14 -58L37 -52L25 6Z', C.suit)}` +
    `${shape('M-36 -62H-9V-74Q-9 -80 -16 -80H-46Q-54 -80 -52 -72Q-50 -62 -36 -62Z', C.ink)}` +
    `${shape('M12 -58L38 -51L42 -62Q43 -68 37 -70L8 -79Q0 -81 0 -73Q1 -62 12 -58Z', C.ink)}</g>`,
} satisfies Record<string, () => string>;

export type ItemId = keyof typeof ITEMS;

/** Item, angle around the ball in degrees (0 is the top), scale, extra lean. */
export type Stuck = readonly [ItemId, number, number?, number?];
export type Mood = 'curious' | 'hungry' | 'smug' | 'overloaded' | 'frozen';

const EYE = (x: number, y: number, rx: number, ry: number, px: number, py: number, pupil = 8.5) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C.paper}" ${outline}/>` +
  disc(x + px, y + py, pupil, C.ink) +
  disc(x + px - 3, y + py - 4, pupil * 0.32, C.paper);

const LID = (x: number, y: number, rx: number) =>
  `<path d="M${x - rx} ${y + 1}A${rx} ${rx + 4} 0 0 1 ${x + rx} ${y + 1}Z" fill="${C.pink}" ${outline}/>`;

const TONGUE = (d: string, y: number) => {
  const id = nextId();
  return (
    `<clipPath id="${id}"><path d="${d}"/></clipPath>` +
    `<path d="${d}" fill="${C.ink}" ${outline}/>` +
    `<ellipse cx="6" cy="${y}" rx="22" ry="14" fill="${C.red}" clip-path="url(#${id})"/>`
  );
};

const FACES: Record<Mood, () => string> = {
  curious: () =>
    EYE(-27, -12, 18, 22, 5, 3) + EYE(27, -14, 20, 25, 5, 3) + stroke('M-13 29Q2 41 18 28'),
  hungry: () =>
    EYE(-29, -21, 18, 22, 5, 5) +
    EYE(29, -23, 20, 25, 3, 6) +
    TONGUE('M-34 16Q2 26 39 13Q42 62 6 64Q-30 64 -34 16Z', 58),
  smug: () =>
    EYE(-28, -14, 19, 22, 6, 5) +
    EYE(29, -16, 20, 24, 6, 5) +
    LID(-28, -16, 19) +
    LID(29, -18, 20) +
    stroke('M-20 27Q8 46 36 20M33 14Q38 18 41 25'),
  overloaded: () =>
    EYE(-30, -20, 24, 28, -2, 1, 6) +
    EYE(31, -22, 26, 31, 2, 1, 6) +
    TONGUE('M-31 27Q3 19 37 25Q36 63 4 63Q-28 63 -31 27Z', 60),
  frozen: () =>
    EYE(-28, -14, 19, 21, 0, 7) + EYE(28, -15, 20, 22, 0, 7) + stroke('M-20 32Q-10 25 0 32T20 32'),
};

let ids = 0;
const nextId = () => `clip${++ids}`;

const DOTS = [
  [-3, -80, 15, 8, 0],
  [-60, -56, 13, 11, -45],
  [60, -58, 13, 11, 45],
  [-83, 6, 8, 15, 0],
  [85, 2, 8, 15, 0],
  [-61, 53, 12, 11, 45],
  [63, 50, 12, 11, -45],
  [2, 86, 15, 7, 0],
] as const;

/** Fewer and larger dots for the logo and the favicon, where the ball has no face. */
const PLAIN_DOTS = [
  [-6, -8, 23, 23, 0],
  [-46, -62, 18, 14, -40],
  [44, -64, 18, 14, 40],
  [72, 8, 12, 20, 0],
  [-79, 14, 10, 19, 0],
  [36, 68, 19, 13, -30],
  [-34, 71, 19, 13, 28],
] as const;

/** The ball, radius 100 around the origin. Without a face it reads down to a few pixels. */
export function ball(line = 7, dots: readonly (readonly number[])[] = PLAIN_DOTS) {
  const id = nextId();
  return (
    `<clipPath id="${id}"><circle r="100"/></clipPath>` +
    `<g clip-path="url(#${id})"><circle r="101" fill="${C.pinkDeep}"/>` +
    `<circle cx="-13" cy="-15" r="104" fill="${C.pink}"/>` +
    dots
      .map(
        ([x, y, rx, ry, turn]) =>
          `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${turn} ${x} ${y})" fill="${C.blush}"/>`,
      )
      .join('') +
    `</g><circle r="100" fill="none" stroke="${C.ink}" stroke-width="${line}"/>`
  );
}

/** Bundle, the mascot: radius 100 around the origin, tools sticking out behind the outline. */
export function bundle(mood: Mood, stuck: readonly Stuck[] = []) {
  const tools = stuck
    .map(
      ([item, angle, scale = 1, lean = 0]) =>
        `<g transform="rotate(${angle}) translate(0 -90) rotate(${lean}) scale(${scale})">${ITEMS[item]()}</g>`,
    )
    .join('');
  return `<g>${tools}${ball(7, DOTS)}${FACES[mood]()}</g>`;
}

export const at = (x: number, y: number, scale: number, content: string, turn = 0) =>
  `<g transform="translate(${x} ${y}) scale(${scale}) rotate(${turn})">${content}</g>`;

export const SMALL_STACK: readonly Stuck[] = [
  ['cookie', -52, 1.05],
  ['mug', 4, 1.05, 4],
  ['tag', 58, 1.05],
];

export const TEAM_STACK: readonly Stuck[] = [
  ['envelope', -78, 0.85],
  ['cookie', -46, 0.9],
  ['mug', -12, 0.9, -8],
  ['sticky', 20, 0.9, 10],
  ['magnet', 54, 0.85],
  ['tag', 88, 0.9],
  ['cookie', 124, 0.8],
];

export const BUSINESS_STACK: readonly Stuck[] = [
  ['tag', -112, 0.8],
  ['megaphone', -84, 0.8],
  ['funnel', -52, 0.85],
  ['cookie', -30, 0.7],
  ['dashboard', -6, 0.8],
  ['chair', 28, 0.75],
  ['envelope', 56, 0.7],
  ['crystal', 82, 0.75],
  ['magnet', 112, 0.75],
  ['sticky', 136, 0.7],
  ['cookie', -138, 0.7],
];

export const ENTERPRISE_STACK: readonly Stuck[] = [
  ['cookie', -146, 0.55],
  ['megaphone', -122, 0.62],
  ['target', -97, 0.6],
  ['chatbot', -73, 0.62],
  ['funnel', -51, 0.55],
  ['trial', -30, 0.62],
  ['legs', 2, 0.85],
  ['cdp', 30, 0.62],
  ['dashboard', 54, 0.56],
  ['plant', 76, 0.6],
  ['chair', 97, 0.58],
  ['trophy', 118, 0.6],
  ['envelope', 141, 0.55],
];
