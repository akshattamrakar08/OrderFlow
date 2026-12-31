import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../icon/icon';
import { IconName } from '../icon/icons';

/**
 * Two icons that turn into each other (menu and close, plus and check). Both stay in place and
 * trade places with a turn and a scale, driven by a transition so a quick second tap reverses it.
 */
@Component({
  selector: 'app-icon-morph',
  imports: [Icon],
  templateUrl: './icon-morph.html',
  styleUrl: './icon-morph.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.on]': 'active()' },
})
export class IconMorph {
  readonly from = input.required<IconName>();
  readonly to = input.required<IconName>();
  readonly active = input(false);
  readonly size = input(24);
}
