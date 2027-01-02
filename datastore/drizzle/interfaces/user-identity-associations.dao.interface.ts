import type { BEHAVIOUR_TYPE } from '../../enums/database.enum';
import type { NewUserIdentityAssociationRow, UserIdentityAssociationRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface UserIdentityAssociationsDao {
  add(
    row: NewUserIdentityAssociationRow,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow>;
  getByIdentityAndType(
    userIdentityId: number,
    resourceType: BEHAVIOUR_TYPE,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow | undefined>;
  getByResource(
    resourceType: BEHAVIOUR_TYPE,
    resourceId: number,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}
