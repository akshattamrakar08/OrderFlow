import { ERROR_CODE } from '@utility/errors';
import { DatabaseError } from '../../errors/database.error';
import { toDatabaseError } from './mysql-error.util';

function driverError(code: string): Error {
  return new Error('Failed query: insert ... params: secret@example.com', { cause: { code } });
}

describe('toDatabaseError', () => {
  it.each([
    ['ER_DUP_ENTRY', ERROR_CODE.DATABASE_DUPLICATE_ENTRY],
    ['ER_NO_REFERENCED_ROW_2', ERROR_CODE.DATABASE_REFERENCED_ROW_MISSING],
    ['ER_ROW_IS_REFERENCED_2', ERROR_CODE.DATABASE_ROW_IS_REFERENCED],
    ['ER_CHECK_CONSTRAINT_VIOLATED', ERROR_CODE.DATABASE_CHECK_VIOLATED],
    ['ER_NO_DEFAULT_FOR_FIELD', ERROR_CODE.DATABASE_REQUIRED_VALUE_MISSING],
    ['ER_BAD_NULL_ERROR', ERROR_CODE.DATABASE_REQUIRED_VALUE_MISSING],
    ['ER_DATA_TOO_LONG', ERROR_CODE.DATABASE_INVALID_VALUE],
    ['ER_LOCK_DEADLOCK', ERROR_CODE.DATABASE_DEADLOCK],
    ['ER_LOCK_WAIT_TIMEOUT', ERROR_CODE.DATABASE_LOCK_TIMEOUT],
    ['ECONNREFUSED', ERROR_CODE.DATABASE_CONNECTION_FAILED],
    ['PROTOCOL_CONNECTION_LOST', ERROR_CODE.DATABASE_CONNECTION_FAILED],
    ['ER_TABLEACCESS_DENIED_ERROR', ERROR_CODE.DATABASE_ACCESS_DENIED],
  ])('maps %s to %s', (driverCode, expected) => {
    const error = toDatabaseError(driverError(driverCode), 'customers.insert');
    expect(error).toBeInstanceOf(DatabaseError);
    expect(error).toMatchObject({ code: expected, operation: 'customers.insert', driverCode });
  });

  it('finds the code on the error itself, not only on a cause', () => {
    const error = toDatabaseError(Object.assign(new Error('x'), { code: 'ER_DUP_ENTRY' }), 'a.b');
    expect(error.code).toBe(ERROR_CODE.DATABASE_DUPLICATE_ENTRY);
  });

  it('reports anything unrecognised as UNKNOWN, keeping the original as the cause', () => {
    const original = new Error('boom');
    const error = toDatabaseError(original, 'orders.insert');
    expect(error).toMatchObject({ code: ERROR_CODE.DATABASE_UNKNOWN, driverCode: undefined });
    expect(error.cause).toBe(original);
  });

  it('keeps the driver message, which can hold values, out of its own message', () => {
    const error = toDatabaseError(driverError('ER_DUP_ENTRY'), 'user_identities.insert');
    expect(error.message).toBe(
      `user_identities.insert failed: ${ERROR_CODE.DATABASE_DUPLICATE_ENTRY}`,
    );
    expect(error.message).not.toContain('secret@example.com');
  });

  it('passes a DatabaseError through unchanged', () => {
    const original = new DatabaseError(ERROR_CODE.DATABASE_DEADLOCK, 'a.b', 'ER_LOCK_DEADLOCK');
    expect(toDatabaseError(original, 'other.operation')).toBe(original);
  });
});
