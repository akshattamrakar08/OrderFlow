import { ERROR_LOG_LEVEL } from '@utility/errors';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import type { Transaction } from '../types/transaction.type';
import { toDatabaseError } from '../utils/mysql-error.util';
import { DrizzleDatabase, DrizzleExecutor, executorFor } from '../utils/transaction.util';

export abstract class BaseDao {
  protected constructor(
    private readonly db: DrizzleDatabase,
    private readonly logger: DatabaseLogger,
    private readonly table: string,
  ) {}

  protected executor(transaction?: Transaction): DrizzleExecutor {
    return executorFor(this.db, transaction);
  }

  protected async run<T>(
    operation: string,
    context: Record<string, unknown>,
    transaction: Transaction | undefined,
    work: () => Promise<T>,
  ): Promise<T> {
    const logContext = {
      operation: `${this.table}.${operation}`,
      ...context,
      inTransaction: Boolean(transaction),
    };
    const startedAt = performance.now();
    try {
      const result = await work();
      this.logger.debug(
        { ...logContext, durationMs: elapsedSince(startedAt) },
        'database operation done',
      );
      return result;
    } catch (error) {
      const databaseError = toDatabaseError(error, logContext.operation);
      this.logger[ERROR_LOG_LEVEL[databaseError.code]](
        {
          ...logContext,
          errorCode: databaseError.code,
          driverCode: databaseError.driverCode,
          durationMs: elapsedSince(startedAt),
        },
        'database operation failed',
      );
      throw databaseError;
    }
  }
}

function elapsedSince(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}
