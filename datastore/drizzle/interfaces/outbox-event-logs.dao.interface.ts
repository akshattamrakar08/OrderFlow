import type { NewOutboxEventLogRow, OutboxEventLogRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface OutboxEventLogsDao {
  add(row: NewOutboxEventLogRow, transaction?: Transaction): Promise<void>;
  /** Every try for one event, oldest first: what happened to it. */
  getByEvent(outboxEventId: number, transaction?: Transaction): Promise<OutboxEventLogRow[]>;
}
