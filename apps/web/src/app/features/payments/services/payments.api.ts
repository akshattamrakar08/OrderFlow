import { inject, Injectable } from '@angular/core';
import { API_PATH } from '@core/constants/api.constant';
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

  /** Holds the order's stock for a few minutes and returns what the card form needs. */
  start(orderId: string): Observable<StartedPayment> {
    return this.api.post(API_PATH.PAYMENTS, { orderId });
  }

  getForOrder(orderId: string): Observable<Payment> {
    return this.api.get(`${API_PATH.PAYMENTS}/order/${orderId}`);
  }
}
