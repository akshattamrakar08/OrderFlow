import type { SYSTEM_COMPONENT } from '../../enums/database.enum';
import type { SystemUserRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface SystemUsersDao {
  getByComponent(
    component: SYSTEM_COMPONENT,
    transaction?: Transaction,
  ): Promise<SystemUserRow | undefined>;
  getAll(transaction?: Transaction): Promise<SystemUserRow[]>;
}
