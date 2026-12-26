const CANONICAL_UNSIGNED_INTEGER = /^(0|[1-9][0-9]*)$/;

/**
 * Wire format for BIGINT values is a canonical non-negative integer string.
 * Returns the number, or NaN for anything else (JSON numbers, negatives, decimals,
 * leading zeros, text, or values beyond Number.MAX_SAFE_INTEGER).
 */
export function parseBigIntString(value: unknown): number {
  if (typeof value === 'string' && CANONICAL_UNSIGNED_INTEGER.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed)) {
      return parsed;
    }
  }
  return Number.NaN;
}

export function isBigIntNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
