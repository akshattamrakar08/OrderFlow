import { and, eq, isNull } from 'drizzle-orm';
import type { IntegrationCurrenciesDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { integrationCurrencies } from '../schema/integration-currencies.schema';
import type { IntegrationCurrencyRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';

export class IntegrationCurrenciesDrizzleDao extends BaseDao implements IntegrationCurrenciesDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'integration_currencies');
  }

  getByCurrency(
    integrationId: number,
    currencyId: number,
    transaction?: Transaction,
  ): Promise<IntegrationCurrencyRow | undefined> {
    return this.run('getByCurrency', { integrationId, currencyId }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select()
        .from(integrationCurrencies)
        .where(
          and(
            eq(integrationCurrencies.integrationId, integrationId),
            eq(integrationCurrencies.currencyId, currencyId),
            isNull(integrationCurrencies.deletedAt),
          ),
        )
        .limit(1);
      return row;
    });
  }

  getByProviderCode(
    integrationId: number,
    providerCode: string,
    transaction?: Transaction,
  ): Promise<IntegrationCurrencyRow | undefined> {
    return this.run('getByProviderCode', { integrationId, providerCode }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select()
        .from(integrationCurrencies)
        .where(
          and(
            eq(integrationCurrencies.integrationId, integrationId),
            eq(integrationCurrencies.providerCode, providerCode),
            isNull(integrationCurrencies.deletedAt),
          ),
        )
        .limit(1);
      return row;
    });
  }
}
