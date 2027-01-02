import type { IntegrationCurrencyRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface IntegrationCurrenciesDao {
  /** How the provider writes this currency (`providerCode`); undefined if it does not take it. */
  getByCurrency(
    integrationId: number,
    currencyId: number,
    transaction?: Transaction,
  ): Promise<IntegrationCurrencyRow | undefined>;
  /** The system currency for a code the provider sent, for example a webhook. */
  getByProviderCode(
    integrationId: number,
    providerCode: string,
    transaction?: Transaction,
  ): Promise<IntegrationCurrencyRow | undefined>;
}
