import { inject, Injectable } from '@angular/core';
import { API_HEADER, API_PATH } from '@core/constants/api.constant';
import { AddResult } from '@core/interfaces/api.interface';
import { ApiClient } from '@core/services/api-client';
import { Observable } from 'rxjs';
import { Order, OrderLineInput, OrderPage } from '../interfaces/order.interface';

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly api = inject(ApiClient);

  list(limit: number, offset: number): Observable<OrderPage> {
    return this.api.page(API_PATH.ORDERS, limit, offset);
  }

  get(id: string): Observable<Order> {
    return this.api.get(`${API_PATH.ORDERS}/${id}`);
  }

  /** The same key on every retry means the order is created once. */
  place(items: OrderLineInput[], idempotencyKey: string): Observable<AddResult> {
    return this.api.add(
      API_PATH.ORDERS,
      { items },
      { [API_HEADER.IDEMPOTENCY_KEY]: idempotencyKey },
    );
  }
}
