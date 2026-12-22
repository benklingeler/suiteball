import { CanvasTexture, DataTexture, SRGBColorSpace, type Texture } from 'three';
import { COLORS } from './palette';

/**
 * All props share one material, so everything printed on them lives in one texture.
 * Unprinted surfaces point at the white corner and take their colour from the vertices.
 */
const SIZE = 2048;
const CELL = SIZE / 4;
const GLOW_SIZE = SIZE / 2;

type Painter = (c: CanvasRenderingContext2D, width: number, height: number) => void;

interface Print {
  column: number;
  row: number;
  columns: number;
  rows: number;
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

const PRINTS = {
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
    columns: 1,
    rows: 1,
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
  const print = PRINTS[id];
  const inset = 2 / SIZE;
  return {
    u: print.column / 4 + inset,
    v: 1 - (print.row + print.rows) / 4 + inset,
    width: print.columns / 4 - inset * 2,
    height: print.rows / 4 - inset * 2,
  };
}

/**
 * How a surface reflects light. Each finish owns a spot in the unpainted white cell in the bottom
 * right corner, so the colour stays white there and only roughness and metalness change.
 */
const FINISHES = {
  matte: { column: 13, row: 1, roughness: 0.9, metalness: 0 },
  satin: { column: 15, row: 1, roughness: 0.5, metalness: 0 },
  gloss: { column: 13, row: 3, roughness: 0.16, metalness: 0 },
  metal: { column: 15, row: 3, roughness: 0.26, metalness: 0.85 },
} as const;

export type Finish = keyof typeof FINISHES;

const FINISH_GRID = 16;

export function finishUv(finish: Finish) {
  const { column, row } = FINISHES[finish];
  return { u: column / FINISH_GRID, v: row / FINISH_GRID };
}

/** Prints that are screens or lit signs. */
const SCREENS: readonly PrintId[] = ['dashboard', 'face', 'rack', 'erp', 'billboard'];

export interface Atlas {
  map: Texture;
  /** Roughness in the green and metalness in the blue channel. */
  finish: Texture;
  glow: Texture;
}

function paintPrints(size: number, background: string, ids: readonly PrintId[]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('This browser cannot draw on a canvas');
  fill(c, background, size, size);
  c.scale(size / SIZE, size / SIZE);
  for (const id of ids) {
    const print = PRINTS[id];
    const width = print.columns * CELL;
    const height = print.rows * CELL;
    c.save();
    c.translate(print.column * CELL, print.row * CELL);
    c.beginPath();
    c.rect(0, 0, width, height);
    c.clip();
    print.paint(c, width, height);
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
  map: paintPrints(SIZE, '#ffffff', Object.keys(PRINTS) as PrintId[]),
  finish: createFinishTexture(),
  glow: paintPrints(GLOW_SIZE, '#000000', SCREENS),
});
