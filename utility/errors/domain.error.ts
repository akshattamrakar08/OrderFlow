import { ERROR_CODE } from './error.enum';
import type { ErrorDetail } from './system-error.interface';

export class DomainError extends Error {
  constructor(
    readonly code: ERROR_CODE,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = DomainError.name;
  }
}
