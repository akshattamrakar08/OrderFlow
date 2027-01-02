import { PAYMENT_STATUS } from '../../payments/enums/payment.enum';
import { ORDER_STATUS } from '../enums/order.enum';

export interface OrderLineInput {
  productId: string;
  quantity: number;
}

export interface OrderSummary {
  id: string;
  status: ORDER_STATUS;
  totalAmount: string;
  createdAt: string;
}

export interface Order extends OrderSummary {
  items: { productId: string; name: string | null; quantity: number; unitPrice: string }[];
}

export interface OrderPage {
  items: OrderSummary[];
  total: number;
  limit: number;
  offset: number;
}

/** An order and its payment as the server last saw them: two separate statuses. */
export interface OrderUpdate {
  orderId: string;
  orderStatus: ORDER_STATUS;
  paymentStatus: PAYMENT_STATUS | null;
}
