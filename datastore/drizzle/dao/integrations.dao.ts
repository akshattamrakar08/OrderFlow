import { and, eq, isNull } from 'drizzle-orm';
import type { INTEGRATION_PROVIDER, INTEGRATION_TYPE } from '../../enums/database.enum';
import type { IntegrationsDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { integrations } from '../schema/integrations.schema';
import type { IntegrationRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';

export class IntegrationsDrizzleDao extends BaseDao implements IntegrationsDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'integrations');
  }

  getByProvider(
    type: INTEGRATION_TYPE,
    provider: INTEGRATION_PROVIDER,
    transaction?: Transaction,
  ): Promise<IntegrationRow | undefined> {
    return this.run('getByProvider', { type, provider }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select()
        .from(integrations)
        .where(
          and(
            eq(integrations.type, type),
            eq(integrations.provider, provider),
            isNull(integrations.deletedAt),
          ),
        )
        .limit(1);
      return row;
    });
  }
}
