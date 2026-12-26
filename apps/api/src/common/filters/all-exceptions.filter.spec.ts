import { ArgumentsHost, BadRequestException, NotFoundException } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Span, trace } from '@opentelemetry/api';
import { ERROR_CODE } from '../enums/error.enum';
import { DomainError } from '../errors/domain.error';
import { AllExceptionsFilter } from './all-exceptions.filter';

function setup(type = 'http') {
  const reply = jest.fn();
  const filter = new AllExceptionsFilter({ httpAdapter: { reply } } as unknown as HttpAdapterHost);
  const response = {};
  const host = {
    getType: () => type,
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;
  return { filter, host, reply, response };
}

describe('AllExceptionsFilter', () => {
  afterEach(() => jest.restoreAllMocks());

  it('formats an HttpException', () => {
    const { filter, host, reply, response } = setup();
    filter.catch(new NotFoundException('order not found'), host);
    expect(reply).toHaveBeenCalledWith(
      response,
      { statusCode: 404, error: 'Not Found', message: 'order not found' },
      404,
    );
  });

  it('keeps every validation message', () => {
    const { filter, host, reply } = setup();
    filter.catch(new BadRequestException(['a must be a number', 'b is required']), host);
    expect(reply.mock.calls[0][1]).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: ['a must be a number', 'b is required'],
    });
  });

  it('maps a DomainError code to its HTTP status', () => {
    const { filter, host, reply } = setup();
    filter.catch(new DomainError(ERROR_CODE.CONFLICT, 'idempotency key reused'), host);
    expect(reply.mock.calls[0][1]).toEqual({
      statusCode: 409,
      error: 'Conflict',
      message: 'idempotency key reused',
    });
  });

  it('hides the details of unexpected errors', () => {
    const { filter, host, reply } = setup();
    jest.spyOn(filter['logger'], 'error').mockImplementation(() => undefined);
    filter.catch(new Error('SELECT * FROM secrets failed at line 3'), host);
    expect(reply.mock.calls[0][1]).toEqual({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
    });
  });

  it('leaves non-HTTP transports to format their own errors', () => {
    const { filter, host } = setup('graphql');
    const failure = new Error('boom');
    expect(() => filter.catch(failure, host)).toThrow(failure);
  });

  it('adds the trace id of the active span so the failure can be found in the logs', () => {
    const span = { spanContext: () => ({ traceId: 'abc123' }) } as unknown as Span;
    jest.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
    const { filter, host, reply } = setup();
    filter.catch(new NotFoundException('missing'), host);
    expect(reply.mock.calls[0][1]).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'missing',
      traceId: 'abc123',
    });
  });
});
