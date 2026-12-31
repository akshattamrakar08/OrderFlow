import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { Haptics } from '@core/services/haptics';
import { Button } from '../button/button';
import { Icon } from '../icon/icon';

const CLOSE_MS = 260;
const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 0.6;

/** A bottom sheet on phones (drag it down to dismiss) and a centred dialog on wide screens. */
@Component({
  selector: 'app-sheet',
  imports: [Button, Icon],
  templateUrl: './sheet.html',
  styleUrl: './sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sheet {
  private readonly haptics = inject(Haptics);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly open = model(false);
  readonly heading = input('');

  private closeTimer: ReturnType<typeof setTimeout> | undefined;
  private dragStart: { y: number; time: number } | undefined;

  constructor() {
    effect(() => {
      const element = this.dialog().nativeElement;
      if (this.open()) this.show(element);
      else this.hide(element);
    });
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.open.set(false);
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.open.set(false);
  }

  protected dragDown(event: PointerEvent): void {
    this.dragStart = { y: event.clientY, time: event.timeStamp };
    try {
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    } catch {
      // the pointer already ended; the drag still works without capture
    }
    this.dialog().nativeElement.classList.add('dragging');
  }

  protected dragMove(event: PointerEvent): void {
    if (!this.dragStart) return;
    const distance = Math.max(0, event.clientY - this.dragStart.y);
    this.dialog().nativeElement.style.setProperty('--drag', `${distance}px`);
  }

  protected dragUp(event: PointerEvent): void {
    if (!this.dragStart) return;
    const element = this.dialog().nativeElement;
    const distance = Math.max(0, event.clientY - this.dragStart.y);
    const velocity = distance / Math.max(1, event.timeStamp - this.dragStart.time);
    this.dragStart = undefined;
    element.classList.remove('dragging');
    if (distance > DISMISS_DISTANCE || velocity > DISMISS_VELOCITY) {
      this.haptics.tap();
      this.open.set(false);
    } else {
      element.style.setProperty('--drag', '0px');
    }
  }

  private show(element: HTMLDialogElement): void {
    clearTimeout(this.closeTimer);
    element.classList.remove('closing');
    element.style.setProperty('--drag', '0px');
    if (!element.open) element.showModal();
  }

  private hide(element: HTMLDialogElement): void {
    if (!element.open) return;
    element.classList.add('closing');
    this.closeTimer = setTimeout(() => element.close(), CLOSE_MS);
  }
}
