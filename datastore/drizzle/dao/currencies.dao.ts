import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { CURRENCY_CODE } from '../../enums/database.enum';
import type { CurrenciesDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { currencies } from '../schema/currencies.schema';
import type { CurrencyRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';

export class CurrenciesDrizzleDao extends BaseDao implements CurrenciesDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'currencies');
  }

  getByCode(code: CURRENCY_CODE, transaction?: Transaction): Promise<CurrencyRow | undefined> {
    return this.run('getByCode', { code }, transaction, () =>
      this.getLive(eq(currencies.code, code), transaction),
    );
  }

  getById(id: number, transaction?: Transaction): Promise<CurrencyRow | undefined> {
    return this.run('getById', { id }, transaction, () =>
      this.getLive(eq(currencies.id, id), transaction),
    );
  }

  getByIds(ids: number[], transaction?: Transaction): Promise<CurrencyRow[]> {
    return this.run('getByIds', { ids }, transaction, async () => {
      if (ids.length === 0) return [];
      return this.executor(transaction)
        .select()
        .from(currencies)
        .where(and(inArray(currencies.id, ids), isNull(currencies.deletedAt)));
    });
  }

  private async getLive(
    where: ReturnType<typeof eq>,
    transaction?: Transaction,
  ): Promise<CurrencyRow | undefined> {
    const [row] = await this.executor(transaction)
      .select()
      .from(currencies)
      .where(and(where, isNull(currencies.deletedAt)))
      .limit(1);
    return row;
  }
}
