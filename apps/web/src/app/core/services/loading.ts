import { computed, Injectable, signal } from '@angular/core';

/** Counts what is in flight (requests and page changes) so the top bar can show it. */
@Injectable({ providedIn: 'root' })
export class Loading {
  private readonly active = signal(0);
  readonly busy = computed(() => this.active() > 0);

  begin(): void {
    this.active.update((count) => count + 1);
  }

  end(): void {
    this.active.update((count) => Math.max(0, count - 1));
  }
}
