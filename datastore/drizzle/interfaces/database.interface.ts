import type { DatabaseLogger } from './database-logger.interface';
import type { Transaction } from '../types/transaction.type';
import type { DataAccess } from './dao.interface';

export interface DatabaseOptions {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  poolSize?: number;
  /** Where the data layer logs. A Pino logger fits. Default: nothing is logged. */
  logger?: DatabaseLogger;
}

/** What the rest of the system may do with the database, independent of the ORM. */
export interface DatabaseConnection {
  /** The DAOs, one per table. */
  readonly dao: DataAccess;
  /** Resolves if the database answers, rejects if it cannot be reached. */
  ping(): Promise<void>;
  /** Runs `work` in one transaction: commits if it resolves, rolls back if it throws. */
  runInTransaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T>;
  /** Closes the connection pool. Call during graceful shutdown. */
  close(): Promise<void>;
}
