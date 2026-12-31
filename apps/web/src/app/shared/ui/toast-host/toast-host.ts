import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Toast, ToastKind } from '@core/services/toast';
import { IconName } from '../icon/icons';
import { Icon } from '../icon/icon';

const ICON_FOR: Record<ToastKind, IconName> = {
  success: 'check',
  error: 'triangle-alert',
  info: 'inbox',
};

@Component({
  selector: 'app-toast-host',
  imports: [Icon],
  templateUrl: './toast-host.html',
  styleUrl: './toast-host.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastHost {
  protected readonly toast = inject(Toast);
  protected readonly iconFor = ICON_FOR;
}
