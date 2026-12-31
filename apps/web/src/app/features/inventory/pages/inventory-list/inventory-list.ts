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
import { messageOf } from '@core/utils/api-error';
import { InventoryApi } from '../../services/inventory.api';
import { InventoryItem } from '../../interfaces/inventory.interface';
import { Confirm } from '@core/services/confirm';
import { Haptics } from '@core/services/haptics';
import { formatMoney } from '@core/utils/money';
import { STOCK_LABEL, stockLevel } from '../../constants/stock.constant';
import { PagedList } from '@core/utils/paged-list';
import { Toast } from '@core/services/toast';
import { Button } from '@shared/ui/button/button';
import { Expand } from '@shared/ui/expand/expand';
import { Flip } from '@shared/directives/flip/flip';
import { Icon } from '@shared/ui/icon/icon';
import { IconMorph } from '@shared/ui/icon-morph/icon-morph';
import { Spotlight } from '@shared/directives/spotlight/spotlight';
import { PullToRefresh } from '@shared/ui/pull-to-refresh/pull-to-refresh';
import { Sheet } from '@shared/ui/sheet/sheet';
import { ListState } from '@shared/ui/list-state/list-state';
import { SwipeRow } from '@shared/directives/swipe-row/swipe-row';
import { InventoryForm, InventoryFormValue } from '../../components/inventory-form/inventory-form';

const PAGE_SIZE = 30;

type SortKey = 'newest' | 'name' | 'stock';

const SORT_KEYS: { key: SortKey; label: string }[] = [
  { key: 'newest', label: 'Newest' },
  { key: 'name', label: 'Name' },
  { key: 'stock', label: 'Stock' },
];

const SORTERS: Record<SortKey, (a: InventoryItem, b: InventoryItem) => number> = {
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  name: (a, b) => a.name.localeCompare(b.name),
  stock: (a, b) => b.available - a.available,
};

@Component({
  selector: 'app-inventory-list',
  imports: [
    Button,
    Expand,
    Flip,
    Icon,
    IconMorph,
    InventoryForm,
    PullToRefresh,
    Sheet,
    ListState,
    Spotlight,
    SwipeRow,
  ],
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

  protected readonly paged = new PagedList<InventoryItem>(
    (limit, offset) => this.api.list(limit, offset),
    (message) => this.toast.error(message),
    PAGE_SIZE,
  );
  protected readonly query = signal('');
  protected readonly sheetOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  protected readonly sort = signal<SortKey>('newest');
  protected readonly sortKeys = SORT_KEYS;
  protected readonly expanded = signal('');

  protected readonly visible = computed(() => {
    const text = this.query().trim().toLowerCase();
    const found = text
      ? this.paged
          .items()
          .filter(
            (item) =>
              item.name.toLowerCase().includes(text) || item.sku.toLowerCase().includes(text),
          )
      : this.paged.items();
    return [...found].sort(SORTERS[this.sort()]);
  });

  private readonly form = viewChild.required(InventoryForm);

  ngOnInit(): void {
    this.paged.load();
  }

  protected toggle(item: InventoryItem): void {
    this.expanded.set(this.expanded() === item.id ? '' : item.id);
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
        this.paged.load();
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
        this.paged.drop((entry) => entry.id === item.id);
      },
      error: (error: unknown) => this.toast.error(messageOf(error)),
    });
  }
}
