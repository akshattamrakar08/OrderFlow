import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DomainError } from './domain.error';
import { ERROR_CODE } from './error.enum';
import { toSystemError } from './to-system-error';

describe('toSystemError', () => {
  it('keeps the code, message and details of a DomainError and gives it its HTTP status', () => {
    const details = [{ field: 'email', message: 'already registered' }];
    expect(
      toSystemError(new DomainError(ERROR_CODE.CUSTOMER_EMAIL_TAKEN, 'Email taken', details)),
    ).toEqual({
      code: ERROR_CODE.CUSTOMER_EMAIL_TAKEN,
      status: 409,
      message: 'Email taken',
      details,
    });
  });

  it('leaves details out when there are none', () => {
    expect(toSystemError(new DomainError(ERROR_CODE.NOT_FOUND, 'missing'))).not.toHaveProperty(
      'details',
    );
  });

  it('maps an HttpException by its status', () => {
    expect(toSystemError(new NotFoundException('nope'))).toEqual({
      code: ERROR_CODE.NOT_FOUND,
      status: 404,
      message: 'nope',
      details: [{ message: 'nope' }],
    });
  });

  it('reports a list of messages as validation details', () => {
    expect(toSystemError(new BadRequestException(['a is required']))).toEqual({
      code: ERROR_CODE.VALIDATION_FAILED,
      status: 400,
      message: 'Request validation failed',
      details: [{ message: 'a is required' }],
    });
  });

  it('answers anything else as an internal error without its message', () => {
    expect(toSystemError(new Error('SELECT secrets'))).toEqual({
      code: ERROR_CODE.INTERNAL_ERROR,
      status: 500,
      message: 'Internal server error',
    });
  });

  it('adds the trace id when there is one', () => {
    expect(toSystemError(new Error('x'), 'abc').traceId).toBe('abc');
    expect(toSystemError(new Error('x'))).not.toHaveProperty('traceId');
  });
});
