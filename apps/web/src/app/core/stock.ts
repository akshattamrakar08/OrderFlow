export type StockLevel = 'out' | 'low' | 'ok';

export const LOW_STOCK_AT = 5;

export function stockLevel(available: number): StockLevel {
  if (available <= 0) return 'out';
  return available <= LOW_STOCK_AT ? 'low' : 'ok';
}

export const STOCK_LABEL: Record<StockLevel, string> = {
  out: 'Out of stock',
  low: 'Low stock',
  ok: 'In stock',
};
