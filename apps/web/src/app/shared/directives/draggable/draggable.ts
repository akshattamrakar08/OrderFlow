import { Directive, ElementRef, inject, input, output } from '@angular/core';

function currentTranslate(element: HTMLElement): { x: number; y: number } {
  const [x = '0', y = '0'] = getComputedStyle(element).translate.split(' ');
  return { x: parseFloat(x) || 0, y: parseFloat(y) || 0 };
}

/**
 * Drag a row and drop it on a target. Let go over the target and it reports `dropped`; let go
 * anywhere else and it springs back. Grabbing it again while it is still springing back picks it
 * up from where it is, because the return is a transition and not a jump.
 */
@Directive({
  selector: '[appDraggable]',
  host: { '(pointerdown)': 'grab($event)', style: 'touch-action: none; cursor: grab' },
})
export class Draggable {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** CSS selector of the place to drop on. */
  readonly dropOn = input.required<string>();
  readonly dropped = output<void>();

  private start = { x: 0, y: 0 };
  private origin = { x: 0, y: 0 };

  protected grab(event: PointerEvent): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    this.origin = currentTranslate(this.element);
    this.start = { x: event.clientX, y: event.clientY };
    this.element.style.transition = 'none';
    this.element.setPointerCapture?.(event.pointerId);
    document.body.classList.add('dragging');
    const move = (next: PointerEvent) => this.move(next);
    const release = (next: PointerEvent) => {
      this.element.removeEventListener('pointermove', move);
      this.element.removeEventListener('pointerup', release);
      this.element.removeEventListener('pointercancel', release);
      this.drop(next);
    };
    this.element.addEventListener('pointermove', move);
    this.element.addEventListener('pointerup', release);
    this.element.addEventListener('pointercancel', release);
  }

  private move(event: PointerEvent): void {
    const x = this.origin.x + event.clientX - this.start.x;
    const y = this.origin.y + event.clientY - this.start.y;
    this.element.style.translate = `${x}px ${y}px`;
    this.zone()?.classList.toggle('hot', this.over(event));
  }

  private drop(event: PointerEvent): void {
    document.body.classList.remove('dragging');
    const zone = this.zone();
    zone?.classList.remove('hot');
    if (this.over(event)) {
      this.dropped.emit();
      return;
    }
    this.element.style.transition = 'translate var(--dur-3) var(--spring)';
    this.element.style.translate = '';
  }

  private zone(): HTMLElement | null {
    return document.querySelector<HTMLElement>(this.dropOn());
  }

  private over(event: PointerEvent): boolean {
    const rect = this.zone()?.getBoundingClientRect();
    return (
      !!rect &&
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  }
}
