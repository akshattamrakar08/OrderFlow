import type { Transaction } from '../types/transaction.type';

export interface DatabaseOptions {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  poolSize?: number;
}

/** What the rest of the system may do with the database, independent of the ORM. */
export interface DatabaseConnection {
  /** Resolves if the database answers, rejects if it cannot be reached. */
  ping(): Promise<void>;
  /** Runs `work` in one transaction: commits if it resolves, rolls back if it throws. */
  runInTransaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T>;
  /** Closes the connection pool. Call during graceful shutdown. */
  close(): Promise<void>;
}
