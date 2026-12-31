import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Haptics } from '@core/services/haptics';
import { Icon } from '../icon/icon';
import { Spinner } from '../spinner/spinner';

const THRESHOLD = 64;
const MAX_PULL = 110;

/** Pull the page down at the top to refresh, like a phone app. */
@Component({
  selector: 'app-pull-to-refresh',
  imports: [Icon, Spinner],
  templateUrl: './pull-to-refresh.html',
  styleUrl: './pull-to-refresh.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(touchstart)': 'start($event)',
    '(touchmove)': 'move($event)',
    '(touchend)': 'end()',
    '(touchcancel)': 'end()',
    '[style.--pull.px]': 'pull()',
    '[style.--pull-n]': 'pull()',
    '[class.releasing]': '!pulling()',
  },
})
export class PullToRefresh {
  private readonly haptics = inject(Haptics);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly busy = input(false);
  readonly refresh = output<void>();

  protected readonly pull = signal(0);
  protected readonly pulling = signal(false);
  protected readonly ready = signal(false);

  private startY: number | undefined;

  constructor() {
    effect(() => {
      if (!this.busy() && !this.pulling()) this.pull.set(0);
    });
  }

  protected start(event: TouchEvent): void {
    this.startY = this.scrollTop() <= 0 ? event.touches[0].clientY : undefined;
  }

  protected move(event: TouchEvent): void {
    if (this.startY === undefined || this.busy()) return;
    const distance = event.touches[0].clientY - this.startY;
    if (distance <= 0 || this.scrollTop() > 0) {
      this.pulling.set(false);
      this.pull.set(0);
      return;
    }
    if (event.cancelable) event.preventDefault();
    this.pulling.set(true);
    const eased = Math.min(MAX_PULL, distance * 0.5);
    this.pull.set(eased);
    const ready = eased >= THRESHOLD;
    if (ready && !this.ready()) this.haptics.tap();
    this.ready.set(ready);
  }

  protected end(): void {
    if (this.startY === undefined) return;
    this.startY = undefined;
    const triggered = this.ready();
    this.pulling.set(false);
    this.ready.set(false);
    if (triggered) {
      this.pull.set(THRESHOLD * 0.75);
      this.refresh.emit();
    } else {
      this.pull.set(0);
    }
  }

  private scrollTop(): number {
    return this.host.nativeElement.ownerDocument.defaultView?.scrollY ?? 0;
  }
}
