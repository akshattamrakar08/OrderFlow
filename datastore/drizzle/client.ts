import { drizzle, MySql2Database } from 'drizzle-orm/mysql2';
import { createPool, Pool } from 'mysql2/promise';
import { createDataAccess } from './dao';
import type { DataAccess } from './interfaces/dao.interface';
import type { DatabaseConnection, DatabaseOptions } from './interfaces/database.interface';
import { type DatabaseLogger, NO_LOGGER } from './interfaces/database-logger.interface';
import * as schema from './schema';
import type { Transaction } from './types/transaction.type';
import { asTransaction, DrizzleDatabase } from './utils/transaction.util';

const DEFAULT_POOL_SIZE = 10;

/** Drizzle-backed implementation. Internal: DAOs in this folder use `db`; apps never see it. */
export class DrizzleDatabaseConnection implements DatabaseConnection {
  readonly dao: DataAccess;

  constructor(
    readonly db: DrizzleDatabase,
    private readonly pool: Pool,
    logger: DatabaseLogger,
  ) {
    this.dao = createDataAccess(db, logger);
  }

  async ping(): Promise<void> {
    await this.pool.query('select 1');
  }

  runInTransaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(asTransaction(tx)));
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Builds the connection from plain options. Reads no environment variables;
 * callers pass validated config and close the connection on shutdown.
 */
export function createDatabase(options: DatabaseOptions): DatabaseConnection {
  const pool = createPool({
    host: options.host,
    port: options.port,
    user: options.user,
    password: options.password,
    database: options.database,
    connectionLimit: options.poolSize ?? DEFAULT_POOL_SIZE,
  });
  const db: MySql2Database<typeof schema> = drizzle(pool, { schema, mode: 'default' });
  return new DrizzleDatabaseConnection(db, pool, options.logger ?? NO_LOGGER);
}
