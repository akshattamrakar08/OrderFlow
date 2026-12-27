import { and, eq, isNull, type SQL } from 'drizzle-orm';
import { USER_IDENTITY_STATUS } from '../../enums/database.enum';
import type { UserIdentitiesDao } from '../interfaces/dao.interface';
import { userIdentities } from '../schema/user-identities.schema';
import type { Changes, NewUserIdentityRow, UserIdentityRow } from '../types/row.type';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows, softDeleteValues } from './dao.util';

export class UserIdentitiesDrizzleDao extends BaseDao implements UserIdentitiesDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'user_identities');
  }

  add(row: NewUserIdentityRow, transaction?: Transaction): Promise<UserIdentityRow> {
    return this.run('add', {}, transaction, async () => {
      const [result] = await this.executor(transaction).insert(userIdentities).values(row);
      return this.getLiveOrFail(result.insertId, transaction);
    });
  }

  update(
    id: number,
    changes: Changes<NewUserIdentityRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined> {
    return this.run('update', { id, actorId }, transaction, async () => {
      await this.executor(transaction)
        .update(userIdentities)
        .set({ ...changes, updatedBy: actorId })
        .where(this.liveById(id));
      return this.getLive(eq(userIdentities.id, id), transaction);
    });
  }

  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean> {
    return this.run('delete', { id, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(userIdentities)
        .set({ ...softDeleteValues(actorId), status: USER_IDENTITY_STATUS.DELETED })
        .where(this.liveById(id));
      return affectedRows(result) > 0;
    });
  }

  getById(id: number, transaction?: Transaction): Promise<UserIdentityRow | undefined> {
    return this.run('getById', { id }, transaction, () =>
      this.getLive(eq(userIdentities.id, id), transaction),
    );
  }

  getByCognitoSub(
    cognitoSub: string,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined> {
    return this.run('getByCognitoSub', { lookup: 'cognitoSub' }, transaction, () =>
      this.getLive(eq(userIdentities.cognitoSub, cognitoSub), transaction),
    );
  }

  getByEmail(email: string, transaction?: Transaction): Promise<UserIdentityRow | undefined> {
    return this.run('getByEmail', { lookup: 'email' }, transaction, () =>
      this.getLive(eq(userIdentities.email, email), transaction),
    );
  }

  getByPhoneNumber(
    phoneNumber: string,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined> {
    return this.run('getByPhoneNumber', { lookup: 'phoneNumber' }, transaction, () =>
      this.getLive(eq(userIdentities.phoneNumber, phoneNumber), transaction),
    );
  }

  private liveById(id: number): SQL | undefined {
    return and(eq(userIdentities.id, id), isNull(userIdentities.deletedAt));
  }

  private async getLive(
    where: SQL | undefined,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined> {
    const [row] = await this.executor(transaction)
      .select()
      .from(userIdentities)
      .where(and(where, isNull(userIdentities.deletedAt)))
      .limit(1);
    return row;
  }

  private async getLiveOrFail(id: number, transaction?: Transaction): Promise<UserIdentityRow> {
    const row = await this.getLive(eq(userIdentities.id, id), transaction);
    if (!row) {
      throw new Error(`user_identities row ${id} not found right after insert`);
    }
    return row;
  }
}
