// Amounts travel as strings of minor units ("1999"). The data has no currency, so none is shown.

/** The API limit for one price, in minor units. */
export const MAX_PRICE = 100_000_000;

const PRICE = /^(\d{1,7})(?:\.(\d{1,2}))?$/;

export function formatMoney(minor: string | number): string {
  const digits = String(minor).padStart(3, '0');
  const whole = Number(digits.slice(0, -2)).toLocaleString('en-US');
  return `${whole}.${digits.slice(-2)}`;
}

/** "19.9" becomes "1990". `null` for anything that is not a price. */
export function toMinorUnits(text: string): string | null {
  const match = PRICE.exec(text.trim());
  if (!match) return null;
  const minor = Number(match[1] + (match[2] ?? '').padEnd(2, '0'));
  return minor <= MAX_PRICE ? String(minor) : null;
}

export function toDecimalText(minor: string): string {
  return formatMoney(minor).replaceAll(',', '');
}
