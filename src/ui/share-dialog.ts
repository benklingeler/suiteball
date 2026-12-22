import { type Report, shareText } from '../game/report';
import { byId } from './dom';
import { createShareImage } from './share-image';

const FILE_NAME = 'suiteball.png';
const FLASH_MS = 2000;

/** Shows the picture of a round and offers whatever this device can do with it. */
export class ShareDialog {
  private readonly picture = byId<HTMLImageElement>('share-picture');
  private readonly status = byId('share-status');
  private readonly buttons = {
    send: byId<HTMLButtonElement>('share-send'),
    copy: byId<HTMLButtonElement>('share-copy'),
    save: byId<HTMLButtonElement>('share-save'),
    text: byId<HTMLButtonElement>('share-text'),
  };
  private readonly labels = new Map<HTMLElement, string>();
  private file: File | null = null;
  private address = '';
  private text = '';
  /** Increased with every picture, so a slow old one never replaces a new one. */
  private request = 0;

  constructor() {
    const { send, copy, save, text } = this.buttons;
    for (const button of [send, copy, save, text]) {
      this.labels.set(button, button.textContent ?? '');
    }
    send.addEventListener('click', () => void this.send());
    copy.addEventListener('click', () => void this.copyPicture());
    save.addEventListener('click', () => this.save());
    text.addEventListener('click', () => void this.copyText());
  }

  async open(report: Report, scene: CanvasImageSource) {
    const request = ++this.request;
    this.text = `${shareText(report)} ${location.href}`;
    this.discard();
    this.offer();
    this.status.textContent = 'Drawing your picture';
    try {
      const blob = await createShareImage(report, scene);
      if (request !== this.request) return;
      this.file = new File([blob], FILE_NAME, { type: blob.type });
      this.address = URL.createObjectURL(blob);
      this.picture.src = this.address;
      this.picture.alt = shareText(report);
      this.picture.hidden = false;
      this.status.textContent = '';
    } catch (error) {
      if (request !== this.request) return;
      console.error(error);
      this.status.textContent = 'The picture could not be drawn. You can still copy the text.';
    }
    this.offer();
    this.focus();
  }

  close() {
    this.request++;
    this.discard();
  }

  private discard() {
    if (this.address) URL.revokeObjectURL(this.address);
    this.address = '';
    this.file = null;
    this.picture.hidden = true;
    this.picture.removeAttribute('src');
  }

  private offer() {
    const { send, copy, save } = this.buttons;
    const isTouch = matchMedia('(pointer: coarse)').matches;
    const canSend = isTouch && this.file !== null && canShare(this.file);
    send.hidden = !canSend;
    copy.hidden = this.file === null || canSend || !('ClipboardItem' in window);
    save.hidden = this.file === null;
    save.className = copy.hidden && send.hidden ? 'primary' : 'secondary';
  }

  private focus() {
    const first = Object.values(this.buttons).find((button) => !button.hidden);
    first?.focus({ preventScroll: true });
  }

  private async send() {
    if (!this.file) return;
    try {
      await navigator.share({ files: [this.file], text: this.text });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.flash(this.buttons.send, 'Sharing is blocked');
    }
  }

  private async copyPicture() {
    if (!this.file) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ [this.file.type]: this.file })]);
      this.flash(this.buttons.copy, 'Copied');
    } catch {
      this.flash(this.buttons.copy, 'Copying is blocked');
    }
  }

  private save() {
    const link = document.createElement('a');
    link.href = this.address;
    link.download = FILE_NAME;
    link.click();
    this.flash(this.buttons.save, 'Saved');
  }

  private async copyText() {
    try {
      await navigator.clipboard.writeText(this.text);
      this.flash(this.buttons.text, 'Copied');
    } catch {
      this.flash(this.buttons.text, 'Copying is blocked');
    }
  }

  private flash(button: HTMLElement, text: string) {
    button.textContent = text;
    window.setTimeout(() => {
      button.textContent = this.labels.get(button) ?? '';
    }, FLASH_MS);
  }
}

const canShare = (file: File) => navigator.canShare?.({ files: [file] }) ?? false;
