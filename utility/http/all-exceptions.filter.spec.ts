import { ArgumentsHost, BadRequestException, NotFoundException } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Span, trace } from '@opentelemetry/api';
import { DomainError, ERROR_CODE } from '../errors';
import { EN_US_ERROR_MESSAGES as MESSAGES } from '../i18n';
import { AllExceptionsFilter } from './all-exceptions.filter';

function setup(type = 'http') {
  const reply = jest.fn();
  const filter = new AllExceptionsFilter({ httpAdapter: { reply } } as unknown as HttpAdapterHost);
  const response = {};
  const host = {
    getType: () => type,
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;
  jest.spyOn(filter['logger'], 'warn').mockImplementation(() => undefined);
  jest.spyOn(filter['logger'], 'error').mockImplementation(() => undefined);
  return { filter, host, reply, response };
}

describe('AllExceptionsFilter', () => {
  afterEach(() => jest.restoreAllMocks());

  it('answers an HttpException in the system error shape', () => {
    const { filter, host, reply, response } = setup();
    filter.catch(new NotFoundException('order not found'), host);
    expect(reply).toHaveBeenCalledWith(
      response,
      {
        code: ERROR_CODE.NOT_FOUND,
        status: 404,
        message: MESSAGES[ERROR_CODE.NOT_FOUND],
        details: [{ message: 'order not found' }],
      },
      404,
    );
  });

  it('turns a list of validation messages into details', () => {
    const { filter, host, reply } = setup();
    filter.catch(new BadRequestException(['a must be a number', 'b is required']), host);
    expect(reply.mock.calls[0][1]).toEqual({
      code: ERROR_CODE.VALIDATION_FAILED,
      status: 400,
      message: MESSAGES[ERROR_CODE.VALIDATION_FAILED],
      details: [{ message: 'a must be a number' }, { message: 'b is required' }],
    });
  });

  it('answers a DomainError with its code, status and translated message, and logs the code with the thrown message', () => {
    const { filter, host, reply } = setup();
    filter.catch(new DomainError(ERROR_CODE.CONFLICT, 'idempotency key reused'), host);
    expect(reply.mock.calls[0][1]).toEqual({
      code: ERROR_CODE.CONFLICT,
      status: 409,
      message: MESSAGES[ERROR_CODE.CONFLICT],
    });
    expect(reply.mock.calls[0][2]).toBe(409);
    expect(filter['logger'].warn).toHaveBeenCalledWith(
      `${ERROR_CODE.CONFLICT} idempotency key reused`,
    );
  });

  it('hides the details of unexpected errors and logs them as errors', () => {
    const { filter, host, reply } = setup();
    filter.catch(new Error('SELECT * FROM secrets failed at line 3'), host);
    expect(reply.mock.calls[0][1]).toEqual({
      code: ERROR_CODE.INTERNAL_ERROR,
      status: 500,
      message: MESSAGES[ERROR_CODE.INTERNAL_ERROR],
    });
    expect(filter['logger'].error).toHaveBeenCalledWith(
      expect.stringContaining('SELECT * FROM secrets'),
    );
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
      code: ERROR_CODE.NOT_FOUND,
      status: 404,
      message: MESSAGES[ERROR_CODE.NOT_FOUND],
      details: [{ message: 'missing' }],
      traceId: 'abc123',
    });
  });
});
