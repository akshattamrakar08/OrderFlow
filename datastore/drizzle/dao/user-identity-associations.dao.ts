import { and, eq, isNull, type SQL } from 'drizzle-orm';
import type { BEHAVIOUR_TYPE } from '../../enums/database.enum';
import type { UserIdentityAssociationsDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { userIdentityAssociations } from '../schema/user-identity-associations.schema';
import type { NewUserIdentityAssociationRow, UserIdentityAssociationRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows, softDeleteValues } from './dao.util';

export class UserIdentityAssociationsDrizzleDao
  extends BaseDao
  implements UserIdentityAssociationsDao
{
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'user_identity_associations');
  }

  add(
    row: NewUserIdentityAssociationRow,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow> {
    return this.run('add', {}, transaction, async () => {
      const [result] = await this.executor(transaction)
        .insert(userIdentityAssociations)
        .values(row);
      const inserted = await this.getLive(
        eq(userIdentityAssociations.id, result.insertId),
        transaction,
      );
      if (!inserted) {
        throw new Error(
          `user_identity_associations row ${result.insertId} not found right after insert`,
        );
      }
      return inserted;
    });
  }

  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean> {
    return this.run('delete', { id, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(userIdentityAssociations)
        .set(softDeleteValues(actorId))
        .where(
          and(eq(userIdentityAssociations.id, id), isNull(userIdentityAssociations.deletedAt)),
        );
      return affectedRows(result) > 0;
    });
  }

  getByIdentityAndType(
    userIdentityId: number,
    resourceType: BEHAVIOUR_TYPE,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow | undefined> {
    return this.run('getByIdentityAndType', { userIdentityId, resourceType }, transaction, () =>
      this.getLive(
        and(
          eq(userIdentityAssociations.userIdentityId, userIdentityId),
          eq(userIdentityAssociations.resourceType, resourceType),
        ),
        transaction,
      ),
    );
  }

  getByResource(
    resourceType: BEHAVIOUR_TYPE,
    resourceId: number,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow | undefined> {
    return this.run('getByResource', { resourceType, resourceId }, transaction, () =>
      this.getLive(
        and(
          eq(userIdentityAssociations.resourceType, resourceType),
          eq(userIdentityAssociations.resourceId, resourceId),
        ),
        transaction,
      ),
    );
  }

  private async getLive(
    where: SQL | undefined,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow | undefined> {
    const [row] = await this.executor(transaction)
      .select()
      .from(userIdentityAssociations)
      .where(and(where, isNull(userIdentityAssociations.deletedAt)))
      .limit(1);
    return row;
  }
}
