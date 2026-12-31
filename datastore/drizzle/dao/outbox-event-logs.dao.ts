import { and, asc, eq, isNull } from 'drizzle-orm';
import type { OutboxEventLogsDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { outboxEventLogs } from '../schema/outbox-event-logs.schema';
import type { NewOutboxEventLogRow, OutboxEventLogRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';

export class OutboxEventLogsDrizzleDao extends BaseDao implements OutboxEventLogsDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'outbox_event_logs');
  }

  add(row: NewOutboxEventLogRow, transaction?: Transaction): Promise<void> {
    return this.run('add', { outboxEventId: row.outboxEventId }, transaction, async () => {
      await this.executor(transaction).insert(outboxEventLogs).values(row);
    });
  }

  getByEvent(outboxEventId: number, transaction?: Transaction): Promise<OutboxEventLogRow[]> {
    return this.run('getByEvent', { outboxEventId }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(outboxEventLogs)
        .where(
          and(eq(outboxEventLogs.outboxEventId, outboxEventId), isNull(outboxEventLogs.deletedAt)),
        )
        .orderBy(asc(outboxEventLogs.id)),
    );
  }
}
