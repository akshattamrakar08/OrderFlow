import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { messageOf } from '../../../core/api/api-error';
import { InventoryApi } from '../../../core/api/inventory.api';
import { InventoryItem } from '../../../core/api/models';
import { Confirm } from '../../../core/confirm';
import { Haptics } from '../../../core/haptics';
import { formatMoney } from '../../../core/money';
import { STOCK_LABEL, stockLevel } from '../../../core/stock';
import { Toast } from '../../../core/toast';
import { Button } from '../../../ui/button/button';
import { Icon } from '../../../ui/icon/icon';
import { PullToRefresh } from '../../../ui/pull-to-refresh/pull-to-refresh';
import { Sheet } from '../../../ui/sheet/sheet';
import { Skeleton } from '../../../ui/skeleton/skeleton';
import { SwipeRow } from '../../../ui/swipe-row/swipe-row';
import { InventoryForm, InventoryFormValue } from '../inventory-form/inventory-form';

const PAGE_SIZE = 30;

@Component({
  selector: 'app-inventory-list',
  imports: [Button, Icon, InventoryForm, PullToRefresh, Sheet, Skeleton, SwipeRow],
  templateUrl: './inventory-list.html',
  styleUrl: './inventory-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryList implements OnInit {
  private readonly api = inject(InventoryApi);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly confirm = inject(Confirm);
  private readonly haptics = inject(Haptics);

  protected readonly stockLabel = STOCK_LABEL;
  protected readonly stockLevel = stockLevel;
  protected readonly money = formatMoney;

  protected readonly items = signal<InventoryItem[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly loadError = signal('');
  protected readonly query = signal('');
  protected readonly sheetOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  protected readonly visible = computed(() => {
    const text = this.query().trim().toLowerCase();
    if (!text) return this.items();
    return this.items().filter(
      (item) => item.name.toLowerCase().includes(text) || item.sku.toLowerCase().includes(text),
    );
  });
  protected readonly hasMore = computed(() => this.items().length < this.total());

  private readonly form = viewChild.required(InventoryForm);

  ngOnInit(): void {
    this.load();
  }

  protected reload(): void {
    this.refreshing.set(true);
    this.load();
  }

  protected search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected open(item: InventoryItem): void {
    void this.router.navigate(['/inventory', item.id]);
  }

  protected openAdd(): void {
    this.formError.set('');
    this.form().reset(null);
    this.sheetOpen.set(true);
  }

  protected submit(): void {
    this.form().submit();
  }

  protected save({ name, sku, description, unitPrice, quantity }: InventoryFormValue): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.formError.set('');
    const input = {
      name,
      sku,
      quantity,
      ...(description && { description }),
      ...(unitPrice && { unitPrice }),
    };
    this.api.add(input).subscribe({
      next: () => {
        this.saving.set(false);
        this.sheetOpen.set(false);
        this.haptics.success();
        this.toast.success('Item added');
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.haptics.warning();
        this.formError.set(messageOf(error));
      },
    });
  }

  protected async remove(item: InventoryItem): Promise<void> {
    const sure = await this.confirm.ask({
      title: 'Remove this item?',
      message: `${item.name} (${item.sku})`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!sure) return;
    this.api.delete(item.id).subscribe({
      next: () => {
        this.haptics.success();
        this.toast.success('Item removed');
        this.items.update((list) => list.filter((entry) => entry.id !== item.id));
        this.total.update((count) => Math.max(0, count - 1));
      },
      error: (error: unknown) => this.toast.error(messageOf(error)),
    });
  }

  protected more(): void {
    if (this.loadingMore()) return;
    this.loadingMore.set(true);
    this.api.list(PAGE_SIZE, this.items().length).subscribe({
      next: (page) => {
        this.items.update((list) => [...list, ...page.items]);
        this.total.set(page.total);
        this.loadingMore.set(false);
      },
      error: (error: unknown) => {
        this.loadingMore.set(false);
        this.toast.error(messageOf(error));
      },
    });
  }

  private load(): void {
    this.api.list(PAGE_SIZE, 0).subscribe({
      next: (page) => {
        this.items.set(page.items);
        this.total.set(page.total);
        this.loadError.set('');
        this.loading.set(false);
        this.refreshing.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(messageOf(error));
        this.loading.set(false);
        this.refreshing.set(false);
      },
    });
  }
}
