import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NAV_ITEMS } from '@core/constants/nav.constant';
import { Session } from '@core/services/session';
import { Icon } from '@shared/ui/icon/icon';
import { Tilt } from '@shared/directives/tilt/tilt';
import { Spotlight } from '@shared/directives/spotlight/spotlight';

const DESCRIPTIONS: Record<string, string> = {
  orders: 'Place and follow orders',
  inventory: 'Stock levels',
  payments: 'Payment history',
  addresses: 'Where orders go',
  profile: 'Your details',
};

@Component({
  selector: 'app-overview',
  imports: [RouterLink, Icon, Spotlight, Tilt],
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
