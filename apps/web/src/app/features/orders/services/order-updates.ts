import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { API_PATH, API_URL } from '@core/constants/api.constant';
import { Observable } from 'rxjs';
import { ORDER_UPDATE_ACTION, ORDER_UPDATE_MESSAGE } from '../enums/order.enum';
import { OrderUpdate } from '../interfaces/order.interface';

const RETRY_FIRST_MS = 1_000;
const RETRY_MAX_MS = 15_000;

type ServerMessage =
  | ({ type: ORDER_UPDATE_MESSAGE.ORDER_UPDATE } & OrderUpdate)
  | { type: ORDER_UPDATE_MESSAGE.ERROR; code: number };

/**
 * The server's live connection for one order: its status and its payment's status now, then again
 * each time either changes, so the page never has to ask. The session cookie opens the connection
 * like any other request. If the connection drops it is opened again, and the server starts every
 * connection with the current state, so nothing is missed. Unsubscribing closes it.
 */
@Injectable({ providedIn: 'root' })
export class OrderUpdates {
  private readonly base = inject(API_URL);
  private readonly document = inject(DOCUMENT);

  watch(orderId: string): Observable<OrderUpdate> {
    return new Observable((subscriber) => {
      let socket: WebSocket | undefined;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let wait = RETRY_FIRST_MS;
      let finished = false;

      const connect = (): void => {
        socket = new WebSocket(this.url());
        socket.onopen = () => {
          wait = RETRY_FIRST_MS;
          socket?.send(JSON.stringify({ action: ORDER_UPDATE_ACTION.WATCH, orderId }));
        };
        socket.onmessage = (event: MessageEvent<string>) => {
          const message = JSON.parse(event.data) as ServerMessage;
          if (message.type === ORDER_UPDATE_MESSAGE.ORDER_UPDATE) {
            if (message.orderId === orderId) {
              subscriber.next({
                orderId: message.orderId,
                orderStatus: message.orderStatus,
                paymentStatus: message.paymentStatus,
              });
            }
          } else {
            subscriber.error(new Error(`The order cannot be followed (${message.code})`));
          }
        };
        socket.onclose = () => {
          if (finished) return;
          retry = setTimeout(connect, wait);
          wait = Math.min(wait * 2, RETRY_MAX_MS);
        };
      };

      connect();
      return () => {
        finished = true;
        clearTimeout(retry);
        socket?.close();
      };
    });
  }

  private url(): string {
    const origin = this.base || this.document.location.origin;
    return `${origin.replace(/^http/, 'ws')}${API_PATH.ORDER_UPDATES}`;
  }
}
