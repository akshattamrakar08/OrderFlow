import { ApolloServerErrorCode, unwrapResolverError } from '@apollo/server/errors';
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
  const original = unwrapResolverError(error);
  if (original instanceof DomainError) {
    return { ...formatted, extensions: { ...formatted.extensions, code: original.code } };
  }
  if (formatted.extensions?.code === ApolloServerErrorCode.INTERNAL_SERVER_ERROR) {
    return { message: INTERNAL_MESSAGE, extensions: { code: ERROR_CODE.INTERNAL_ERROR } };
  }
  return formatted;
}
