import { trace } from '@opentelemetry/api';
import type { NextFunction, Request, Response } from 'express';
import { HTTP_HEADER } from './http-header.enum';

export function traceIdMiddleware(_request: Request, response: Response, next: NextFunction): void {
  const traceId = trace.getActiveSpan()?.spanContext().traceId;
  if (traceId) {
    response.setHeader(HTTP_HEADER.TRACE_ID, traceId);
  }
  next();
}
