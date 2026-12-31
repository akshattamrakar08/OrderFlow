import { and, asc, count, desc, eq, inArray, isNull, lte } from 'drizzle-orm';
import type { PAYMENT_STATUS } from '../../enums/database.enum';
import type { PaymentsDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { orders } from '../schema/orders.schema';
import { payments } from '../schema/payments.schema';
import type { NewPaymentRow, PaymentRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows } from './dao.util';

export class PaymentsDrizzleDao extends BaseDao implements PaymentsDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'payments');
  }

  add(row: NewPaymentRow, transaction?: Transaction): Promise<PaymentRow> {
    return this.run('add', { orderId: row.orderId }, transaction, async () => {
      const executor = this.executor(transaction);
      const [result] = await executor.insert(payments).values(row);
      const [inserted] = await executor
        .select()
        .from(payments)
        .where(eq(payments.id, result.insertId));
      return inserted;
    });
  }

  getById(id: number, transaction?: Transaction): Promise<PaymentRow | undefined> {
    return this.one(
      'getById',
      { id },
      and(eq(payments.id, id), isNull(payments.deletedAt)),
      transaction,
    );
  }

  getByOrderId(orderId: number, transaction?: Transaction): Promise<PaymentRow | undefined> {
    return this.one(
      'getByOrderId',
      { orderId },
      and(eq(payments.orderId, orderId), isNull(payments.deletedAt)),
      transaction,
    );
  }

  getByUser(
    userIdentityId: number,
    limit: number,
    offset: number,
    transaction?: Transaction,
  ): Promise<PaymentRow[]> {
    return this.run('getByUser', { userIdentityId, limit, offset }, transaction, async () => {
      const rows = await this.executor(transaction)
        .select({ payment: payments })
        .from(payments)
        .innerJoin(orders, eq(orders.id, payments.orderId))
        .where(and(eq(orders.userIdentityId, userIdentityId), isNull(payments.deletedAt)))
        .orderBy(desc(payments.createdAt), desc(payments.id))
        .limit(limit)
        .offset(offset);
      return rows.map((row) => row.payment);
    });
  }

  countByUser(userIdentityId: number, transaction?: Transaction): Promise<number> {
    return this.run('countByUser', { userIdentityId }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select({ total: count() })
        .from(payments)
        .innerJoin(orders, eq(orders.id, payments.orderId))
        .where(and(eq(orders.userIdentityId, userIdentityId), isNull(payments.deletedAt)));
      return row.total;
    });
  }

  getByProviderRef(
    integrationId: number,
    providerRef: string,
    transaction?: Transaction,
  ): Promise<PaymentRow | undefined> {
    return this.one(
      'getByProviderRef',
      { integrationId },
      and(
        eq(payments.integrationId, integrationId),
        eq(payments.providerRef, providerRef),
        isNull(payments.deletedAt),
      ),
      transaction,
    );
  }

  setProviderRef(
    id: number,
    providerRef: string,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    return this.run('setProviderRef', { id, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(payments)
        .set({ providerRef, updatedBy: actorId })
        .where(and(eq(payments.id, id), isNull(payments.providerRef)));
      return affectedRows(result) > 0;
    });
  }

  transition(
    id: number,
    from: PAYMENT_STATUS[],
    to: PAYMENT_STATUS,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    return this.run('transition', { id, from, to, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(payments)
        .set({ status: to, updatedBy: actorId })
        .where(
          and(eq(payments.id, id), inArray(payments.status, from), isNull(payments.deletedAt)),
        );
      return affectedRows(result) > 0;
    });
  }

  getExpired(
    status: PAYMENT_STATUS,
    before: Date,
    limit: number,
    transaction?: Transaction,
  ): Promise<PaymentRow[]> {
    return this.run('getExpired', { status, limit }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(payments)
        .where(
          and(
            eq(payments.status, status),
            lte(payments.expiresAt, before),
            isNull(payments.deletedAt),
          ),
        )
        .orderBy(asc(payments.expiresAt))
        .limit(limit),
    );
  }

  getByStatus(
    status: PAYMENT_STATUS,
    limit: number,
    transaction?: Transaction,
  ): Promise<PaymentRow[]> {
    return this.run('getByStatus', { status, limit }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(payments)
        .where(and(eq(payments.status, status), isNull(payments.deletedAt)))
        .orderBy(asc(payments.updatedAt))
        .limit(limit),
    );
  }

  private one(
    operation: string,
    context: Record<string, unknown>,
    where: ReturnType<typeof and>,
    transaction?: Transaction,
  ): Promise<PaymentRow | undefined> {
    return this.run(operation, context, transaction, async () => {
      const [row] = await this.executor(transaction).select().from(payments).where(where).limit(1);
      return row;
    });
  }
}
