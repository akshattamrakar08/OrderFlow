import { DestroyRef, Directive, ElementRef, inject, input, output } from '@angular/core';
import { Haptics } from '@core/services/haptics';

const LOCK_DISTANCE = 8;

/**
 * Drag a row to the left to uncover the actions behind it. Only on touch screens;
 * with a mouse the rows show their actions as buttons instead.
 */
@Directive({
  selector: '[appSwipeRow]',
  host: {
    '[style.touch-action]': '"pan-y"',
    '[style.transform]': 'transform',
    '[class.settling]': 'settling',
    class: 'swipe-row',
    '(pointerdown)': 'down($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'up($event)',
    '(pointercancel)': 'up($event)',
  },
})
export class SwipeRow {
  private readonly haptics = inject(Haptics);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly actionsWidth = input(168);
  readonly opened = output<boolean>();

  constructor() {
    const element = this.host.nativeElement;
    const guard = (event: MouseEvent) => this.guardClick(event);
    element.addEventListener('click', guard, true);
    inject(DestroyRef).onDestroy(() => element.removeEventListener('click', guard, true));
  }

  protected transform = '';
  protected settling = true;

  private startX: number | undefined;
  private startOffset = 0;
  private offset = 0;
  private dragged = false;
  private isOpen = false;

  close(): void {
    this.snap(false);
  }

  protected down(event: PointerEvent): void {
    if (this.mouseLike(event)) return;
    this.startX = event.clientX;
    this.startOffset = this.isOpen ? -this.actionsWidth() : 0;
    this.dragged = false;
    this.settling = false;
  }

  protected move(event: PointerEvent): void {
    if (this.startX === undefined) return;
    const dx = event.clientX - this.startX;
    if (!this.dragged && Math.abs(dx) < LOCK_DISTANCE) return;
    if (!this.dragged) this.capture(event.pointerId);
    this.dragged = true;
    const width = this.actionsWidth();
    let next = this.startOffset + dx;
    if (next > 0) next *= 0.25;
    if (next < -width) next = -width + (next + width) * 0.25;
    this.offset = next;
    this.transform = `translateX(${next}px)`;
  }

  protected up(event: PointerEvent): void {
    if (this.startX === undefined) return;
    this.startX = undefined;
    this.settling = true;
    if (!this.dragged) return;
    const width = this.actionsWidth();
    const delta = this.offset - this.startOffset;
    const open = this.isOpen ? delta < width / 3 : this.offset < -width / 2;
    this.snap(open);
  }

  /** Runs before the row's own click handlers, so a drag or closing the row is never a tap. */
  private guardClick(event: MouseEvent): void {
    if (this.dragged) {
      this.dragged = false;
    } else if (this.isOpen) {
      this.snap(false);
    } else {
      return;
    }
    event.stopImmediatePropagation();
    event.preventDefault();
  }

  private snap(open: boolean): void {
    this.settling = true;
    this.offset = open ? -this.actionsWidth() : 0;
    this.transform = open ? `translateX(${this.offset}px)` : '';
    if (open !== this.isOpen) {
      this.isOpen = open;
      this.haptics.tap();
      this.opened.emit(open);
    }
  }

  private capture(pointerId: number): void {
    try {
      this.host.nativeElement.setPointerCapture?.(pointerId);
    } catch {
      // the pointer already ended; the drag still works without capture
    }
  }

  private mouseLike(event: PointerEvent): boolean {
    return event.pointerType === 'mouse';
  }
}
