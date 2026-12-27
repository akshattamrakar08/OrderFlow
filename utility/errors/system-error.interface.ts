import type { ERROR_CODE } from './error.enum';

export interface ErrorDetail {
  field?: string;
  message: string;
}

export interface SystemError {
  code: ERROR_CODE;
  status: number;
  message: string;
  details?: ErrorDetail[];
  traceId?: string;
}
