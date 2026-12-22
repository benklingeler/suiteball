import { metres } from '../game/copy';
import { euros, type Report, shareText } from '../game/report';
import { byId } from './dom';
import { readBest, saveBest } from './storage';

const cell = (tag: 'th' | 'td', text: string) => {
  const element = document.createElement(tag);
  element.textContent = text;
  if (element instanceof HTMLTableCellElement && tag === 'th') element.scope = 'row';
  return element;
};

export function fillEndScreen(report: Report) {
  byId('verdict').textContent = report.verdict;
  byId('comment').textContent = report.comment;
  byId('stamp').textContent = report.stamp;
  byId('lines').replaceChildren(
    ...report.lines.map(({ label, quantity, cost }, index) => {
      const row = document.createElement('tr');
      row.style.setProperty('--row', String(index));
      row.append(cell('th', label), cell('td', String(quantity)), cell('td', euros(cost)));
      return row;
    }),
  );
  byId('total-quantity').textContent = String(report.tools);
  byId('total-cost').textContent = euros(report.cost);

  const previous = readBest();
  const size = `Ball size ${metres(report.radius)}.`;
  const isRecord = saveBest(report);
  byId('record').textContent = isRecord
    ? `${size} Your most expensive stack so far.`
    : previous
      ? `${size} Your record is ${euros(previous.cost)}.`
      : size;
}

export async function share(report: Report, button: HTMLElement) {
  const text = shareText(report);
  const isPhone = matchMedia('(pointer: coarse)').matches;
  try {
    if (isPhone && navigator.share) {
      await navigator.share({ title: 'Stack Overload', text, url: location.href });
      return;
    }
    await navigator.clipboard.writeText(`${text} ${location.href}`);
    flash(button, 'Copied');
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    flash(button, 'Copying is blocked');
  }
}

function flash(button: HTMLElement, text: string) {
  button.textContent = text;
  window.setTimeout(() => {
    button.textContent = 'Share result';
  }, 2000);
}
