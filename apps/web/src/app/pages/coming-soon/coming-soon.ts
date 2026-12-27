import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconName, ICONS } from '../../ui/icon/icons';
import { Icon } from '../../ui/icon/icon';

@Component({
  selector: 'app-coming-soon',
  imports: [Icon],
  templateUrl: './coming-soon.html',
  styleUrl: './coming-soon.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComingSoon {
  readonly title = input.required<string>();
  readonly description = input('');
  readonly icon = input<string>('inbox');

  protected readonly iconName = computed<IconName>(() =>
    this.icon() in ICONS ? (this.icon() as IconName) : 'inbox',
  );
}
