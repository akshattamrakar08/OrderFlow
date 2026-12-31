import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrderSummary } from '../../interfaces/order.interface';
import { OrdersApi } from '../../services/orders.api';
import { formatMoney } from '@core/utils/money';
import { ORDER_STATUS_LABEL } from '../../constants/order-status.constant';
import { PagedList } from '@core/utils/paged-list';
import { Toast } from '@core/services/toast';
import { Button } from '@shared/ui/button/button';
import { Icon } from '@shared/ui/icon/icon';
import { Spotlight } from '@shared/directives/spotlight/spotlight';
import { PullToRefresh } from '@shared/ui/pull-to-refresh/pull-to-refresh';
import { ListState } from '@shared/ui/list-state/list-state';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-order-list',
  imports: [DatePipe, RouterLink, Button, Icon, PullToRefresh, ListState, Spotlight],
  templateUrl: './order-list.html',
  styleUrl: './order-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderList implements OnInit {
  private readonly api = inject(OrdersApi);
  private readonly toast = inject(Toast);

  protected readonly statusLabel = ORDER_STATUS_LABEL;
  protected readonly money = formatMoney;

  protected readonly paged = new PagedList<OrderSummary>(
    (limit, offset) => this.api.list(limit, offset),
    (message) => this.toast.error(message),
    PAGE_SIZE,
  );

  ngOnInit(): void {
    this.paged.load();
  }
}
