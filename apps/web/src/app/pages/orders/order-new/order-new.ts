import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { messageOf } from '../../../core/api/api-error';
import { InventoryApi } from '../../../core/api/inventory.api';
import { InventoryItem } from '../../../core/api/models';
import { OrdersApi } from '../../../core/api/orders.api';
import { Haptics } from '../../../core/haptics';
import { formatMoney } from '../../../core/money';
import { MAX_UNITS, OrderDraft } from '../../../core/order-draft';
import { Toast } from '../../../core/toast';
import { Button } from '../../../ui/button/button';
import { Icon } from '../../../ui/icon/icon';
import { Sheet } from '../../../ui/sheet/sheet';
import { Skeleton } from '../../../ui/skeleton/skeleton';

/** The API's largest page. */
const ITEMS_SHOWN = 100;

@Component({
  selector: 'app-order-new',
  imports: [RouterLink, Button, Icon, Sheet, Skeleton],
  templateUrl: './order-new.html',
  styleUrl: './order-new.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderNew implements OnInit {
  private readonly inventory = inject(InventoryApi);
  private readonly orders = inject(OrdersApi);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly haptics = inject(Haptics);
  protected readonly draft = inject(OrderDraft);

  protected readonly money = formatMoney;

  protected readonly items = signal<InventoryItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly reviewOpen = signal(false);
  protected readonly checking = signal(false);
  protected readonly placing = signal(false);
  protected readonly orderError = signal('');

  /** The chosen items that can still be ordered, with their current price. */
  protected readonly basket = computed(() => {
    const quantities = this.draft.quantities();
    return this.items()
      .filter((item) => item.unitPrice !== null && quantities[item.id])
      .map((item) => ({
        id: item.id,
        name: item.name,
        quantity: quantities[item.id],
        amount: Number(item.unitPrice) * quantities[item.id],
      }));
  });
  protected readonly total = computed(() =>
    this.basket().reduce((sum, line) => sum + line.amount, 0),
  );

  ngOnInit(): void {
    this.draft.restore();
    this.load();
  }

  protected load(): void {
    this.inventory.list(ITEMS_SHOWN, 0).subscribe({
      next: (page) => {
        this.items.set(page.items);
        this.forgetUnavailable();
        this.loadError.set('');
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(messageOf(error));
        this.loading.set(false);
      },
    });
  }

  protected canOrder(item: InventoryItem): boolean {
    return item.unitPrice !== null && item.available > 0;
  }

  /** No more than is in stock. The server still accepts more; the worker decides. */
  protected maxFor(item: InventoryItem): number {
    return Math.min(MAX_UNITS, item.available);
  }

  protected change(item: InventoryItem, by: number): void {
    this.draft.set(item.id, (this.draft.quantities()[item.id] ?? 0) + by);
  }

  /** Reads prices again, so the total shown is what will be charged. */
  protected review(): void {
    if (this.checking()) return;
    this.checking.set(true);
    this.orderError.set('');
    this.inventory.list(ITEMS_SHOWN, 0).subscribe({
      next: (page) => {
        this.items.set(page.items);
        this.forgetUnavailable();
        this.checking.set(false);
        this.reviewOpen.set(this.basket().length > 0);
      },
      error: (error: unknown) => {
        this.checking.set(false);
        this.toast.error(messageOf(error));
      },
    });
  }

  protected place(): void {
    if (this.placing() || this.basket().length === 0) return;
    this.placing.set(true);
    this.orderError.set('');
    this.orders.place(this.draft.lines(), this.draft.keyForBasket()).subscribe({
      next: ({ id }) => {
        this.draft.clear();
        this.haptics.success();
        this.toast.success('Order placed');
        void this.router.navigate(['/orders', id]);
      },
      error: (error: unknown) => {
        // The key stays, so pressing the button again cannot create a second order.
        this.placing.set(false);
        this.haptics.warning();
        this.orderError.set(messageOf(error));
      },
    });
  }

  private forgetUnavailable(): void {
    const limits = new Map(
      this.items().map((item) => [item.id, this.canOrder(item) ? this.maxFor(item) : 0]),
    );
    for (const { productId, quantity } of this.draft.lines()) {
      const limit = limits.get(productId) ?? 0;
      if (quantity > limit) this.draft.set(productId, limit);
    }
  }
}
