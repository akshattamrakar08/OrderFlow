import { Span, trace } from '@opentelemetry/api';
import { GraphQLError } from 'graphql';
import { ERROR_CODE } from '../common/enums/error.enum';
import { DomainError } from '../common/errors/domain.error';
import { formatGraphQLError } from './graphql-error.formatter';

const wrap = (original: Error, code: string): { formatted: GraphQLError; error: GraphQLError } => {
  const error = new GraphQLError(original.message, { originalError: original, path: ['apiInfo'] });
  return { error, formatted: new GraphQLError(original.message, { extensions: { code } }) };
};

describe('formatGraphQLError', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps the message of a DomainError and adds its code', () => {
    const { formatted, error } = wrap(
      new DomainError(ERROR_CODE.NOT_FOUND, 'order not found'),
      'INTERNAL_SERVER_ERROR',
    );
    const result = formatGraphQLError(formatted.toJSON(), error);
    expect(result.message).toBe('order not found');
    expect(result.extensions?.code).toBe(ERROR_CODE.NOT_FOUND);
  });

  it('masks unexpected errors', () => {
    const { formatted, error } = wrap(new Error('SELECT secrets failed'), 'INTERNAL_SERVER_ERROR');
    expect(formatGraphQLError(formatted.toJSON(), error)).toEqual({
      message: 'Internal server error',
      extensions: { code: ERROR_CODE.INTERNAL_ERROR },
    });
  });

  it('leaves client errors (validation, syntax) unchanged', () => {
    const formatted = new GraphQLError('Cannot query field "x"', {
      extensions: { code: 'GRAPHQL_VALIDATION_FAILED' },
    }).toJSON();
    expect(formatGraphQLError(formatted, new GraphQLError('x'))).toEqual(formatted);
  });

  it('adds the trace id of the active span to the error extensions', () => {
    const span = { spanContext: () => ({ traceId: 'abc123' }) } as unknown as Span;
    jest.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
    const { formatted, error } = wrap(new Error('boom'), 'INTERNAL_SERVER_ERROR');
    expect(formatGraphQLError(formatted.toJSON(), error).extensions).toEqual({
      code: ERROR_CODE.INTERNAL_ERROR,
      traceId: 'abc123',
    });
  });
});
