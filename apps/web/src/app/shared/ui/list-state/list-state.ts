import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Button } from '../button/button';
import { Skeleton } from '../skeleton/skeleton';

/**
 * What every list screen shows around its list: a retry bar when the load failed, placeholders
 * while it loads, an empty message when there is nothing, and the list itself otherwise.
 * Put the empty message in `[empty]` and the list as the other content.
 */
@Component({
  selector: 'app-list-state',
  imports: [Button, Skeleton],
  templateUrl: './list-state.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListState {
  readonly loading = input(false);
  readonly error = input('');
  readonly empty = input(false);
  /** How many placeholders, and how tall, to show while loading. */
  readonly placeholders = input(3);
  readonly placeholderHeight = input('80px');
  readonly retry = output<void>();

  protected readonly slots = (count: number): number[] =>
    Array.from({ length: count }, (_, i) => i);
}
