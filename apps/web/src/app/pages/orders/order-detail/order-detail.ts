import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { messageOf } from '../../../core/api/api-error';
import { Order } from '../../../core/api/models';
import { OrdersApi } from '../../../core/api/orders.api';
import { formatMoney } from '../../../core/money';
import { ORDER_STATUS_LABEL } from '../../../core/order-status';
import { Icon } from '../../../ui/icon/icon';
import { PullToRefresh } from '../../../ui/pull-to-refresh/pull-to-refresh';
import { Skeleton } from '../../../ui/skeleton/skeleton';

@Component({
  selector: 'app-order-detail',
  imports: [DatePipe, RouterLink, Icon, PullToRefresh, Skeleton],
  templateUrl: './order-detail.html',
  styleUrl: './order-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderDetail {
  private readonly api = inject(OrdersApi);

  readonly id = input.required<string>();

  protected readonly statusLabel = ORDER_STATUS_LABEL;
  protected readonly money = formatMoney;

  protected readonly order = signal<Order | null>(null);
  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly error = signal('');

  constructor() {
    effect(() => this.load(this.id()));
  }

  protected reload(): void {
    this.refreshing.set(true);
    this.load(this.id());
  }

  protected amount(unitPrice: string, quantity: number): string {
    return formatMoney(Number(unitPrice) * quantity);
  }

  private load(id: string): void {
    this.api.get(id).subscribe({
      next: (order) => {
        this.order.set(order);
        this.error.set('');
        this.loading.set(false);
        this.refreshing.set(false);
      },
      error: (error: unknown) => {
        this.error.set(messageOf(error));
        this.loading.set(false);
        this.refreshing.set(false);
      },
    });
  }
}
