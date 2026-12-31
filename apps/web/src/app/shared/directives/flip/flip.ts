import { afterEveryRender, Directive, ElementRef, inject } from '@angular/core';

const DURATION_MS = 400;
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

function currentOffset(element: HTMLElement): { x: number; y: number } {
  const match = /^matrix\(([^)]+)\)$/.exec(getComputedStyle(element).transform);
  if (!match) return { x: 0, y: 0 };
  const values = match[1].split(',').map(Number);
  return { x: values[4] ?? 0, y: values[5] ?? 0 };
}

/**
 * Animated sorting. Put it on a list and give each row `data-flip="<id>"`: when the order changes,
 * every row slides from where it was to where it is now. A change that arrives mid-slide starts
 * from where the row is on screen, so rows never jump.
 */
@Directive({ selector: '[appFlip]' })
export class Flip {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private positions = new Map<string, { x: number; y: number }>();

  constructor() {
    afterEveryRender(() => this.play());
  }

  private play(): void {
    const next = new Map<string, { x: number; y: number }>();
    const rows = this.host.querySelectorAll<HTMLElement>('[data-flip]');
    for (const row of Array.from(rows)) {
      const key = row.dataset['flip'] ?? '';
      const now = { x: row.offsetLeft, y: row.offsetTop };
      next.set(key, now);
      const before = this.positions.get(key);
      if (!before || (before.x === now.x && before.y === now.y)) continue;
      if (typeof row.animate !== 'function') continue;
      const running = row.getAnimations();
      const carried = running.length ? currentOffset(row) : { x: 0, y: 0 };
      running.forEach((animation) => animation.cancel());
      row.animate(
        [
          {
            transform: `translate(${before.x - now.x + carried.x}px, ${before.y - now.y + carried.y}px)`,
          },
          { transform: 'translate(0, 0)' },
        ],
        { duration: DURATION_MS, easing: EASING },
      );
    }
    this.positions = next;
  }
}
