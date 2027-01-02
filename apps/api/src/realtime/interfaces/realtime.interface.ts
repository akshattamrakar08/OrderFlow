import type { ORDER_STATUS, PAYMENT_STATUS } from '@datastore';
import type { REALTIME_MESSAGE } from '../enums/realtime.enum';

/** An order and its payment as they are now: two separate facts, sent together. */
export interface OrderSnapshot {
  orderId: string;
  orderStatus: ORDER_STATUS;
  paymentStatus: PAYMENT_STATUS | null;
}

export interface OrderUpdateMessage extends OrderSnapshot {
  type: REALTIME_MESSAGE.ORDER_UPDATE;
}

export interface ErrorMessage {
  type: REALTIME_MESSAGE.ERROR;
  code: number;
  orderId?: string;
}
