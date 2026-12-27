import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmHost } from './ui/confirm-host/confirm-host';
import { ToastHost } from './ui/toast-host/toast-host';
import { TopProgress } from './ui/top-progress/top-progress';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, TopProgress, ToastHost, ConfirmHost],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
