import { inject, Injectable } from '@angular/core';
import { API_PATH } from '@core/constants/api.constant';
import { StatusResult } from '@core/interfaces/api.interface';
import { ApiClient } from '@core/services/api-client';
import { Observable } from 'rxjs';
import {
  Payment,
  PaymentPage,
  SavedMethods,
  StartedPayment,
} from '../interfaces/payment.interface';

@Injectable({ providedIn: 'root' })
export class PaymentsApi {
  private readonly api = inject(ApiClient);

  list(limit: number, offset: number): Observable<PaymentPage> {
    return this.api.page(API_PATH.PAYMENTS, limit, offset);
  }

  methods(): Observable<SavedMethods> {
    return this.api.get(`${API_PATH.PAYMENTS}/methods`);
  }

  /** Makes the payment and returns what the card form needs. It holds no stock. */
  start(orderId: string): Observable<StartedPayment> {
    return this.api.post(API_PATH.PAYMENTS, { orderId });
  }

  /**
   * The final Pay button calls this first: it holds the order's stock. A 409 (7001) means the stock
   * is gone, the order is cancelled, and nothing must be charged.
   */
  attempt(orderId: string): Observable<StatusResult> {
    return this.api.post(`${API_PATH.ORDERS}/${orderId}/attempt-payment`);
  }

  getForOrder(orderId: string): Observable<Payment> {
    return this.api.get(`${API_PATH.PAYMENTS}/order/${orderId}`);
  }
}
