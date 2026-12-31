import { OrderStatus } from './api/models';

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: 'Processing',
  CONFIRMED: 'Confirmed',
  CANCELLED: 'Cancelled',
};
