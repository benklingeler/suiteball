/** Draws every brand asset and copies the ones the game uses to `public`. Run with `bun brand/build/build.ts`; PNGs need rsvg-convert. */
import { mkdir } from 'node:fs/promises';
import {
  at,
  BUSINESS_STACK,
  ball,
  bundle,
  C,
  ENTERPRISE_STACK,
  ITEMS,
  type ItemId,
  phrase,
  SMALL_STACK,
  type Stuck,
  TEAM_STACK,
} from './art';
import outlines from './outlines.json';

const OUT = new URL('../assets/', import.meta.url).pathname;
await mkdir(OUT, { recursive: true });

const svg = (x: number, y: number, width: number, height: number, content: string, title: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" width="${width}" height="${height}"><title>${title}</title>${content}</svg>\n`;

async function save(name: string, content: string, pngWidths: Record<string, number> = {}) {
  const file = `${OUT}${name}.svg`;
  await Bun.write(file, content);
  for (const [png, width] of Object.entries(pngWidths)) {
    const run = Bun.spawnSync([
      'rsvg-convert',
      '-w',
      String(width),
      file,
      '-o',
      `${OUT}${png}.png`,
    ]);
    if (run.exitCode !== 0) throw new Error(run.stderr.toString());
  }
}

interface LogoStyle {
  letters: string;
  /** Ink outline around the letters, for busy or coloured backgrounds. */
  outlined: boolean;
  /** One colour only, for stamps and engraving. */
  mono?: boolean;
}

const [S, u, stem, t, e, b, a, l1, l2] = outlines.word as [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

/** Bundle as the dot of the i, in font units. */
const dot = (style: LogoStyle) =>
  style.mono
    ? `<circle cx="1315" cy="-795" r="225" fill="${style.letters}"/>`
    : at(1315, -795, 2.25, ball(style.outlined ? 27 : 12));

function letters(paths: string[], style: LogoStyle) {
  const d = paths.join('');
  const fill = `<path d="${d}" fill="${style.letters}"/>`;
  if (!style.outlined) return fill;
  const silhouette = paths.map((path) => `${path.split('Z')[0]}Z`).join('');
  return `<path d="${silhouette}" fill="${C.ink}" stroke="${C.ink}" stroke-width="120" stroke-linejoin="round"/>${fill}`;
}

const wide = (style: LogoStyle) => letters([S, u, stem, t, e, b, a, l1, l2], style) + dot(style);

/** The second line is set larger than the first: the word grows, like the ball. */
const BALL_SCALE = 1.52;
const stacked = (style: LogoStyle) =>
  `<g transform="translate(${-2445 * BALL_SCALE - 10} ${style.outlined ? 1155 : 1225}) scale(${BALL_SCALE})">${letters(
    [b, a, l1, l2],
    style,
  )}</g>${letters([S, u, stem, t, e], style)}${dot(style)}`;

const ON_COLOUR: LogoStyle = { letters: C.paper, outlined: true };
const ON_WHITE: LogoStyle = { letters: C.ink, outlined: false };
const MONO_INK: LogoStyle = { letters: C.ink, outlined: false, mono: true };
const MONO_WHITE: LogoStyle = { letters: C.paper, outlined: false, mono: true };

const WIDE_BOX = [-80, -1120, 4200, 1220] as const;
const STACKED_BOX = [-110, -1120, 2700, 2400] as const;

/** Carpet tiles in perspective, from the horizon down to the lower edge. */
function carpet(width: number, height: number, horizon: number, vanishingX = width / 2) {
  const depth = (row: number) => horizon + (height - horizon) * (3 / (3 + row));
  const tile = width / 6;
  // Tiles further back would only flicker.
  const rows = 17;
  let tiles = `<rect y="${horizon}" width="${width}" height="${height - horizon}" fill="${C.carpet}"/>`;
  for (let row = 0; row < rows; row++) {
    const near = depth(row);
    const far = depth(row + 1);
    const x = (column: number, y: number) =>
      vanishingX + column * tile * ((y - horizon) / (height - horizon));
    for (let column = -30; column < 30; column++) {
      if ((column + row) % 2 !== 0) continue;
      const points = [
        [x(column, near), near],
        [x(column + 1, near), near],
        [x(column + 1, far), far],
        [x(column, far), far],
      ];
      tiles += `<path d="M${points.map(([px = 0, py = 0]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join('L')}Z" fill="${C.carpetDark}"/>`;
    }
  }
  return tiles;
}

const shadow = (x: number, y: number, rx: number, ry: number) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#276b52"/>`;

const lying = (item: ItemId, x: number, y: number, scale: number, turn: number) =>
  shadow(x + 6 * scale, y + 2 * scale, 34 * scale, 7 * scale) +
  at(x, y, scale, ITEMS[item](), turn);

function shareImage() {
  const width = 1200;
  const height = 630;
  const horizon = 215;
  return (
    `<rect width="${width}" height="${height}" fill="${C.wall}"/>` +
    phrase('There is a tool for that.', 60, 136, 100, C.ink) +
    `<rect y="${horizon - 22}" width="${width}" height="24" fill="${C.ink}"/>` +
    carpet(width, height, horizon, 600) +
    lying('cookie', 610, 566, 1, 0) +
    lying('mug', 1130, 590, 1.1, 0) +
    lying('sticky', 540, 330, 0.6, 0) +
    lying('envelope', 1120, 300, 0.6, 0) +
    shadow(880, 588, 170, 24) +
    at(865, 452, 1.35, bundle('hungry', ENTERPRISE_STACK)) +
    at(80, 407, 0.142, stacked(ON_COLOUR))
  );
}

function icon(padding: number) {
  const scale = (512 - padding * 2) / 300;
  return (
    `<rect width="512" height="512" fill="${C.yellow}"/>` +
    at(256, 256 + 26 * scale, scale, bundle('hungry', SMALL_STACK))
  );
}

/** The start button of the game, for places that only show images, like the readme. */
function startButton() {
  return (
    `<rect y="6" width="260" height="66" rx="16" fill="${C.ink}"/>` +
    `<rect width="260" height="66" rx="16" fill="${C.pink}"/>` +
    phrase('Start buying', 130, 44, 31, C.ink, 'middle')
  );
}

const PLANS: Record<string, string> = {
  'bundle-trial': bundle('curious', [['cookie', 38, 1.15]]),
  'bundle-team': bundle('hungry', TEAM_STACK),
  'bundle-business': bundle('smug', BUSINESS_STACK),
  'bundle-enterprise': bundle('overloaded', ENTERPRISE_STACK),
  'bundle-frozen': bundle('frozen', [
    ['sticky', -34, 1],
    ['tag', 40, 1],
  ] satisfies Stuck[]),
};

await save('logo', svg(...WIDE_BOX, wide(ON_COLOUR), 'Suiteball'), { logo: 2400 });
await save('logo-on-white', svg(...WIDE_BOX, wide(ON_WHITE), 'Suiteball'), {
  'logo-on-white': 2400,
});
await save('logo-ink', svg(...WIDE_BOX, wide(MONO_INK), 'Suiteball'));
await save('logo-white', svg(...WIDE_BOX, wide(MONO_WHITE), 'Suiteball'));
await save('logo-stacked', svg(...STACKED_BOX, stacked(ON_COLOUR), 'Suiteball'), {
  'logo-stacked': 2000,
});
await save('logo-stacked-on-white', svg(...STACKED_BOX, stacked(ON_WHITE), 'Suiteball'));
await save('icon', svg(0, 0, 512, 512, icon(4), 'Suiteball'), {
  'icon-512': 512,
  'icon-192': 192,
  'icon-180': 180,
});
await save('icon-maskable', svg(0, 0, 512, 512, icon(62), 'Suiteball'), {
  'icon-maskable-512': 512,
});
await save('favicon', svg(-108, -108, 216, 216, ball(15), 'Suiteball'), { 'favicon-32': 32 });
await save('share', svg(0, 0, 1200, 630, shareImage(), 'Suiteball: there is a tool for that'), {
  share: 1200,
});
await save('start-button', svg(0, 0, 260, 72, startButton(), 'Start buying'));
for (const [name, content] of Object.entries(PLANS)) {
  await save(name, svg(-190, -190, 380, 300, content, 'Bundle'), { [name]: 1200 });
}
for (const id of Object.keys(ITEMS) as ItemId[]) {
  await save(`item-${id}`, svg(-60, -110, 120, 120, ITEMS[id](), id));
}

/** The files the game itself serves, by their name in `public`. */
const IN_GAME = {
  'logo.svg': 'logo-stacked.svg',
  'favicon.svg': 'favicon.svg',
  'icon-180.png': 'icon-180.png',
  'icon-192.png': 'icon-192.png',
  'icon-512.png': 'icon-512.png',
  'icon-maskable-512.png': 'icon-maskable-512.png',
  'share.png': 'share.png',
};
const PUBLIC = new URL('../../public/', import.meta.url).pathname;
for (const [name, asset] of Object.entries(IN_GAME)) {
  await Bun.write(`${PUBLIC}${name}`, Bun.file(`${OUT}${asset}`));
}
