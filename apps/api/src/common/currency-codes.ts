import type { CurrenciesDao } from '@datastore';

/** The ISO code for each currency id, for responses that show a code instead of an id. */
export async function currencyCodes(
  currencies: CurrenciesDao,
  ids: number[],
): Promise<Map<number, string>> {
  const rows = await currencies.getByIds([...new Set(ids)]);
  return new Map(rows.map((row) => [row.id, row.code]));
}
