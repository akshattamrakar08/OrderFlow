import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { messageOf } from '../../../core/api/api-error';
import { OrderSummary } from '../../../core/api/models';
import { OrdersApi } from '../../../core/api/orders.api';
import { formatMoney } from '../../../core/money';
import { ORDER_STATUS_LABEL } from '../../../core/order-status';
import { Toast } from '../../../core/toast';
import { Button } from '../../../ui/button/button';
import { Icon } from '../../../ui/icon/icon';
import { PullToRefresh } from '../../../ui/pull-to-refresh/pull-to-refresh';
import { Skeleton } from '../../../ui/skeleton/skeleton';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-order-list',
  imports: [DatePipe, RouterLink, Button, Icon, PullToRefresh, Skeleton],
  templateUrl: './order-list.html',
  styleUrl: './order-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderList implements OnInit {
  private readonly api = inject(OrdersApi);
  private readonly toast = inject(Toast);

  protected readonly statusLabel = ORDER_STATUS_LABEL;
  protected readonly money = formatMoney;

  protected readonly orders = signal<OrderSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly loadError = signal('');
  protected readonly hasMore = computed(() => this.orders().length < this.total());

  ngOnInit(): void {
    this.load();
  }

  protected reload(): void {
    this.refreshing.set(true);
    this.load();
  }

  protected more(): void {
    if (this.loadingMore()) return;
    this.loadingMore.set(true);
    this.api.list(PAGE_SIZE, this.orders().length).subscribe({
      next: (page) => {
        this.orders.update((list) => [...list, ...page.items]);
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
        this.orders.set(page.items);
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
