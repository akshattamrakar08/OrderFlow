import { ORDER_STATUS } from '../enums/order.enum';

export const ORDER_STATUS_LABEL: Record<ORDER_STATUS, string> = {
  [ORDER_STATUS.PENDING]: 'Awaiting payment',
  [ORDER_STATUS.CONFIRMED]: 'Confirmed',
  [ORDER_STATUS.CANCELLED]: 'Cancelled',
};
