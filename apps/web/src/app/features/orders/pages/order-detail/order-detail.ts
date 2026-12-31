import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { messageOf } from '@core/utils/api-error';
import { Order } from '../../interfaces/order.interface';
import { OrdersApi } from '../../services/orders.api';
import { formatMoney } from '@core/utils/money';
import { ORDER_STATUS } from '../../enums/order.enum';
import { Button } from '@shared/ui/button/button';
import { ORDER_STATUS_LABEL } from '../../constants/order-status.constant';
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

  readonly id = input.required<string>();

  protected readonly statuses = ORDER_STATUS;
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
