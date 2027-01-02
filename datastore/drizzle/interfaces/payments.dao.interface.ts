import type { PAYMENT_STATUS } from '../../enums/database.enum';
import type { NewPaymentRow, PaymentRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface PaymentsDao {
  add(row: NewPaymentRow, transaction?: Transaction): Promise<PaymentRow>;
  getById(id: number, transaction?: Transaction): Promise<PaymentRow | undefined>;
  getByOrderId(orderId: number, transaction?: Transaction): Promise<PaymentRow | undefined>;
  /** One user's live payments (through their orders), newest first. */
  getByUser(
    userIdentityId: number,
    limit: number,
    offset: number,
    transaction?: Transaction,
  ): Promise<PaymentRow[]>;
  countByUser(userIdentityId: number, transaction?: Transaction): Promise<number>;
  getByProviderRef(
    integrationId: number,
    providerRef: string,
    transaction?: Transaction,
  ): Promise<PaymentRow | undefined>;
  /** Sets the provider's id once; false if it already has one. */
  setProviderRef(
    id: number,
    providerRef: string,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /**
   * Moves the payment only if it is still in one of the `from` states, so a repeated provider
   * event or a racing job changes it once. False if it was not in one of them.
   */
  transition(
    id: number,
    from: PAYMENT_STATUS[],
    to: PAYMENT_STATUS,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /** Payments in this state whose hold ended by `before`, oldest first. */
  getExpired(
    status: PAYMENT_STATUS,
    before: Date,
    limit: number,
    transaction?: Transaction,
  ): Promise<PaymentRow[]>;
  getByStatus(
    status: PAYMENT_STATUS,
    limit: number,
    transaction?: Transaction,
  ): Promise<PaymentRow[]>;
}
