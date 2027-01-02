import { and, eq, isNull } from 'drizzle-orm';
import { affectedRows, softDeleteValues } from './dao.util';
import type { IntegrationUserMappingsDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { integrationUserMappings } from '../schema/integration-user-mappings.schema';
import type { NewIntegrationUserMappingRow, IntegrationUserMappingRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';

export class IntegrationUserMappingsDrizzleDao
  extends BaseDao
  implements IntegrationUserMappingsDao
{
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'integration_user_mappings');
  }

  add(
    row: NewIntegrationUserMappingRow,
    transaction?: Transaction,
  ): Promise<IntegrationUserMappingRow> {
    return this.run('add', { userIdentityId: row.userIdentityId }, transaction, async () => {
      const executor = this.executor(transaction);
      const [result] = await executor.insert(integrationUserMappings).values(row);
      const [inserted] = await executor
        .select()
        .from(integrationUserMappings)
        .where(eq(integrationUserMappings.id, result.insertId));
      return inserted;
    });
  }

  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean> {
    return this.run('delete', { id, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(integrationUserMappings)
        .set(softDeleteValues(actorId))
        .where(and(eq(integrationUserMappings.id, id), isNull(integrationUserMappings.deletedAt)));
      return affectedRows(result) > 0;
    });
  }

  getByUser(
    userIdentityId: number,
    integrationId: number,
    transaction?: Transaction,
  ): Promise<IntegrationUserMappingRow | undefined> {
    return this.run('getByUser', { userIdentityId, integrationId }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select()
        .from(integrationUserMappings)
        .where(
          and(
            eq(integrationUserMappings.userIdentityId, userIdentityId),
            eq(integrationUserMappings.integrationId, integrationId),
            isNull(integrationUserMappings.deletedAt),
          ),
        )
        .limit(1);
      return row;
    });
  }
}
