import type { NewProcessedMessageRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface ProcessedMessagesDao {
  /** Records that a consumer handled an event. False if it already had: the message is a repeat. */
  add(row: NewProcessedMessageRow, transaction?: Transaction): Promise<boolean>;
}
