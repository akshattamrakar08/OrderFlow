import { formatMoney, toDecimalText, toMinorUnits } from './money';

describe('money', () => {
  it('formats minor units', () => {
    expect(formatMoney('5')).toBe('0.05');
    expect(formatMoney('1999')).toBe('19.99');
    expect(formatMoney(123456)).toBe('1,234.56');
  });

  it('reads a typed price', () => {
    expect(toMinorUnits('19.9')).toBe('1990');
    expect(toMinorUnits(' 7 ')).toBe('700');
    expect(toMinorUnits('0.29')).toBe('29');
  });

  it('refuses what is not a price', () => {
    for (const text of ['', 'abc', '-1', '1.234', '1000000.01']) {
      expect(toMinorUnits(text)).toBeNull();
    }
  });

  it('gives back the text of a price field', () => {
    expect(toDecimalText('123456')).toBe('1234.56');
  });
});
