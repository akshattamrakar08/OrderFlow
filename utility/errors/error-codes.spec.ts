import { ERROR_CODE } from './error.enum';
import { ERROR_HTTP_STATUS, errorCodeForStatus } from './error-http-status.constant';
import { ERROR_LOG_LEVEL } from './error-log-level.constant';

describe('ERROR_CODE', () => {
  const codes = Object.values(ERROR_CODE).filter(
    (value): value is ERROR_CODE => typeof value === 'number',
  );

  it('gives every error its own four-digit number', () => {
    expect(codes.length).toBeGreaterThan(0);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) {
      expect(code).toBeGreaterThanOrEqual(1000);
      expect(code).toBeLessThanOrEqual(9999);
    }
  });

  it('defines an HTTP status and a log level for every code', () => {
    for (const code of codes) {
      expect(ERROR_HTTP_STATUS[code]).toEqual(expect.any(Number));
      expect(['warn', 'error']).toContain(ERROR_LOG_LEVEL[code]);
    }
  });

  it('turns an HTTP status into the general code', () => {
    expect(errorCodeForStatus(400)).toBe(ERROR_CODE.INVALID_REQUEST);
    expect(errorCodeForStatus(422)).toBe(ERROR_CODE.INVALID_REQUEST);
    expect(errorCodeForStatus(401)).toBe(ERROR_CODE.UNAUTHORIZED);
    expect(errorCodeForStatus(404)).toBe(ERROR_CODE.NOT_FOUND);
    expect(errorCodeForStatus(503)).toBe(ERROR_CODE.SERVICE_UNAVAILABLE);
    expect(errorCodeForStatus(500)).toBe(ERROR_CODE.INTERNAL_ERROR);
  });
});
