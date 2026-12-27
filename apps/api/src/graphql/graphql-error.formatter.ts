import { ApolloServerErrorCode, unwrapResolverError } from '@apollo/server/errors';
import { Logger } from '@nestjs/common';
import { trace } from '@opentelemetry/api';
import { GraphQLFormattedError } from 'graphql';
import {
  DomainError,
  ERROR_CODE,
  ERROR_HTTP_STATUS,
  ERROR_LOG_LEVEL,
  SystemError,
  toSystemError,
} from '@utility/errors';
import { localizeError } from '@utility/i18n';

const logger = new Logger('GraphQL');

function toGraphQLSystemError(
  formatted: GraphQLFormattedError,
  original: unknown,
  traceId?: string,
): SystemError {
  const isClientError =
    !(original instanceof DomainError) &&
    formatted.extensions?.code !== ApolloServerErrorCode.INTERNAL_SERVER_ERROR;
  if (!isClientError) {
    return toSystemError(original, traceId);
  }
  const error: SystemError = {
    code: ERROR_CODE.INVALID_REQUEST,
    status: ERROR_HTTP_STATUS[ERROR_CODE.INVALID_REQUEST],
    message: formatted.message,
    details: [{ message: formatted.message }],
  };
  return traceId ? { ...error, traceId } : error;
}

export function formatGraphQLError(
  formatted: GraphQLFormattedError,
  error: unknown,
): GraphQLFormattedError {
  const original = unwrapResolverError(error);
  const traceId = trace.getActiveSpan()?.spanContext().traceId;
  const systemError = toGraphQLSystemError(formatted, original, traceId);
  logger[ERROR_LOG_LEVEL[systemError.code]](
    `${systemError.code} ${original instanceof Error ? original.message : systemError.message}`,
  );
  const localized = localizeError(systemError);
  return {
    message: localized.message,
    ...(formatted.locations && { locations: formatted.locations }),
    ...(formatted.path && { path: formatted.path }),
    extensions: { ...localized },
  };
}
