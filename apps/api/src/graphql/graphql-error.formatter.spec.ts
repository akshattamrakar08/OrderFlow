import { unwrapResolverError } from '@apollo/server/errors';
import { Span, trace } from '@opentelemetry/api';
import { GraphQLError } from 'graphql';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { EN_US_ERROR_MESSAGES as MESSAGES } from '@utility/i18n';
import { formatGraphQLError } from './graphql-error.formatter';

const wrap = (original: Error, code: string): { formatted: GraphQLError; error: GraphQLError } => {
  const error = new GraphQLError(original.message, { originalError: original, path: ['apiInfo'] });
  return { error, formatted: new GraphQLError(original.message, { extensions: { code } }) };
};

describe('formatGraphQLError', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('puts the system error in the extensions: code, status, message and details', () => {
    const details = [{ field: 'email', message: 'already registered' }];
    const { formatted, error } = wrap(
      new DomainError(ERROR_CODE.CUSTOMER_EMAIL_TAKEN, 'Email taken', details),
      'INTERNAL_SERVER_ERROR',
    );
    const result = formatGraphQLError(formatted.toJSON(), error);
    expect(result.message).toBe(MESSAGES[ERROR_CODE.CUSTOMER_EMAIL_TAKEN]);
    expect(result.extensions).toEqual({
      code: ERROR_CODE.CUSTOMER_EMAIL_TAKEN,
      status: 409,
      message: MESSAGES[ERROR_CODE.CUSTOMER_EMAIL_TAKEN],
      details,
    });
  });

  it('masks unexpected errors', () => {
    const { formatted, error } = wrap(new Error('SELECT secrets failed'), 'INTERNAL_SERVER_ERROR');
    expect(formatGraphQLError(formatted.toJSON(), error)).toEqual({
      message: MESSAGES[ERROR_CODE.INTERNAL_ERROR],
      extensions: {
        code: ERROR_CODE.INTERNAL_ERROR,
        status: 500,
        message: MESSAGES[ERROR_CODE.INTERNAL_ERROR],
      },
    });
  });

  it('reports client errors (validation, syntax) as invalid requests, keeping their text in details', () => {
    const formatted = new GraphQLError('Cannot query field "x"', {
      extensions: { code: 'GRAPHQL_VALIDATION_FAILED' },
    }).toJSON();
    const result = formatGraphQLError(formatted, new GraphQLError('x'));
    expect(result.message).toBe(MESSAGES[ERROR_CODE.INVALID_REQUEST]);
    expect(result.extensions).toEqual({
      code: ERROR_CODE.INVALID_REQUEST,
      status: 400,
      message: MESSAGES[ERROR_CODE.INVALID_REQUEST],
      details: [{ message: 'Cannot query field "x"' }],
    });
  });

  it('keeps the path and locations of the failing field', () => {
    const { error } = wrap(new DomainError(ERROR_CODE.NOT_FOUND, 'gone'), 'INTERNAL_SERVER_ERROR');
    const formatted = new GraphQLError('gone', {
      path: ['customer'],
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    }).toJSON();
    expect(formatGraphQLError(formatted, error).path).toEqual(['customer']);
  });

  it('adds the trace id of the active span to the error extensions', () => {
    const span = { spanContext: () => ({ traceId: 'abc123' }) } as unknown as Span;
    jest.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
    const { formatted, error } = wrap(new Error('boom'), 'INTERNAL_SERVER_ERROR');
    expect(formatGraphQLError(formatted.toJSON(), error).extensions?.traceId).toBe('abc123');
  });

  it('is the same system error the REST filter sends for the same failure', () => {
    const failure = new DomainError(ERROR_CODE.NOT_FOUND, 'order not found');
    const { formatted, error } = wrap(failure, 'INTERNAL_SERVER_ERROR');
    expect(unwrapResolverError(error)).toBe(failure);
    expect(formatGraphQLError(formatted.toJSON(), error).extensions).toEqual({
      code: ERROR_CODE.NOT_FOUND,
      status: 404,
      message: MESSAGES[ERROR_CODE.NOT_FOUND],
    });
  });
});
