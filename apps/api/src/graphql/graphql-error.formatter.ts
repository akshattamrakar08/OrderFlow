import { ApolloServerErrorCode, unwrapResolverError } from '@apollo/server/errors';
import { trace } from '@opentelemetry/api';
import { GraphQLFormattedError } from 'graphql';
import { ERROR_CODE } from '../common/enums/error.enum';
import { DomainError } from '../common/errors/domain.error';

const INTERNAL_MESSAGE = 'Internal server error';

/**
 * Same rules as the REST filter: business errors keep their message and carry their code;
 * unexpected errors are masked so internals never leak.
 */
export function formatGraphQLError(
  formatted: GraphQLFormattedError,
  error: unknown,
): GraphQLFormattedError {
  const traceId = trace.getActiveSpan()?.spanContext().traceId;
  const withTrace = (result: GraphQLFormattedError): GraphQLFormattedError =>
    traceId ? { ...result, extensions: { ...result.extensions, traceId } } : result;

  const original = unwrapResolverError(error);
  if (original instanceof DomainError) {
    return withTrace({
      ...formatted,
      extensions: { ...formatted.extensions, code: original.code },
    });
  }
  if (formatted.extensions?.code === ApolloServerErrorCode.INTERNAL_SERVER_ERROR) {
    return withTrace({
      message: INTERNAL_MESSAGE,
      extensions: { code: ERROR_CODE.INTERNAL_ERROR },
    });
  }
  return withTrace(formatted);
}
