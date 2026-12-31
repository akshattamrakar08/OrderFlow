import { LOW_STOCK_AT, stockLevel } from './stock.constant';

describe('stockLevel', () => {
  it('is out at zero', () => {
    expect(stockLevel(0)).toBe('out');
  });

  it('is low up to the threshold and ok above it', () => {
    expect(stockLevel(1)).toBe('low');
    expect(stockLevel(LOW_STOCK_AT)).toBe('low');
    expect(stockLevel(LOW_STOCK_AT + 1)).toBe('ok');
  });
});
