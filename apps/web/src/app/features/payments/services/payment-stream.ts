import { inject, Injectable } from '@angular/core';
import { API_PATH, API_URL } from '@core/constants/api.constant';
import { Observable } from 'rxjs';
import { PAYMENT_STATUS, PAYMENT_STREAM } from '../enums/payment.enum';

/**
 * The server's push of an order's payment status: the status now, then each change as the
 * provider's webhook arrives, ending when the payment is final. It replaces asking again and
 * again. The browser reconnects by itself if the connection drops, and the server starts every
 * connection with the current status, so nothing is missed.
 */
@Injectable({ providedIn: 'root' })
export class PaymentStream {
  private readonly base = inject(API_URL);

  watch(orderId: string): Observable<PAYMENT_STATUS> {
    return new Observable((subscriber) => {
      const source = new EventSource(
        `${this.base}${API_PATH.PAYMENTS}/order/${orderId}/${PAYMENT_STREAM.EVENTS}`,
        { withCredentials: true },
      );
      source.onmessage = (message: MessageEvent<string>) => {
        const { status } = JSON.parse(message.data) as { status: PAYMENT_STATUS };
        subscriber.next(status);
        if (status !== PAYMENT_STATUS.PENDING) {
          subscriber.complete();
        }
      };
      return () => source.close();
    });
  }
}
