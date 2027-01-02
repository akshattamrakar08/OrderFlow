import type { NewOutboxEventRow, OutboxEventRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface OutboxEventsDao {
  add(row: NewOutboxEventRow, transaction?: Transaction): Promise<void>;
  /** Events not handled yet, oldest first, skipping those that already failed `maxAttempts` times. */
  getPending(
    limit: number,
    maxAttempts: number,
    transaction?: Transaction,
  ): Promise<OutboxEventRow[]>;
  getById(id: number, transaction?: Transaction): Promise<OutboxEventRow | undefined>;
  /** Marks the event as put on its queues; false if another instance already did. */
  markPublished(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
  /** Removes payload keys (a one-time code) once they have been used, so they do not outlive it. */
  redactPayload(
    id: number,
    keys: readonly string[],
    actorId: number,
    transaction?: Transaction,
  ): Promise<void>;
  recordFailure(id: number, actorId: number, transaction?: Transaction): Promise<void>;
}
