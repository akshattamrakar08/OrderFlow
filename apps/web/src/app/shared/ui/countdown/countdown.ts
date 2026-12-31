import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Counter } from '../counter/counter';

const TICK_MS = 1_000;
const WARN_SECONDS = 60;

/**
 * Time left until a moment, as m:ss, counting down every second. The digits roll (the counter),
 * it turns red for the last minute, and it says `elapsed` once, when it reaches zero.
 */
@Component({
  selector: 'app-countdown',
  imports: [Counter],
  template: `<app-counter [value]="text()" />`,
  styleUrl: './countdown.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'timer',
    '[class.warn]': 'seconds() <= warnSeconds && seconds() > 0',
    '[class.done]': 'seconds() === 0',
  },
})
export class Countdown {
  /** The moment to count down to, as an ISO date. */
  readonly until = input.required<string>();
  readonly elapsed = output<void>();

  protected readonly warnSeconds = WARN_SECONDS;
  private readonly now = signal(Date.now());
  private told = false;

  protected readonly seconds = computed(() =>
    Math.max(0, Math.ceil((new Date(this.until()).getTime() - this.now()) / 1_000)),
  );
  protected readonly text = computed(() => {
    const left = this.seconds();
    return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    effect(() => {
      if (this.seconds() === 0 && !this.told) {
        this.told = true;
        this.elapsed.emit();
      }
    });
  }
}
