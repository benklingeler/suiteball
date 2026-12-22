import { metres } from '../game/copy';
import { euros, type Report } from '../game/report';
import { DISPLAY_FONT } from '../render/atlas';

export const SHARE_WIDTH = 1080;
export const SHARE_HEIGHT = 1350;

const INK = '#14302a';
const PAPER = '#ffffff';
const MUTED = '#4d655f';
const LINE = '#d5dedb';
const TOMATO = '#c9301f';
const TEXT_FONT = '"Familjen Grotesk Variable", system-ui, sans-serif';

const SHEET = { x: 70, y: 690, width: SHARE_WIDTH - 140, height: 566, padding: 48 } as const;
const TOOTH = 28;
const FOOTER = 74;
/** More lines than this would not fit on the sheet, so the cheapest ones are added up. */
const MOST_LINES = 4;

let logo: Promise<HTMLImageElement> | null = null;

/** The picture needs it at once, so it is loaded when the round ends. */
export function loadLogo() {
  logo ??= (async () => {
    const image = new Image();
    image.src = './logo.svg';
    await image.decode();
    return image;
  })();
  logo.catch(() => {
    logo = null;
  });
  return logo;
}

/** The most expensive categories, with everything else in one line. */
export function shortenLines({ lines }: Pick<Report, 'lines'>, most = MOST_LINES) {
  if (lines.length <= most) return lines;
  const rest = lines.slice(most - 1);
  return [
    ...lines.slice(0, most - 1),
    {
      label: 'Everything else',
      quantity: rest.reduce((sum, { quantity }) => sum + quantity, 0),
      cost: rest.reduce((sum, { cost }) => sum + cost, 0),
    },
  ];
}

/** Draws the finished ball, the logo and the invoice as one picture. */
export async function createShareImage(report: Report, scene: CanvasImageSource): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_WIDTH;
  canvas.height = SHARE_HEIGHT;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('This browser cannot draw on a canvas');
  c.drawImage(scene, 0, 0, SHARE_WIDTH, SHARE_HEIGHT);
  const image = await loadLogo();
  const width = 270;
  c.drawImage(image, 40, 32, width, (width * image.naturalHeight) / image.naturalWidth);
  drawInvoice(c, report);
  drawFooter(c);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The picture could not be saved'));
    }, 'image/png');
  });
}

/** Straight at the top and torn off at the bottom, like the invoice in the game. */
function tracePaper(c: CanvasRenderingContext2D) {
  const { x, y, width, height } = SHEET;
  const teeth = Math.round(width / TOOTH);
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + width, y);
  for (let tooth = 0; tooth < teeth; tooth++) {
    const right = x + width - (tooth * width) / teeth;
    c.lineTo(right, y + height - TOOTH / 2);
    c.lineTo(right - width / teeth / 2, y + height);
  }
  c.lineTo(x, y + height - TOOTH / 2);
  c.closePath();
}

function drawInvoice(c: CanvasRenderingContext2D, report: Report) {
  const { x, y, width, height, padding } = SHEET;
  const left = x + padding;
  const right = x + width - padding;
  c.save();
  c.fillStyle = 'rgb(20 48 42 / 0.28)';
  c.translate(0, 14);
  tracePaper(c);
  c.fill();
  c.translate(0, -14);
  c.fillStyle = PAPER;
  tracePaper(c);
  c.fill();

  c.textBaseline = 'alphabetic';
  c.fillStyle = INK;
  fitText(c, report.verdict, 76, width - padding * 2);
  c.fillText(report.verdict, left, y + 96);

  const rowHeight = 53;
  let baseline = y + 166;
  for (const { label, quantity, cost } of shortenLines(report)) {
    c.fillStyle = LINE;
    c.fillRect(left, baseline - 38, right - left, 2);
    c.font = `500 32px ${TEXT_FONT}`;
    row(c, label, String(quantity), euros(cost), left, right, baseline);
    baseline += rowHeight;
  }
  c.fillStyle = INK;
  c.fillRect(left, baseline - 38, right - left, 5);
  c.font = `700 40px ${TEXT_FONT}`;
  row(c, 'Due every year', String(report.tools), euros(report.cost), left, right, baseline + 12);

  c.fillStyle = MUTED;
  c.font = `500 30px ${TEXT_FONT}`;
  c.fillText(`Ball size ${metres(report.radius)}`, left, y + height - 58);
  drawStamp(c, report.stamp, right, y + height - 68);
  c.restore();
}

function row(
  c: CanvasRenderingContext2D,
  label: string,
  quantity: string,
  cost: string,
  left: number,
  right: number,
  baseline: number,
) {
  c.fillStyle = INK;
  c.fillText(label, left, baseline);
  c.textAlign = 'right';
  c.fillText(cost, right, baseline);
  c.fillStyle = MUTED;
  c.fillText(quantity, right - 250, baseline);
  c.textAlign = 'left';
}

function drawStamp(c: CanvasRenderingContext2D, text: string, right: number, middle: number) {
  c.save();
  c.font = `38px ${DISPLAY_FONT}`;
  const width = c.measureText(text).width + 48;
  c.translate(right - width / 2, middle);
  c.rotate(-0.07);
  c.fillStyle = PAPER;
  c.strokeStyle = TOMATO;
  c.lineWidth = 7;
  c.beginPath();
  c.roundRect(-width / 2, -36, width, 72, 14);
  c.fill();
  c.stroke();
  c.fillStyle = TOMATO;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 0, 2);
  c.restore();
}

function drawFooter(c: CanvasRenderingContext2D) {
  c.fillStyle = INK;
  c.fillRect(0, SHARE_HEIGHT - FOOTER, SHARE_WIDTH, FOOTER);
  c.fillStyle = PAPER;
  c.font = `36px ${DISPLAY_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('Play it at suiteball.xyz', SHARE_WIDTH / 2, SHARE_HEIGHT - FOOTER / 2 + 2);
}

function fitText(c: CanvasRenderingContext2D, text: string, largest: number, width: number) {
  let size = largest;
  do {
    c.font = `${size}px ${DISPLAY_FONT}`;
    size -= 2;
  } while (c.measureText(text).width > width && size > 20);
}
