import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Counter } from '../counter/counter';
import { Icon } from '../icon/icon';
import { IconMorph } from '../icon-morph/icon-morph';

/**
 * Add to basket. At zero it is one round button; the first tap makes it grow into minus, the
 * number and plus. The growth is a width transition, so tapping fast in either direction
 * reverses it smoothly. Plus turns into a check when there is no more to add.
 */
@Component({
  selector: 'app-add-control',
  imports: [Counter, Icon, IconMorph],
  templateUrl: './add-control.html',
  styleUrl: './add-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddControl {
  /** What is being added, for the screen reader. */
  readonly label = input.required<string>();
  readonly quantity = input(0);
  readonly max = input(1000);
  /** +1 or -1. */
  readonly changed = output<number>();
}
