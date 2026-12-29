import type { OutboxEventsDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { outboxEvents } from '../schema/outbox-events.schema';
import type { NewOutboxEventRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';

export class OutboxEventsDrizzleDao extends BaseDao implements OutboxEventsDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'outbox_events');
  }

  add(row: NewOutboxEventRow, transaction?: Transaction): Promise<void> {
    return this.run('add', { aggregateId: row.aggregateId }, transaction, async () => {
      await this.executor(transaction).insert(outboxEvents).values(row);
    });
  }
}
