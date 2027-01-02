import type { INTEGRATION_PROVIDER, INTEGRATION_TYPE } from '../../enums/database.enum';
import type { IntegrationRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface IntegrationsDao {
  /** The live integration for this provider, with its settings; undefined if none is configured. */
  getByProvider(
    type: INTEGRATION_TYPE,
    provider: INTEGRATION_PROVIDER,
    transaction?: Transaction,
  ): Promise<IntegrationRow | undefined>;
}
