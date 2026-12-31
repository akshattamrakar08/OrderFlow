import { HttpErrorResponse } from '@angular/common/http';
import { ApiErrorBody } from '../interfaces/api.interface';

const FALLBACK = 'Something went wrong. Please try again.';
const OFFLINE = 'Cannot reach the server. Check that the API is running.';

export function apiErrorOf(error: unknown): ApiErrorBody | undefined {
  if (!(error instanceof HttpErrorResponse)) return undefined;
  const body = error.error as Partial<ApiErrorBody> | null;
  return body && typeof body.code === 'number' ? (body as ApiErrorBody) : undefined;
}

export function messageOf(error: unknown): string {
  const body = apiErrorOf(error);
  if (body) {
    const first = body.details?.[0];
    return first?.field ? `${first.field}: ${first.message}` : body.message;
  }
  if (error instanceof HttpErrorResponse && error.status === 0) return OFFLINE;
  return FALLBACK;
}
