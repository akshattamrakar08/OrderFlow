import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Confirm } from '@core/services/confirm';
import { Button } from '../button/button';
import { Sheet } from '../sheet/sheet';

@Component({
  selector: 'app-confirm-host',
  imports: [Sheet, Button],
  templateUrl: './confirm-host.html',
  styleUrl: './confirm-host.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmHost {
  protected readonly confirm = inject(Confirm);

  protected onOpenChange(open: boolean): void {
    if (!open && this.confirm.visible()) this.confirm.answer(false);
  }
}
