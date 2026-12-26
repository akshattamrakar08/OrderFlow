import { ERROR_CODE } from '../enums/error.enum';

/** A business-rule failure with a stable code. Services throw it; the exception filter maps it to HTTP. */
export class DomainError extends Error {
  constructor(
    readonly code: ERROR_CODE,
    message: string,
  ) {
    super(message);
    this.name = DomainError.name;
  }
}
