import { HttpErrorResponse } from '@angular/common/http';
import { messageOf } from './api-error';

describe('messageOf', () => {
  it('uses the server message', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: { code: 4002, status: 409, message: 'That email is already registered.' },
    });
    expect(messageOf(error)).toBe('That email is already registered.');
  });

  it('names the field for validation errors', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: {
        code: 1001,
        status: 400,
        message: 'Validation failed',
        details: [{ field: 'password', message: 'must be longer than 10 characters' }],
      },
    });
    expect(messageOf(error)).toBe('password: must be longer than 10 characters');
  });

  it('says when the server cannot be reached', () => {
    expect(messageOf(new HttpErrorResponse({ status: 0 }))).toContain('Cannot reach the server');
  });

  it('falls back for anything else', () => {
    expect(messageOf(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});
