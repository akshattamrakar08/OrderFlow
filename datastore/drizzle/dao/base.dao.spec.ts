import { ERROR_CODE } from '@utility/errors';
import { DatabaseError } from '../../errors/database.error';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import type { Transaction } from '../types/transaction.type';
import type { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';

class ExampleDao extends BaseDao {
  constructor(logger: DatabaseLogger) {
    super({} as DrizzleDatabase, logger, 'examples');
  }

  exercise<T>(work: () => Promise<T>, transaction?: Transaction): Promise<T> {
    return this.run('exercise', { id: 7 }, transaction, work);
  }
}

function fakeLogger(): { [K in keyof DatabaseLogger]: jest.Mock } {
  return { debug: jest.fn(), warn: jest.fn(), error: jest.fn() };
}

const failing =
  (code?: string): (() => Promise<never>) =>
  () =>
    Promise.reject(new Error('Failed query: params: secret@example.com', { cause: { code } }));

describe('BaseDao.run', () => {
  it('returns the result and logs one debug line with the operation, context and duration', async () => {
    const logger = fakeLogger();
    await expect(new ExampleDao(logger).exercise(() => Promise.resolve('row'))).resolves.toBe(
      'row',
    );
    expect(logger.debug).toHaveBeenCalledTimes(1);
    expect(logger.debug.mock.calls[0][0]).toMatchObject({
      operation: 'examples.exercise',
      id: 7,
      inTransaction: false,
      durationMs: expect.any(Number),
    });
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('says when it runs inside a transaction', async () => {
    const logger = fakeLogger();
    await new ExampleDao(logger).exercise(() => Promise.resolve(1), {} as Transaction);
    expect(logger.debug.mock.calls[0][0]).toMatchObject({ inTransaction: true });
  });

  it('throws a DatabaseError and logs a warning for a failure the caller caused', async () => {
    const logger = fakeLogger();
    const result = new ExampleDao(logger).exercise(failing('ER_DUP_ENTRY'));
    await expect(result).rejects.toMatchObject({
      code: ERROR_CODE.DATABASE_DUPLICATE_ENTRY,
      operation: 'examples.exercise',
    });
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn.mock.calls[0][0]).toMatchObject({
      operation: 'examples.exercise',
      errorCode: ERROR_CODE.DATABASE_DUPLICATE_ENTRY,
      driverCode: 'ER_DUP_ENTRY',
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('logs an error for a failure nobody expected', async () => {
    const logger = fakeLogger();
    await expect(new ExampleDao(logger).exercise(failing())).rejects.toBeInstanceOf(DatabaseError);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error.mock.calls[0][0]).toMatchObject({ errorCode: ERROR_CODE.DATABASE_UNKNOWN });
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('never puts the driver message, which can hold values, in a log line', async () => {
    const logger = fakeLogger();
    await new ExampleDao(logger).exercise(failing('ER_DUP_ENTRY')).catch(() => undefined);
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('secret@example.com');
  });
});
