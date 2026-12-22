import { CanvasTexture, DataTexture, SRGBColorSpace, type Texture } from 'three';
import { COLORS } from './palette';

/**
 * All props share one material, so everything printed on them lives in one texture.
 * Unprinted surfaces point at the white corner and take their colour from the vertices.
 */
const COLUMNS = 5;
const ROWS = 4;
const CELL = 512;
const GLOW_SCALE = 0.5;

type Painter = (c: CanvasRenderingContext2D, width: number, height: number) => void;

/** Place and size in cells. */
interface Print {
  column: number;
  row: number;
  columns: number;
  rows: number;
  /** Shrinks a painting that was made for a larger place. */
  zoom?: number;
  paint: Painter;
}

export const DISPLAY_FONT = '"Bagel Fat One"';

function lines(
  c: CanvasRenderingContext2D,
  text: string[],
  width: number,
  height: number,
  size: number,
) {
  c.font = `${size}px ${DISPLAY_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  text.forEach((line, index) => {
    c.fillText(line, width / 2, height / 2 + (index - (text.length - 1) / 2) * size * 1.02);
  });
}

function fill(c: CanvasRenderingContext2D, color: string, width: number, height: number) {
  c.fillStyle = color;
  c.fillRect(0, 0, width, height);
}

const label =
  (text: string[], size: number, ink: string, background: string): Painter =>
  (c, width, height) => {
    fill(c, background, width, height);
    c.fillStyle = ink;
    lines(c, text, width, height, size);
  };

/** A link icon: two chain links that hold on to each other. */
function chain(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  c.save();
  c.translate(x, y);
  c.rotate(-Math.PI / 5);
  c.lineWidth = size * 0.17;
  for (const side of [-1, 1]) {
    c.beginPath();
    c.roundRect(side * size * 0.27 - size * 0.36, -size * 0.2, size * 0.72, size * 0.4, size * 0.2);
    c.stroke();
  }
  c.restore();
}

function heart(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  c.beginPath();
  c.moveTo(x, y + size * 0.45);
  c.bezierCurveTo(
    x - size * 0.95,
    y - size * 0.15,
    x - size * 0.4,
    y - size * 0.75,
    x,
    y - size * 0.2,
  );
  c.bezierCurveTo(
    x + size * 0.4,
    y - size * 0.75,
    x + size * 0.95,
    y - size * 0.15,
    x,
    y + size * 0.45,
  );
  c.fill();
}

const PRINTS = {
  tag: {
    column: 3,
    row: 3,
    columns: 0.5,
    rows: 0.5,
    paint: label(['</>'], 132, COLORS.paper, COLORS.tomato),
  },
  utm: {
    column: 3.5,
    row: 3,
    columns: 0.5,
    rows: 0.5,
    paint: (c, width, height) => {
      fill(c, COLORS.marigold, width, height);
      c.strokeStyle = COLORS.ink;
      chain(c, width / 2, height * 0.3, 118);
      c.fillStyle = COLORS.ink;
      c.save();
      c.translate(0, height * 0.24);
      lines(c, ['utm_'], width, height, 92);
      c.restore();
    },
  },
  variantA: {
    column: 3,
    row: 3.5,
    columns: 0.5,
    rows: 0.5,
    paint: label(['A'], 230, COLORS.paper, COLORS.blue),
  },
  variantB: {
    column: 3.5,
    row: 3.5,
    columns: 0.5,
    rows: 0.5,
    paint: label(['B'], 230, COLORS.ink, COLORS.marigold),
  },
  push: {
    column: 4,
    row: 0,
    columns: 0.5,
    rows: 1,
    paint: (c, width, height) => {
      fill(c, '#2f6fc4', width, height);
      const cards = [COLORS.tomato, COLORS.marigold, COLORS.teal];
      cards.forEach((color, index) => {
        const y = 118 + index * 116;
        c.fillStyle = COLORS.paper;
        c.beginPath();
        c.roundRect(20, y, width - 40, 98, 22);
        c.fill();
        c.fillStyle = color;
        c.beginPath();
        c.arc(68, y + 49, 28, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = COLORS.ink;
        c.fillRect(110, y + 24, 104, 16);
        c.fillStyle = '#9db2ad';
        c.fillRect(110, y + 56, 76, 16);
      });
      c.fillStyle = COLORS.paper;
      c.save();
      c.translate(0, -height * 0.37);
      lines(c, ['9:41'], width, height, 72);
      c.restore();
    },
  },
  like: {
    column: 4.5,
    row: 0,
    columns: 0.5,
    rows: 0.5,
    paint: (c, width, height) => {
      fill(c, COLORS.tomato, width, height);
      c.fillStyle = COLORS.paper;
      heart(c, width / 2, height * 0.55, 175);
    },
  },
  ad: {
    column: 4.5,
    row: 0.5,
    columns: 0.5,
    rows: 0.5,
    paint: label(['Ad'], 165, COLORS.tomato, COLORS.paper),
  },
  journey: {
    column: 4,
    row: 1,
    columns: 1,
    rows: 0.5,
    paint: (c, width, height) => {
      fill(c, '#eef4f2', width, height);
      c.strokeStyle = COLORS.ink;
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(90, height / 2);
      c.lineTo(235, height / 2);
      c.lineTo(400, 66);
      c.moveTo(235, height / 2);
      c.lineTo(400, height - 66);
      c.stroke();
      const step = (x: number, y: number, color: string) => {
        c.fillStyle = color;
        c.beginPath();
        c.roundRect(x - 56, y - 40, 112, 80, 18);
        c.fill();
      };
      step(90, height / 2, COLORS.tomato);
      step(400, 66, COLORS.teal);
      step(400, height - 66, COLORS.blue);
      c.save();
      c.translate(235, height / 2);
      c.rotate(Math.PI / 4);
      c.fillStyle = COLORS.marigold;
      c.fillRect(-42, -42, 84, 84);
      c.restore();
      c.fillStyle = COLORS.paper;
      heart(c, 400, 70, 48);
      c.strokeStyle = COLORS.paper;
      c.lineWidth = 7;
      c.strokeRect(62, height / 2 - 20, 56, 40);
      c.beginPath();
      c.moveTo(62, height / 2 - 20);
      c.lineTo(90, height / 2 + 4);
      c.lineTo(118, height / 2 - 20);
      c.stroke();
    },
  },
  crm: {
    column: 4,
    row: 1.5,
    columns: 1,
    rows: 0.5,
    paint: label(['CRM'], 200, COLORS.paper, COLORS.teal),
  },
  data: {
    column: 4,
    row: 2,
    columns: 1,
    rows: 0.5,
    paint: (c, width, height) => {
      fill(c, COLORS.teal, width, height);
      c.fillStyle = COLORS.paper;
      lines(c, ['Data'], width / 2, height, 104);
      c.save();
      c.translate(width / 2, 0);
      lines(c, ['Data'], width / 2, height, 104);
      c.restore();
    },
  },
  seo: {
    column: 4,
    row: 2.5,
    columns: 0.5,
    rows: 0.5,
    paint: label(['SEO'], 112, COLORS.ink, '#d7f0f7'),
  },
  ai: {
    column: 4.5,
    row: 2.5,
    columns: 0.5,
    rows: 0.5,
    paint: label(['AI'], 190, COLORS.paper, '#7a4fd0'),
  },
  onAir: {
    column: 1.5,
    row: 3,
    columns: 0.5,
    rows: 0.5,
    paint: label(['On', 'air'], 116, COLORS.paper, COLORS.tomato),
  },
  lamp: {
    column: 1,
    row: 3.5,
    columns: 0.5,
    rows: 0.5,
    paint: (c, width, height) => fill(c, '#fff1cf', width, height),
  },
  billboard: {
    column: 0,
    row: 0,
    columns: 2,
    rows: 1,
    paint: (c, width, height) => {
      fill(c, COLORS.marigold, width, height);
      c.fillStyle = COLORS.tomato;
      c.beginPath();
      c.arc(width * 0.86, height * 0.2, height * 0.42, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = COLORS.ink;
      c.save();
      c.translate(-width * 0.09, 0);
      lines(c, ['Your ad', 'here?'], width, height, 190);
      c.restore();
    },
  },
  erp: {
    column: 2,
    row: 0,
    columns: 1,
    rows: 1,
    paint: (c, width, height) => {
      fill(c, '#c9c2a8', width, height);
      c.fillStyle = '#23352a';
      c.fillRect(50, 50, width - 100, 210);
      c.fillStyle = '#6df08c';
      c.font = '700 44px monospace';
      c.fillText('C:\\ERP>', 78, 120);
      c.fillText('Uptime:', 78, 172);
      c.fillText('29 years', 78, 224);
      c.fillStyle = COLORS.tomato;
      c.save();
      c.translate(0, height * 0.27);
      lines(c, ['Do not', 'touch'], width, height, 88);
      c.restore();
    },
  },
  dashboard: {
    column: 3,
    row: 0,
    columns: 1,
    rows: 1,
    paint: (c, width, height) => {
      fill(c, '#f2f7f5', width, height);
      const bars = [0.2, 0.32, 0.28, 0.45, 0.6, 0.9];
      bars.forEach((bar, index) => {
        c.fillStyle = index === bars.length - 1 ? COLORS.tomato : COLORS.teal;
        c.fillRect(50 + index * 70, height - 60 - bar * 330, 50, bar * 330);
      });
      c.strokeStyle = COLORS.ink;
      c.lineWidth = 16;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(50, 130);
      c.lineTo(180, 200);
      c.lineTo(300, 90);
      c.lineTo(460, 60);
      c.stroke();
    },
  },
  whiteboard: {
    column: 0,
    row: 1,
    columns: 2,
    rows: 1,
    paint: (c, width, height) => {
      fill(c, '#ffffff', width, height);
      c.lineWidth = 12;
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.strokeStyle = COLORS.blue;
      c.beginPath();
      c.moveTo(70, 80);
      c.lineTo(430, 80);
      c.lineTo(290, 270);
      c.lineTo(290, 430);
      c.lineTo(210, 430);
      c.lineTo(210, 270);
      c.closePath();
      c.stroke();
      c.strokeStyle = COLORS.tomato;
      c.beginPath();
      c.moveTo(480, 250);
      c.lineTo(610, 250);
      c.moveTo(570, 205);
      c.lineTo(612, 250);
      c.lineTo(570, 295);
      c.stroke();
      c.fillStyle = COLORS.ink;
      c.save();
      c.translate(width * 0.29, 0);
      lines(c, ['Magic', 'happens', 'here'], width, height, 96);
      c.restore();
    },
  },
  trial: {
    column: 2,
    row: 1,
    columns: 1,
    rows: 1,
    paint: label(['Free', 'trial'], 170, COLORS.tomato, '#d9a566'),
  },
  face: {
    column: 3,
    row: 1,
    columns: 1,
    rows: 1,
    paint: (c, width, height) => {
      fill(c, COLORS.ink, width, height);
      c.fillStyle = COLORS.mint;
      c.beginPath();
      c.arc(150, 190, 52, 0, Math.PI * 2);
      c.arc(width - 150, 190, 52, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = COLORS.mint;
      c.lineWidth = 30;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(width / 2, 270, 110, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
    },
  },
  rack: {
    column: 0,
    row: 2,
    columns: 1,
    rows: 2,
    paint: (c, width, height) => {
      fill(c, '#26343b', width, height);
      for (let row = 0; row < 7; row++) {
        const y = 250 + row * 108;
        c.fillStyle = '#3d505a';
        c.fillRect(40, y, width - 80, 78);
        for (let light = 0; light < 5; light++) {
          c.fillStyle = (row * 3 + light) % 4 === 0 ? COLORS.marigold : '#6fe3a5';
          c.fillRect(70 + light * 44, y + 26, 26, 26);
        }
      }
      c.fillStyle = '#ffffff';
      c.save();
      c.translate(0, -height * 0.38);
      lines(c, ['CDP'], width, height, 180);
      c.restore();
    },
  },
  silo: {
    column: 1,
    row: 2,
    columns: 2,
    rows: 1,
    paint: (c, width, height) => {
      fill(c, '#d8dfdf', width, height);
      c.fillStyle = COLORS.blue;
      lines(c, ['Data silo'], width / 2, height, 104);
      c.save();
      c.translate(width / 2, 0);
      lines(c, ['Data silo'], width / 2, height, 104);
      c.restore();
    },
  },
  envelope: {
    column: 3,
    row: 2,
    columns: 1,
    rows: 1,
    paint: (c, width, height) => {
      fill(c, '#ffffff', width, height);
      c.strokeStyle = '#b9c7c4';
      c.lineWidth = 22;
      c.lineJoin = 'round';
      c.strokeRect(11, 11, width - 22, height - 22);
      c.beginPath();
      c.moveTo(20, 30);
      c.lineTo(width / 2, height * 0.58);
      c.lineTo(width - 20, 30);
      c.stroke();
      c.fillStyle = COLORS.tomato;
      c.beginPath();
      c.arc(width - 90, 90, 80, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.font = `110px ${DISPLAY_FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('9', width - 90, 94);
    },
  },
  calendar: {
    column: 1,
    row: 3,
    columns: 0.5,
    rows: 0.5,
    zoom: 0.5,
    paint: (c, width, height) => {
      fill(c, '#ffffff', width, height);
      c.fillStyle = COLORS.tomato;
      c.fillRect(0, 0, width, 130);
      c.fillStyle = COLORS.ink;
      c.save();
      c.translate(0, 60);
      lines(c, ['+5 s'], width, height, 210);
      c.restore();
    },
  },
  counter: {
    column: 2,
    row: 3,
    columns: 1,
    rows: 1,
    paint: label(['Free', 'demo'], 150, '#ffffff', COLORS.blue),
  },
} satisfies Record<string, Print>;

export type PrintId = keyof typeof PRINTS;

export interface UvRect {
  u: number;
  v: number;
  width: number;
  height: number;
}

export function printRect(id: PrintId): UvRect {
  const { column, row, columns, rows }: Print = PRINTS[id];
  const inset = 2 / CELL;
  return {
    u: (column + inset) / COLUMNS,
    v: 1 - (row + rows - inset) / ROWS,
    width: (columns - inset * 2) / COLUMNS,
    height: (rows - inset * 2) / ROWS,
  };
}

/**
 * How a surface reflects light. Each finish owns a spot in the unpainted white cell in the bottom
 * right corner, so the colour stays white there and only roughness and metalness change.
 */
const FINISHES = {
  matte: { column: 17, row: 1, roughness: 0.9, metalness: 0 },
  satin: { column: 19, row: 1, roughness: 0.5, metalness: 0 },
  gloss: { column: 17, row: 3, roughness: 0.16, metalness: 0 },
  metal: { column: 19, row: 3, roughness: 0.26, metalness: 0.85 },
} as const;

export type Finish = keyof typeof FINISHES;

const FINISH_GRID = 20;

export function finishUv(finish: Finish) {
  const { column, row } = FINISHES[finish];
  return { u: column / FINISH_GRID, v: row / FINISH_GRID };
}

/** Prints that are screens or lit signs. */
const SCREENS: readonly PrintId[] = [
  'dashboard',
  'journey',
  'push',
  'face',
  'rack',
  'erp',
  'billboard',
  'onAir',
  'lamp',
];

export interface Atlas {
  map: Texture;
  /** Roughness in the green and metalness in the blue channel. */
  finish: Texture;
  glow: Texture;
}

function paintPrints(scale: number, background: string, ids: readonly PrintId[]) {
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS * CELL * scale;
  canvas.height = ROWS * CELL * scale;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('This browser cannot draw on a canvas');
  fill(c, background, canvas.width, canvas.height);
  c.scale(scale, scale);
  for (const id of ids) {
    const { column, row, columns, rows, zoom = 1, paint }: Print = PRINTS[id];
    const width = columns * CELL;
    const height = rows * CELL;
    c.save();
    c.translate(column * CELL, row * CELL);
    c.beginPath();
    c.rect(0, 0, width, height);
    c.clip();
    c.scale(zoom, zoom);
    paint(c, width / zoom, height / zoom);
    c.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createFinishTexture() {
  const data = new Uint8Array(FINISH_GRID * FINISH_GRID * 4);
  const paint = (column: number, row: number, roughness: number, metalness: number) =>
    data.set(
      [255, Math.round(roughness * 255), Math.round(metalness * 255), 255],
      (row * FINISH_GRID + column) * 4,
    );
  for (let row = 0; row < FINISH_GRID; row++) {
    for (let column = 0; column < FINISH_GRID; column++) paint(column, row, 0.45, 0);
  }
  for (const { column, row, roughness, metalness } of Object.values(FINISHES)) {
    for (const dx of [-1, 0]) {
      for (const dy of [-1, 0]) paint(column + dx, row + dy, roughness, metalness);
    }
  }
  const texture = new DataTexture(data, FINISH_GRID, FINISH_GRID);
  texture.needsUpdate = true;
  return texture;
}

export const createAtlas = (): Atlas => ({
  map: paintPrints(1, '#ffffff', Object.keys(PRINTS) as PrintId[]),
  finish: createFinishTexture(),
  glow: paintPrints(GLOW_SCALE, '#000000', SCREENS),
});
