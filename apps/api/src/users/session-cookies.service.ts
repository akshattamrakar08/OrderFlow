import { Inject, Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import { AppConfig } from '../config/interfaces/app-config.interface';
import {
  ACCESS_COOKIE_PATH,
  REFRESH_COOKIE_MAX_AGE_SECONDS,
  REFRESH_COOKIE_PATH,
} from './constants/auth.constant';
import { COOKIE_NAME } from './enums/auth.enum';
import type { TokenSet } from './interfaces/auth.interface';

const MILLISECONDS_PER_SECOND = 1000;

/**
 * The session lives in two cookies the server sets and the browser sends back on its own:
 * - `orderflow_access`, the short-lived access token, sent to every route.
 * - `orderflow_refresh`, the long-lived refresh token, sent only to `/auth`, so it is not
 *   exposed to the rest of the API.
 * Both are HttpOnly (scripts cannot read them, so a script injected into a page cannot steal the
 * session), Secure (HTTPS only) and SameSite=Strict (other sites cannot make the browser send
 * them, which is what stops cross-site request forgery). The API accepts the token from the
 * cookie only, never from a header.
 */
@Injectable()
export class SessionCookies {
  constructor(@Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig) {}

  set(response: Response, tokens: TokenSet): void {
    response.cookie(
      COOKIE_NAME.ACCESS_TOKEN,
      tokens.accessToken,
      this.options(ACCESS_COOKIE_PATH, tokens.expiresInSeconds),
    );
    if (tokens.refreshToken) {
      response.cookie(
        COOKIE_NAME.REFRESH_TOKEN,
        tokens.refreshToken,
        this.options(REFRESH_COOKIE_PATH, REFRESH_COOKIE_MAX_AGE_SECONDS),
      );
    }
  }

  clear(response: Response): void {
    response.clearCookie(COOKIE_NAME.ACCESS_TOKEN, this.options(ACCESS_COOKIE_PATH));
    response.clearCookie(COOKIE_NAME.REFRESH_TOKEN, this.options(REFRESH_COOKIE_PATH));
  }

  readAccessToken(request: Request): string | undefined {
    return this.read(request, COOKIE_NAME.ACCESS_TOKEN);
  }

  /** For a connection that is upgraded to a WebSocket, which no cookie parser has seen. */
  readAccessTokenFromHeader(header: string | undefined): string | undefined {
    const pair = header
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE_NAME.ACCESS_TOKEN}=`));
    const value = pair?.slice(COOKIE_NAME.ACCESS_TOKEN.length + 1);
    return value ? decodeURIComponent(value) : undefined;
  }

  readRefreshToken(request: Request): string | undefined {
    return this.read(request, COOKIE_NAME.REFRESH_TOKEN);
  }

  private read(request: Request, name: COOKIE_NAME): string | undefined {
    const value = (request.cookies as Record<string, unknown> | undefined)?.[name];
    return typeof value === 'string' && value.length > 0 ? value : undefined;
  }

  private options(path: string, maxAgeSeconds?: number): CookieOptions {
    const { secure, sameSite, domain } = this.config.auth.cookies;
    return {
      httpOnly: true,
      secure,
      sameSite,
      path,
      ...(domain && { domain }),
      ...(maxAgeSeconds !== undefined && { maxAge: maxAgeSeconds * MILLISECONDS_PER_SECOND }),
    };
  }
}
