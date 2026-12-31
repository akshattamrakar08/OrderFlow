import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Content that opens and closes in place. The height is a transition on the grid row, so it never
 * needs a measured height and can be reversed half way. Closed content cannot be tabbed into.
 */
@Component({
  selector: 'app-expand',
  templateUrl: './expand.html',
  styleUrl: './expand.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.open]': 'open()', '[attr.inert]': "open() ? null : ''" },
})
export class Expand {
  readonly open = input(false);
}
