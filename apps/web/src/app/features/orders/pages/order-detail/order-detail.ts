import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { messageOf } from '@core/utils/api-error';
import { Order } from '../../interfaces/order.interface';
import { OrdersApi } from '../../services/orders.api';
import { formatMoney } from '@core/utils/money';
import { ORDER_STATUS } from '../../enums/order.enum';
import { Button } from '@shared/ui/button/button';
import { ORDER_STATUS_LABEL } from '../../constants/order-status.constant';
import {
  PAYMENT_STATUS_LABEL,
  PAYMENT_STATUS_LEVEL,
} from '../../../payments/constants/payment.constant';
import { PAYMENT_STATUS } from '../../../payments/enums/payment.enum';
import { OrderUpdate } from '../../interfaces/order.interface';
import { OrderUpdates } from '../../services/order-updates';
import { Subscription } from 'rxjs';
import { Icon } from '@shared/ui/icon/icon';
import { PullToRefresh } from '@shared/ui/pull-to-refresh/pull-to-refresh';
import { Skeleton } from '@shared/ui/skeleton/skeleton';

@Component({
  selector: 'app-order-detail',
  imports: [DatePipe, RouterLink, Button, Icon, PullToRefresh, Skeleton],
  templateUrl: './order-detail.html',
  styleUrl: './order-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderDetail {
  private readonly api = inject(OrdersApi);
  private readonly updates = inject(OrderUpdates);
  private watching?: Subscription;

  readonly id = input.required<string>();

  protected readonly statuses = ORDER_STATUS;
  protected readonly statusLabel = ORDER_STATUS_LABEL;
  protected readonly money = formatMoney;
  protected readonly paymentLabel = PAYMENT_STATUS_LABEL;
  protected readonly paymentLevel = PAYMENT_STATUS_LEVEL;
  /** The payment's own status: an order can be cancelled while its payment failed, expired or was refunded. */
  protected readonly paymentStatus = signal<PAYMENT_STATUS | null>(null);

  protected readonly order = signal<Order | null>(null);
  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly error = signal('');

  constructor() {
    effect(() => this.load(this.id()));
    inject(DestroyRef).onDestroy(() => this.watching?.unsubscribe());
  }

  protected reload(): void {
    this.refreshing.set(true);
    this.load(this.id());
  }

  protected amount(unitPrice: string, quantity: number): string {
    return formatMoney(Number(unitPrice) * quantity);
  }

  /**
   * The server pushes the order's and the payment's status the moment either changes, so the page
   * stays right without asking again. Once both are settled there is nothing more to wait for.
   */
  private follow(orderId: string): void {
    this.watching?.unsubscribe();
    this.watching = this.updates.watch(orderId).subscribe({
      next: (update) => this.apply(update),
      error: () => this.paymentStatus.set(null),
    });
  }

  private apply(update: OrderUpdate): void {
    this.paymentStatus.set(update.paymentStatus);
    this.order.update((order) => (order ? { ...order, status: update.orderStatus } : order));
    if (
      update.orderStatus !== ORDER_STATUS.PENDING &&
      update.paymentStatus !== PAYMENT_STATUS.PENDING
    ) {
      this.watching?.unsubscribe();
    }
  }

  private load(id: string): void {
    this.api.get(id).subscribe({
      next: (order) => {
        this.order.set(order);
        this.error.set('');
        this.loading.set(false);
        this.refreshing.set(false);
        this.follow(id);
      },
      error: (error: unknown) => {
        this.error.set(messageOf(error));
        this.loading.set(false);
        this.refreshing.set(false);
      },
    });
  }
}
