export { DomainError } from './domain.error';
export { ERROR_CODE } from './error.enum';
export { ERROR_HTTP_STATUS, errorCodeForStatus } from './error-http-status.constant';
export { ERROR_LOG_LEVEL } from './error-log-level.constant';
export type { ErrorDetail, SystemError } from './system-error.interface';
export {
  INTERNAL_ERROR_MESSAGE,
  VALIDATION_FAILED_MESSAGE,
  toSystemError,
} from './to-system-error';
export { validationExceptionFactory } from './validation-exception.factory';
