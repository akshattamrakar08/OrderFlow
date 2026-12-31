import { computed, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { messageOf } from './api-error';

export interface Page<T> {
  items: T[];
  total: number;
}

/**
 * The state every list screen needs: the first page, pull to refresh, "load more", and the error
 * to show when the first load fails. A screen creates one and reads its signals.
 */
export class PagedList<T> {
  readonly items = signal<T[]>([]);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly loadingMore = signal(false);
  readonly loadError = signal('');
  readonly hasMore = computed(() => this.items().length < this.total());

  constructor(
    private readonly fetch: (limit: number, offset: number) => Observable<Page<T>>,
    private readonly fail: (message: string) => void,
    private readonly size: number,
  ) {}

  load(): void {
    this.fetch(this.size, 0).subscribe({
      next: (page) => {
        this.items.set(page.items);
        this.total.set(page.total);
        this.loadError.set('');
        this.done();
      },
      error: (error: unknown) => {
        this.loadError.set(messageOf(error));
        this.done();
      },
    });
  }

  reload(): void {
    this.refreshing.set(true);
    this.load();
  }

  more(): void {
    if (this.loadingMore()) return;
    this.loadingMore.set(true);
    this.fetch(this.size, this.items().length).subscribe({
      next: (page) => {
        this.items.update((list) => [...list, ...page.items]);
        this.total.set(page.total);
        this.loadingMore.set(false);
      },
      error: (error: unknown) => {
        this.loadingMore.set(false);
        this.fail(messageOf(error));
      },
    });
  }

  /** After a delete that already succeeded on the server. */
  drop(match: (item: T) => boolean): void {
    this.items.update((list) => list.filter((item) => !match(item)));
    this.total.update((count) => Math.max(0, count - 1));
  }

  private done(): void {
    this.loading.set(false);
    this.refreshing.set(false);
  }
}
