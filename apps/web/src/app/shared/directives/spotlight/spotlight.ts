import { Directive } from '@angular/core';

/**
 * A soft glow that follows the pointer over a surface. It only sets two CSS variables and a class;
 * the look is `.spot` in the design language, so every surface glows the same way.
 */
@Directive({
  selector: '[appSpotlight]',
  host: {
    class: 'spot',
    '(pointerenter)': 'light($event)',
    '(pointermove)': 'light($event)',
    '(pointerleave)': 'off($event)',
    '(pointercancel)': 'off($event)',
  },
})
export class Spotlight {
  private lit = false;

  protected light(event: PointerEvent): void {
    const host = event.currentTarget as HTMLElement;
    const rect = host.getBoundingClientRect();
    host.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    host.style.setProperty('--my', `${event.clientY - rect.top}px`);
    if (!this.lit) {
      this.lit = true;
      host.classList.add('lit');
    }
  }

  protected off(event: Event): void {
    this.lit = false;
    (event.currentTarget as HTMLElement).classList.remove('lit');
  }
}
