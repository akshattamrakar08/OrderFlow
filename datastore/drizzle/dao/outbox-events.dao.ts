import { and, asc, eq, isNull, lt, sql } from 'drizzle-orm';
import type { OutboxEventsDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { outboxEvents } from '../schema/outbox-events.schema';
import type { NewOutboxEventRow, OutboxEventRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows } from './dao.util';

export class OutboxEventsDrizzleDao extends BaseDao implements OutboxEventsDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'outbox_events');
  }

  add(row: NewOutboxEventRow, transaction?: Transaction): Promise<void> {
    return this.run(
      'add',
      { resourceType: row.resourceType, resourceId: row.resourceId },
      transaction,
      async () => {
        await this.executor(transaction).insert(outboxEvents).values(row);
      },
    );
  }

  getPending(
    limit: number,
    maxAttempts: number,
    transaction?: Transaction,
  ): Promise<OutboxEventRow[]> {
    return this.run('getPending', { limit }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(outboxEvents)
        .where(
          and(
            isNull(outboxEvents.publishedAt),
            isNull(outboxEvents.deletedAt),
            isNull(outboxEvents.archivedAt),
            lt(outboxEvents.attempts, maxAttempts),
          ),
        )
        .orderBy(asc(outboxEvents.id))
        .limit(limit),
    );
  }

  getById(id: number, transaction?: Transaction): Promise<OutboxEventRow | undefined> {
    return this.run('getById', { id }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select()
        .from(outboxEvents)
        .where(and(eq(outboxEvents.id, id), isNull(outboxEvents.deletedAt)))
        .limit(1);
      return row;
    });
  }

  markPublished(id: number, actorId: number, transaction?: Transaction): Promise<boolean> {
    return this.run('markPublished', { id, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(outboxEvents)
        .set({ publishedAt: new Date(), updatedBy: actorId })
        .where(and(eq(outboxEvents.id, id), isNull(outboxEvents.publishedAt)));
      return affectedRows(result) > 0;
    });
  }

  redactPayload(
    id: number,
    keys: readonly string[],
    actorId: number,
    transaction?: Transaction,
  ): Promise<void> {
    return this.run(
      'redactPayload',
      { id, actorId, keyCount: keys.length },
      transaction,
      async () => {
        if (keys.length === 0) {
          return;
        }
        await this.executor(transaction)
          .update(outboxEvents)
          .set({
            payload: sql`JSON_REMOVE(${outboxEvents.payload}, ${sql.join(
              keys.map((key) => sql`${`$.${key}`}`),
              sql`, `,
            )})`,
            updatedBy: actorId,
          })
          .where(eq(outboxEvents.id, id));
      },
    );
  }

  recordFailure(id: number, actorId: number, transaction?: Transaction): Promise<void> {
    return this.run('recordFailure', { id, actorId }, transaction, async () => {
      await this.executor(transaction)
        .update(outboxEvents)
        .set({ attempts: sql`${outboxEvents.attempts} + 1`, updatedBy: actorId })
        .where(eq(outboxEvents.id, id));
    });
  }
}
