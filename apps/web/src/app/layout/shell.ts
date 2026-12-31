import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { NAV_ITEMS, NavItem } from '@core/constants/nav.constant';
import { Session } from '@core/services/session';
import { Theme } from '@core/services/theme';
import { Button } from '@shared/ui/button/button';
import { Icon } from '@shared/ui/icon/icon';
import { IconMorph } from '@shared/ui/icon-morph/icon-morph';

function isActive(item: NavItem, url: string): boolean {
  const path = '/' + item.path;
  const here = url.split(/[?#]/)[0];
  return item.path === '' ? here === '/' : here === path || here.startsWith(path + '/');
}

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, IconMorph, Button],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell {
  private readonly router = inject(Router);
  protected readonly session = inject(Session);
  protected readonly theme = inject(Theme);
  protected readonly items = NAV_ITEMS;
  protected readonly tabs = NAV_ITEMS.filter((item) => item.tab);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Where the sliding highlight sits; -1 when the page is not one of the bar's tabs. */
  protected readonly tabAt = computed(() =>
    this.tabs.findIndex((item) => isActive(item, this.url())),
  );
  protected readonly sideAt = computed(() =>
    this.items.findIndex((item) => isActive(item, this.url())),
  );

  protected async signOut(): Promise<void> {
    await this.session.logout();
    await this.router.navigate(['/login']);
  }
}
