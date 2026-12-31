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
