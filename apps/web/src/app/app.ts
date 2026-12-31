import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavDirection } from './core/services/nav-direction';
import { ConfirmHost } from './shared/ui/confirm-host/confirm-host';
import { ToastHost } from './shared/ui/toast-host/toast-host';
import { TopProgress } from './shared/ui/top-progress/top-progress';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, TopProgress, ToastHost, ConfirmHost],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  constructor() {
    inject(NavDirection);
  }
}
