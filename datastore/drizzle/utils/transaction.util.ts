import type { MySql2Database } from 'drizzle-orm/mysql2';
import type * as schema from '../schema';
import type { Transaction } from '../types/transaction.type';

export type DrizzleDatabase = MySql2Database<typeof schema>;
export type DrizzleTransaction = Parameters<Parameters<DrizzleDatabase['transaction']>[0]>[0];
/** What a DAO query runs against: the open transaction if given, else the pool. */
export type DrizzleExecutor = DrizzleDatabase | DrizzleTransaction;

export function asTransaction(tx: DrizzleTransaction): Transaction {
  return tx as unknown as Transaction;
}

/** For DAOs in this folder: picks the transaction when provided, else the default client. */
export function executorFor(db: DrizzleDatabase, transaction?: Transaction): DrizzleExecutor {
  return transaction ? (transaction as unknown as DrizzleTransaction) : db;
}
