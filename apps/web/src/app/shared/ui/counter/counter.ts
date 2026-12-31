import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

interface Glyph {
  /** Counted from the right, so a digit keeps its place (and its animation) when the length changes. */
  id: number;
  char: string;
  digit: number | null;
}

/**
 * A number whose digits roll to their new value. Each digit is a strip of 0 to 9 moved by a
 * transition, so a value that changes again mid-roll simply turns around.
 */
@Component({
  selector: 'app-counter',
  templateUrl: './counter.html',
  styleUrl: './counter.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'text', '[attr.aria-label]': 'text()' },
})
export class Counter {
  /** What to show, already formatted: "1,299.00". */
  readonly value = input.required<string | number>();

  protected readonly digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  protected readonly text = computed(() => String(this.value()));
  protected readonly glyphs = computed<Glyph[]>(() => {
    const chars = [...this.text()];
    return chars.map((char, index) => ({
      id: chars.length - index,
      char,
      digit: /^\d$/.test(char) ? Number(char) : null,
    }));
  });
}
