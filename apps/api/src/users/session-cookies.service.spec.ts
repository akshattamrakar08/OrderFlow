import type { Request, Response } from 'express';
import { COOKIE_SAME_SITE } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { COOKIE_NAME } from './enums/auth.enum';
import { SessionCookies } from './session-cookies.service';

function build(cookies: Partial<AppConfig['auth']['cookies']> = {}): SessionCookies {
  const config = {
    auth: { cookies: { secure: true, sameSite: COOKIE_SAME_SITE.STRICT, ...cookies } },
  } as AppConfig;
  return new SessionCookies(config);
}

function fakeResponse() {
  return { cookie: jest.fn(), clearCookie: jest.fn() };
}

describe('SessionCookies', () => {
  it('sets an httpOnly access cookie that lasts as long as the token', () => {
    const response = fakeResponse();
    build().set(response as unknown as Response, { accessToken: 'a', expiresInSeconds: 3600 });
    expect(response.cookie).toHaveBeenCalledTimes(1);
    expect(response.cookie).toHaveBeenCalledWith(COOKIE_NAME.ACCESS_TOKEN, 'a', {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 3_600_000,
    });
  });

  it('sets the refresh cookie for 30 days, sent only to /auth', () => {
    const response = fakeResponse();
    build().set(response as unknown as Response, {
      accessToken: 'a',
      refreshToken: 'r',
      expiresInSeconds: 60,
    });
    expect(response.cookie).toHaveBeenCalledWith(COOKIE_NAME.REFRESH_TOKEN, 'r', {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/auth',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  });

  it('follows the configuration for secure, same-site and domain', () => {
    const response = fakeResponse();
    build({ secure: false, sameSite: COOKIE_SAME_SITE.LAX, domain: 'example.com' }).set(
      response as unknown as Response,
      { accessToken: 'a', expiresInSeconds: 60 },
    );
    expect(response.cookie.mock.calls[0][2]).toMatchObject({
      secure: false,
      sameSite: 'lax',
      domain: 'example.com',
    });
  });

  it('clears both cookies with the same path, so the browser removes them', () => {
    const response = fakeResponse();
    build().clear(response as unknown as Response);
    expect(response.clearCookie).toHaveBeenCalledWith(
      COOKIE_NAME.ACCESS_TOKEN,
      expect.objectContaining({ path: '/', httpOnly: true }),
    );
    expect(response.clearCookie).toHaveBeenCalledWith(
      COOKIE_NAME.REFRESH_TOKEN,
      expect.objectContaining({ path: '/auth', httpOnly: true }),
    );
  });

  it('reads the tokens, ignoring missing, empty and non-string values', () => {
    const cookies = build();
    const request = (values?: Record<string, unknown>) =>
      ({ cookies: values }) as unknown as Request;
    expect(cookies.readAccessToken(request({ [COOKIE_NAME.ACCESS_TOKEN]: 'a' }))).toBe('a');
    expect(cookies.readRefreshToken(request({ [COOKIE_NAME.REFRESH_TOKEN]: 'r' }))).toBe('r');
    expect(cookies.readAccessToken(request({ [COOKIE_NAME.ACCESS_TOKEN]: '' }))).toBeUndefined();
    expect(
      cookies.readAccessToken(request({ [COOKIE_NAME.ACCESS_TOKEN]: { a: 1 } })),
    ).toBeUndefined();
    expect(cookies.readAccessToken(request())).toBeUndefined();
  });
});
