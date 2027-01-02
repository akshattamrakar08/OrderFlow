import type { ProcessedMessagesDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { processedMessages } from '../schema/processed-messages.schema';
import type { NewProcessedMessageRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows } from './dao.util';

export class ProcessedMessagesDrizzleDao extends BaseDao implements ProcessedMessagesDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'processed_messages');
  }

  add(row: NewProcessedMessageRow, transaction?: Transaction): Promise<boolean> {
    return this.run(
      'add',
      { consumer: row.consumer, eventId: row.eventId },
      transaction,
      async () => {
        const [result] = await this.executor(transaction)
          .insert(processedMessages)
          .ignore()
          .values(row);
        return affectedRows(result) > 0;
      },
    );
  }
}
