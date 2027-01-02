import type { Changes, NewUserIdentityRow, UserIdentityRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface UserIdentitiesDao {
  add(row: NewUserIdentityRow, transaction?: Transaction): Promise<UserIdentityRow>;
  getById(id: number, transaction?: Transaction): Promise<UserIdentityRow | undefined>;
  getByCognitoSub(
    cognitoSub: string,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined>;
  getByEmail(email: string, transaction?: Transaction): Promise<UserIdentityRow | undefined>;
  getByPhoneNumber(
    phoneNumber: string,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined>;
  update(
    id: number,
    changes: Changes<NewUserIdentityRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}
