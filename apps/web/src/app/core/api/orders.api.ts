import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { AddResult, Order, OrderLineInput, OrderPage } from './models';

const BASE = '/orders';

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly http = inject(HttpClient);

  list(limit: number, offset: number): Observable<OrderPage> {
    const params = new HttpParams().set('limit', limit).set('offset', offset);
    return this.http.get<OrderPage>(BASE, { params });
  }

  get(id: string): Observable<Order> {
    return this.http.get<Order>(`${BASE}/${id}`);
  }

  /** The same key on every retry means the order is created once. */
  place(items: OrderLineInput[], idempotencyKey: string): Observable<AddResult> {
    return this.http.post<AddResult>(
      BASE,
      { items },
      { headers: { 'Idempotency-Key': idempotencyKey } },
    );
  }
}
