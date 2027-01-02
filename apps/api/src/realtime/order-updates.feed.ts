import { Injectable } from '@nestjs/common';
import { filter, map, Observable, Subject } from 'rxjs';

/**
 * Says that an order or its payment changed. Whatever changes one calls `publish` after its
 * transaction has committed, so anyone who then reads the order sees the change. It lives in this
 * process: with more than one API instance the change has to be relayed between them (Valkey
 * pub/sub), because the change may be made on another instance than the one holding the browser's
 * connection.
 */
@Injectable()
export class OrderUpdatesFeed {
  private readonly changes = new Subject<number>();

  publish(orderId: number): void {
    this.changes.next(orderId);
  }

  watch(orderId: number): Observable<void> {
    return this.changes.pipe(
      filter((changed) => changed === orderId),
      map(() => undefined),
    );
  }
}
