import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NAV_ITEMS } from '../../core/nav';
import { Session } from '../../core/session';
import { Icon } from '../../ui/icon/icon';

const DESCRIPTIONS: Record<string, string> = {
  orders: 'Place and follow orders',
  inventory: 'Stock levels',
  payments: 'Payment history',
  addresses: 'Where orders go',
  profile: 'Your details',
};

@Component({
  selector: 'app-overview',
  imports: [RouterLink, Icon],
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Overview {
  protected readonly session = inject(Session);
  protected readonly tiles = NAV_ITEMS.filter((item) => item.path !== '').map((item) => ({
    ...item,
    description: DESCRIPTIONS[item.path] ?? '',
  }));
}
