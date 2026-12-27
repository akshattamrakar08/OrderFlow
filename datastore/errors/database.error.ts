import { ERROR_CODE } from '@utility/errors';

export class DatabaseError extends Error {
  constructor(
    readonly code: ERROR_CODE,
    readonly operation: string,
    readonly driverCode?: string,
    cause?: unknown,
  ) {
    super(`${operation} failed: ${code}`, { cause });
    this.name = DatabaseError.name;
  }
}
