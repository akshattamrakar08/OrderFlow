import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
} from '@angular/router';
import { Loading } from '@core/services/loading';

@Component({
  selector: 'app-top-progress',
  templateUrl: './top-progress.html',
  styleUrl: './top-progress.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'progressbar', 'aria-label': 'Loading', '[class.active]': 'loading.busy()' },
})
export class TopProgress {
  protected readonly loading = inject(Loading);

  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((event) => {
        if (event instanceof NavigationStart) this.loading.begin();
        else if (
          event instanceof NavigationEnd ||
          event instanceof NavigationCancel ||
          event instanceof NavigationError
        )
          this.loading.end();
      });
  }
}
