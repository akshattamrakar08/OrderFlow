import { STOCK_LEVEL } from '../enums/stock.enum';

export const LOW_STOCK_AT = 5;

export function stockLevel(available: number): STOCK_LEVEL {
  if (available <= 0) return STOCK_LEVEL.OUT;
  return available <= LOW_STOCK_AT ? STOCK_LEVEL.LOW : STOCK_LEVEL.OK;
}

export const STOCK_LABEL: Record<STOCK_LEVEL, string> = {
  [STOCK_LEVEL.OUT]: 'Out of stock',
  [STOCK_LEVEL.LOW]: 'Low stock',
  [STOCK_LEVEL.OK]: 'In stock',
};
