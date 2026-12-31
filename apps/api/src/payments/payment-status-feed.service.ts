import { Injectable } from '@nestjs/common';
import type { PAYMENT_STATUS } from '@datastore';
import { filter, map, Observable, Subject } from 'rxjs';

interface StatusChange {
  orderId: number;
  status: PAYMENT_STATUS;
}

/**
 * Tells whoever is waiting on an order's payment that its status changed, the moment the webhook or
 * the sweeper changes it. It lives in this process: with more than one API instance the change has
 * to be relayed between them (Valkey pub/sub), because the webhook may land on another instance
 * than the one holding the browser's connection.
 */
@Injectable()
export class PaymentStatusFeed {
  private readonly changes = new Subject<StatusChange>();

  publish(orderId: number, status: PAYMENT_STATUS): void {
    this.changes.next({ orderId, status });
  }

  watch(orderId: number): Observable<PAYMENT_STATUS> {
    return this.changes.pipe(
      filter((change) => change.orderId === orderId),
      map((change) => change.status),
    );
  }
}
