import { Directive } from '@angular/core';

const MAX_DEGREES = 8;

/**
 * A surface that leans toward the pointer, a 3D card for the price of two CSS variables. Touch is
 * ignored, and the lean is a transition, so moving away mid-tilt turns around smoothly.
 */
@Directive({
  selector: '[appTilt]',
  host: {
    class: 'tilt',
    '(pointermove)': 'lean($event)',
    '(pointerleave)': 'rest($event)',
  },
})
export class Tilt {
  protected lean(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    const host = event.currentTarget as HTMLElement;
    const rect = host.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    host.style.setProperty('--rx', `${(-y * 2 * MAX_DEGREES).toFixed(2)}deg`);
    host.style.setProperty('--ry', `${(x * 2 * MAX_DEGREES).toFixed(2)}deg`);
  }

  protected rest(event: Event): void {
    const host = event.currentTarget as HTMLElement;
    host.style.removeProperty('--rx');
    host.style.removeProperty('--ry');
  }
}
