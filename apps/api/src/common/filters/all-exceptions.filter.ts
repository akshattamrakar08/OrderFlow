import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { trace } from '@opentelemetry/api';
import { STATUS_CODES } from 'node:http';
import { ERROR_HTTP_STATUS } from '../constants/api.constant';
import { ErrorResponseDto } from '../dto/error.response.dto';
import { DomainError } from '../errors/domain.error';

const INTERNAL_MESSAGE = 'Internal server error';

/**
 * One error shape for every HTTP failure: { statusCode, error, message }.
 * Never leaks stack traces or internal details of unexpected errors.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      throw exception; // GraphQL and other transports format their own errors
    }
    const { httpAdapter } = this.httpAdapterHost;
    const response = host.switchToHttp().getResponse();
    const traceId = trace.getActiveSpan()?.spanContext().traceId;
    const body: ErrorResponseDto = { ...this.toBody(exception), ...(traceId && { traceId }) };
    httpAdapter.reply(response, body, body.statusCode);
  }

  private toBody(exception: unknown): ErrorResponseDto {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      const message =
        typeof payload === 'string'
          ? payload
          : ((payload as { message?: string | string[] }).message ?? exception.message);
      return { statusCode: status, error: STATUS_CODES[status] ?? 'Error', message };
    }
    if (exception instanceof DomainError) {
      const status = ERROR_HTTP_STATUS[exception.code];
      return {
        statusCode: status,
        error: STATUS_CODES[status] ?? 'Error',
        message: exception.message,
      };
    }
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    const status = HttpStatus.INTERNAL_SERVER_ERROR;
    return {
      statusCode: status,
      error: STATUS_CODES[status] ?? 'Error',
      message: INTERNAL_MESSAGE,
    };
  }
}
