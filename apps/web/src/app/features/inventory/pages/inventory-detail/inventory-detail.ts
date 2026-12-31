import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { messageOf } from '@core/utils/api-error';
import { InventoryApi } from '../../services/inventory.api';
import { InventoryItem, UpdateInventoryInput } from '../../interfaces/inventory.interface';
import { Confirm } from '@core/services/confirm';
import { Haptics } from '@core/services/haptics';
import { formatMoney } from '@core/utils/money';
import { STOCK_LABEL, stockLevel } from '../../constants/stock.constant';
import { Toast } from '@core/services/toast';
import { Button } from '@shared/ui/button/button';
import { Icon } from '@shared/ui/icon/icon';
import { Sheet } from '@shared/ui/sheet/sheet';
import { Skeleton } from '@shared/ui/skeleton/skeleton';
import { InventoryForm, InventoryFormValue } from '../../components/inventory-form/inventory-form';

@Component({
  selector: 'app-inventory-detail',
  imports: [DatePipe, RouterLink, Button, Icon, InventoryForm, Sheet, Skeleton],
  templateUrl: './inventory-detail.html',
  styleUrl: './inventory-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryDetail {
  private readonly api = inject(InventoryApi);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly confirm = inject(Confirm);
  private readonly haptics = inject(Haptics);

  readonly id = input.required<string>();

  protected readonly item = signal<InventoryItem | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly removing = signal(false);
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');
  private readonly form = viewChild(InventoryForm);
  protected readonly level = computed(() => stockLevel(this.item()?.available ?? 0));
  protected readonly stockLabel = STOCK_LABEL;
  protected readonly money = formatMoney;

  constructor() {
    effect(() => this.load(this.id()));
  }

  protected edit(): void {
    this.formError.set('');
    this.form()?.reset(this.item());
    this.editing.set(true);
  }

  protected submit(): void {
    this.form()?.submit();
  }

  protected save(value: InventoryFormValue): void {
    const item = this.item();
    if (!item || this.saving()) return;
    const changes: UpdateInventoryInput = {
      ...(value.name !== item.name && { name: value.name }),
      ...(value.sku !== item.sku && { sku: value.sku }),
      ...(value.description !== (item.description ?? '') && { description: value.description }),
      ...(value.quantity !== item.quantity && { quantity: value.quantity }),
      ...(value.unitPrice && value.unitPrice !== item.unitPrice && { unitPrice: value.unitPrice }),
    };
    if (Object.keys(changes).length === 0) {
      this.editing.set(false);
      return;
    }
    this.saving.set(true);
    this.formError.set('');
    this.api.update(item.id, changes).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(false);
        this.haptics.success();
        this.toast.success('Item updated');
        this.load(item.id, false);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.haptics.warning();
        this.formError.set(messageOf(error));
      },
    });
  }

  protected async remove(): Promise<void> {
    const item = this.item();
    if (!item || this.removing()) return;
    const sure = await this.confirm.ask({
      title: 'Remove this item?',
      message: `${item.name} (${item.sku})`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!sure) return;
    this.removing.set(true);
    this.api.delete(item.id).subscribe({
      next: () => {
        this.haptics.success();
        this.toast.success('Item removed');
        void this.router.navigate(['/inventory']);
      },
      error: (error: unknown) => {
        this.removing.set(false);
        this.toast.error(messageOf(error));
      },
    });
  }

  private load(id: string, showLoading = true): void {
    this.loading.set(showLoading);
    this.error.set('');
    this.api.get(id).subscribe({
      next: (item) => {
        this.item.set(item);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.item.set(null);
        this.error.set(messageOf(error));
        this.loading.set(false);
      },
    });
  }
}
