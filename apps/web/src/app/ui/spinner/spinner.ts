import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type SpinnerVariant = 'ring' | 'dots' | 'bars' | 'pulse';

@Component({
  selector: 'app-spinner',
  templateUrl: './spinner.html',
  styleUrl: './spinner.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'status',
    'aria-label': 'Loading',
    '[class]': 'variant()',
    '[style.--size.px]': 'size()',
  },
})
export class Spinner {
  readonly variant = input<SpinnerVariant>('ring');
  readonly size = input(20);
}
