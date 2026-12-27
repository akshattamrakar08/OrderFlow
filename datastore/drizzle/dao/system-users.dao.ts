import { and, eq, isNull } from 'drizzle-orm';
import type { SYSTEM_COMPONENT } from '../../enums/database.enum';
import type { SystemUsersDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { systemUsers } from '../schema/system-users.schema';
import type { SystemUserRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';

export class SystemUsersDrizzleDao extends BaseDao implements SystemUsersDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'system_users');
  }

  getByComponent(
    component: SYSTEM_COMPONENT,
    transaction?: Transaction,
  ): Promise<SystemUserRow | undefined> {
    return this.run('getByComponent', { component }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select()
        .from(systemUsers)
        .where(and(eq(systemUsers.component, component), isNull(systemUsers.deletedAt)))
        .limit(1);
      return row;
    });
  }

  getAll(transaction?: Transaction): Promise<SystemUserRow[]> {
    return this.run('getAll', {}, transaction, () =>
      this.executor(transaction).select().from(systemUsers).where(isNull(systemUsers.deletedAt)),
    );
  }
}
