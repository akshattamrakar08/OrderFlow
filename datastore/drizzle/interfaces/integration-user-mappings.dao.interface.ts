import type { IntegrationUserMappingRow, NewIntegrationUserMappingRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface IntegrationUserMappingsDao {
  /** Fails with a duplicate-entry error if the user already has one at this provider. */
  add(
    row: NewIntegrationUserMappingRow,
    transaction?: Transaction,
  ): Promise<IntegrationUserMappingRow>;
  /** Forgets the link, for example when the customer was removed at the provider. */
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
  getByUser(
    userIdentityId: number,
    integrationId: number,
    transaction?: Transaction,
  ): Promise<IntegrationUserMappingRow | undefined>;
}
