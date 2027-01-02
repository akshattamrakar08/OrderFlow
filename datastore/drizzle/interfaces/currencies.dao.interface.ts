import type { CURRENCY_CODE } from '../../enums/database.enum';
import type { CurrencyRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface CurrenciesDao {
  getByCode(code: CURRENCY_CODE, transaction?: Transaction): Promise<CurrencyRow | undefined>;
  getById(id: number, transaction?: Transaction): Promise<CurrencyRow | undefined>;
  getByIds(ids: number[], transaction?: Transaction): Promise<CurrencyRow[]>;
}
