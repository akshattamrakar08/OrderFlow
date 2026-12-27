import { HttpException } from '@nestjs/common';
import { DomainError } from './domain.error';
import { ERROR_CODE } from './error.enum';
import { ERROR_HTTP_STATUS, errorCodeForStatus } from './error-http-status.constant';
import type { ErrorDetail, SystemError } from './system-error.interface';

export const INTERNAL_ERROR_MESSAGE = 'Internal server error';
export const VALIDATION_FAILED_MESSAGE = 'Request validation failed';

function fromHttpException(exception: HttpException): SystemError {
  const status = exception.getStatus();
  const payload = exception.getResponse();
  const message =
    typeof payload === 'string'
      ? payload
      : ((payload as { message?: string | string[] }).message ?? exception.message);
  if (Array.isArray(message)) {
    const details: ErrorDetail[] = message.map((text) => ({ message: text }));
    return {
      code: ERROR_CODE.VALIDATION_FAILED,
      status,
      message: VALIDATION_FAILED_MESSAGE,
      details,
    };
  }
  return {
    code: errorCodeForStatus(status),
    status,
    message,
    details: [{ message }],
  };
}

export function toSystemError(exception: unknown, traceId?: string): SystemError {
  let error: SystemError;
  if (exception instanceof DomainError) {
    error = {
      code: exception.code,
      status: ERROR_HTTP_STATUS[exception.code],
      message: exception.message,
      ...(exception.details && { details: exception.details }),
    };
  } else if (exception instanceof HttpException) {
    error = fromHttpException(exception);
  } else {
    error = {
      code: ERROR_CODE.INTERNAL_ERROR,
      status: ERROR_HTTP_STATUS[ERROR_CODE.INTERNAL_ERROR],
      message: INTERNAL_ERROR_MESSAGE,
    };
  }
  return traceId ? { ...error, traceId } : error;
}
