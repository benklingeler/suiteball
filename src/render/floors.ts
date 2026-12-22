import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace } from 'three';
import { createRng, type Rng } from '../game/rng';

/** A seamless floor pattern and the size in metres after which it repeats. */
export interface Pattern {
  texture: CanvasTexture;
  size: number;
  roughness: number;
}

const color = new Color();

/** The same colour, a little lighter or darker. */
const tint = (hex: string, amount: number) =>
  `#${color.set(hex).offsetHSL(0, 0, amount).getHexString()}`;

function pattern(
  pixels: number,
  size: number,
  roughness: number,
  paint: (c: CanvasRenderingContext2D, rng: Rng) => void,
): Pattern {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = pixels;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  paint(c, createRng(pixels + size * 10));
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, size, roughness };
}

/** Carpet tiles, woven in alternating directions. */
export const carpet = (light: string, dark: string) =>
  pattern(1024, 8, 0.95, (c, rng) => {
    const tile = 128;
    for (let row = 0; row < 8; row++) {
      for (let column = 0; column < 8; column++) {
        const isLight = (row + column) % 2 === 0;
        const base = tint(isLight ? light : dark, (rng() - 0.5) * 0.024);
        const x = column * tile;
        const y = row * tile;
        c.fillStyle = base;
        c.fillRect(x, y, tile, tile);
        for (let thread = 0; thread < 260; thread++) {
          c.fillStyle = tint(base, rng() < 0.5 ? 0.03 : -0.03);
          const along = rng() * (tile - 14);
          const across = Math.floor(rng() * 42) * 3;
          if (isLight) c.fillRect(x + along, y + across, 14, 2);
          else c.fillRect(x + across, y + along, 2, 14);
        }
        c.fillStyle = tint(dark, -0.05);
        c.fillRect(x, y, tile, 2);
        c.fillRect(x, y, 2, tile);
      }
    }
  });

/** Floorboards with staggered joints. */
export const boards = (base: string) =>
  pattern(1024, 4, 0.5, (c, rng) => {
    const width = 128;
    const length = 512;
    for (let column = 0; column < 8; column++) {
      const shift = ((column * 3) % 8) * 64;
      for (let part = -1; part < 2; part++) {
        const shade = tint(base, (rng() - 0.5) * 0.09);
        const x = column * width;
        const y = part * length + shift;
        // The first board is drawn again at the other end, so the pattern repeats without a seam.
        for (const top of [y, y + 1024]) {
          c.fillStyle = shade;
          c.fillRect(x, top, width, length);
          c.fillStyle = tint(shade, -0.035);
          for (let line = 1; line < 6; line++) {
            c.fillRect(x + line * 21 + ((part + 2) % 3) * 3, top + 20, 2, length - 40);
          }
          c.fillStyle = tint(base, -0.2);
          c.fillRect(x, top, width, 3);
          c.fillRect(x, top, 3, length);
        }
      }
    }
  });

/** Polished tiles with grout. */
export const tiles = (light: string, dark: string, grout: string, size: number) =>
  pattern(512, size * 4, 0.22, (c, rng) => {
    const tile = 128;
    c.fillStyle = grout;
    c.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 4; row++) {
      for (let column = 0; column < 4; column++) {
        c.fillStyle = tint((row + column) % 2 === 0 ? light : dark, (rng() - 0.5) * 0.02);
        c.fillRect(column * tile + 3, row * tile + 3, tile - 6, tile - 6);
      }
    }
  });

/** Raised panels with air holes. */
export const panels = (light: string, dark: string) =>
  pattern(512, 2.4, 0.4, (c) => {
    c.fillStyle = tint(dark, -0.1);
    c.fillRect(0, 0, 512, 512);
    for (let index = 0; index < 4; index++) {
      const x = (index % 2) * 256;
      const y = Math.floor(index / 2) * 256;
      const hasHoles = index === 0 || index === 3;
      c.fillStyle = hasHoles ? dark : light;
      c.fillRect(x + 4, y + 4, 248, 248);
      c.fillStyle = tint(dark, -0.09);
      if (!hasHoles) continue;
      for (let hole = 0; hole < 36; hole++) {
        c.beginPath();
        c.arc(x + 48 + (hole % 6) * 32, y + 48 + Math.floor(hole / 6) * 32, 7, 0, Math.PI * 2);
        c.fill();
      }
    }
  });

/** Trade fair carpet with scattered shapes. */
export const confettiCarpet = (base: string, shapes: readonly string[]) =>
  pattern(1024, 6, 0.95, (c, rng) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 1024, 1024);
    for (let cell = 0; cell < 64; cell++) {
      const x = (cell % 8) * 128 + 34 + rng() * 60;
      const y = Math.floor(cell / 8) * 128 + 34 + rng() * 60;
      c.save();
      c.translate(x, y);
      c.rotate(rng() * Math.PI * 2);
      c.fillStyle = shapes[cell % shapes.length] ?? base;
      c.beginPath();
      if (cell % 3 === 0) c.arc(0, 0, 13, 0, Math.PI * 2);
      else if (cell % 3 === 1) c.roundRect(-22, -6, 44, 12, 6);
      else {
        c.moveTo(0, -16);
        c.lineTo(15, 12);
        c.lineTo(-15, 12);
      }
      c.fill();
      c.restore();
    }
  });

/** Expensive zigzag parquet for the boss. */
export const herringbone = (base: string) =>
  pattern(1024, 3.2, 0.3, (c, rng) => {
    const width = 64;
    const length = 256;
    c.fillStyle = tint(base, -0.12);
    c.fillRect(0, 0, 1024, 1024);
    const plank = (x: number, y: number, w: number, h: number, shade: string) => {
      c.fillStyle = shade;
      for (const dx of [-1024, 0, 1024]) {
        for (const dy of [-1024, 0, 1024]) c.fillRect(x + dx + 2, y + dy + 2, w - 4, h - 4);
      }
    };
    for (let step = 0; step < 16; step++) {
      for (let repeat = 0; repeat < 2; repeat++) {
        const x = (step * width + repeat * length * 2) % 1024;
        const y = step * width;
        plank(x, y, length, width, tint(base, (rng() - 0.5) * 0.07 + 0.02));
        plank(x - width, y, width, length, tint(base, (rng() - 0.5) * 0.07 - 0.02));
      }
    }
  });
