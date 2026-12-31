import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Toast } from '@core/services/toast';
import { PagedList } from '@core/utils/paged-list';
import { formatMoney } from '@core/utils/money';
import { Spotlight } from '@shared/directives/spotlight/spotlight';
import { Button } from '@shared/ui/button/button';
import { ListState } from '@shared/ui/list-state/list-state';
import { PullToRefresh } from '@shared/ui/pull-to-refresh/pull-to-refresh';
import { PAYMENT_STATUS_LABEL, PAYMENT_STATUS_LEVEL } from '../../constants/payment.constant';
import { PaymentSummary } from '../../interfaces/payment.interface';
import { PaymentsApi } from '../../services/payments.api';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-payment-list',
  imports: [DatePipe, RouterLink, Button, PullToRefresh, ListState, Spotlight],
  templateUrl: './payment-list.html',
  styleUrl: './payment-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentList implements OnInit {
  private readonly api = inject(PaymentsApi);
  private readonly toast = inject(Toast);

  protected readonly statusLabel = PAYMENT_STATUS_LABEL;
  protected readonly statusLevel = PAYMENT_STATUS_LEVEL;
  protected readonly money = formatMoney;

  protected readonly paged = new PagedList<PaymentSummary>(
    (limit, offset) => this.api.list(limit, offset),
    (message) => this.toast.error(message),
    PAGE_SIZE,
  );

  ngOnInit(): void {
    this.paged.load();
  }
}
