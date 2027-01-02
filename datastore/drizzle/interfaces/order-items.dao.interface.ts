import type { NewOrderItemRow, OrderItemRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface OrderItemsDao {
  addAll(rows: NewOrderItemRow[], transaction?: Transaction): Promise<void>;
  getByOrderId(orderId: number, transaction?: Transaction): Promise<OrderItemRow[]>;
}
