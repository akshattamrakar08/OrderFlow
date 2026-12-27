import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { trace } from '@opentelemetry/api';
import { DomainError, ERROR_CODE, ERROR_LOG_LEVEL, toSystemError } from '../errors';
import { localizeError } from '../i18n';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      throw exception; // other transports (queue consumers) handle their own errors
    }
    const traceId = trace.getActiveSpan()?.spanContext().traceId;
    const error = toSystemError(exception, traceId);
    this.log(exception, error.code, error.message);
    const body = localizeError(error);
    this.httpAdapterHost.httpAdapter.reply(host.switchToHttp().getResponse(), body, body.status);
  }

  private log(exception: unknown, code: ERROR_CODE, message: string): void {
    if (exception instanceof DomainError || exception instanceof HttpException) {
      this.logger[ERROR_LOG_LEVEL[code]](`${code} ${message}`);
      return;
    }
    this.logger.error(
      `${code} ${exception instanceof Error ? exception.stack : String(exception)}`,
    );
  }
}
