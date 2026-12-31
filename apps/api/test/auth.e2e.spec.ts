import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { BEHAVIOUR_TYPE } from '@datastore';
import { JwtVerifier } from '@utility/auth';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { COOKIE_NAME } from '../src/users/enums/auth.enum';
import { IdentityProvider } from '../src/users/identity-provider/identity-provider';
import { UserSessionService } from '../src/users/user-session.service';
import { createTestApp } from './support/create-test-app';

const USER = {
  identityId: 80_000_000_000_100,
  cognitoSub: 'sub-1',
  persona: BEHAVIOUR_TYPE.CUSTOMER,
  profileId: 90_000_000_000_100,
};
const TOKENS = { accessToken: 'access-jwt', refreshToken: 'refresh-token', expiresInSeconds: 3600 };

function setCookies(response: request.Response): string[] {
  return (response.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
}

function cookieFor(name: COOKIE_NAME, value: string): string {
  return `${name}=${value}`;
}

describe('Sign-in and access over HTTP', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  const provider = {
    signIn: jest.fn(),
    refresh: jest.fn(),
    signOut: jest.fn(),
    revokeRefreshToken: jest.fn(),
  };
  const verifier = { verify: jest.fn() };
  const sessions = { resolve: jest.fn() };

  beforeAll(async () => {
    const testApp = await createTestApp({
      overrides: [
        { provide: IdentityProvider, useValue: provider },
        { provide: JwtVerifier, useValue: verifier },
        { provide: UserSessionService, useValue: sessions },
      ],
    });
    app = testApp.app;
    server = app.getHttpServer();
  });
  afterAll(() => app.close());

  beforeEach(() => {
    jest.resetAllMocks();
    verifier.verify.mockResolvedValue({ subject: 'sub-1', groups: ['customer'] });
    sessions.resolve.mockResolvedValue(USER);
    provider.signIn.mockResolvedValue(TOKENS);
    provider.refresh.mockResolvedValue({ accessToken: 'new-access', expiresInSeconds: 3600 });
    provider.signOut.mockResolvedValue(undefined);
  });

  describe('who may call what', () => {
    it('protects a route no module has declared, with no guard in any module', async () => {
      const anonymous = await request(server).get('/undeclared-route').expect(401);
      expect(anonymous.body.code).toBe(ERROR_CODE.AUTH_TOKEN_MISSING);
      const signedIn = await request(server)
        .get('/undeclared-route')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
        .expect(404);
      expect(signedIn.body.code).toBe(ERROR_CODE.NOT_FOUND);
      expect(verifier.verify).toHaveBeenCalledWith('access-jwt');
    });

    it('keeps health and login open', async () => {
      await request(server).get('/health').expect(200);
      await request(server)
        .post('/auth/login')
        .send({ identifier: 'ada@example.com', password: 'correct-horse-9' })
        .expect(200);
    });

    it('refuses an expired token with its own code', async () => {
      verifier.verify.mockRejectedValue(new DomainError(ERROR_CODE.AUTH_TOKEN_EXPIRED, 'expired'));
      const response = await request(server)
        .get('/undeclared-route')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'old'))
        .expect(401);
      expect(response.body.code).toBe(ERROR_CODE.AUTH_TOKEN_EXPIRED);
    });

    it('refuses a user who is disabled or unknown', async () => {
      sessions.resolve.mockRejectedValue(
        new DomainError(ERROR_CODE.AUTH_ACCOUNT_DISABLED, 'disabled'),
      );
      const response = await request(server)
        .get('/undeclared-route')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
        .expect(403);
      expect(response.body.code).toBe(ERROR_CODE.AUTH_ACCOUNT_DISABLED);
    });

    it('refuses a signed-in user of another kind on a route limited to customers', async () => {
      sessions.resolve.mockResolvedValue({ ...USER, persona: BEHAVIOUR_TYPE.SYSTEM });
      const response = await request(server)
        .get('/customers/me')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
        .expect(403);
      expect(response.body.code).toBe(ERROR_CODE.AUTH_ROLE_NOT_ALLOWED);
    });

    it('reads the token only from the cookie, never from a header', async () => {
      await request(server)
        .get('/undeclared-route')
        .set('Authorization', 'Bearer access-jwt')
        .expect(401);
      expect(verifier.verify).not.toHaveBeenCalled();
    });

    it('ignores the case and a trailing slash in the path, so a route cannot be reached around its rule', async () => {
      const response = await request(server).get('/CUSTOMERS/Me/').expect(401);
      expect(response.body.code).toBe(ERROR_CODE.AUTH_TOKEN_MISSING);
    });
  });

  describe('login', () => {
    it('sets an access and a refresh cookie that scripts cannot read, and returns no token', async () => {
      const response = await request(server)
        .post('/auth/login')
        .send({ identifier: 'ada@example.com', password: 'correct-horse-9' })
        .expect(200, { expiresInSeconds: 3600 });
      const [access, refresh] = setCookies(response);
      expect(access).toContain(`${COOKIE_NAME.ACCESS_TOKEN}=access-jwt`);
      expect(access).toMatch(/HttpOnly/);
      expect(access).toMatch(/SameSite=Strict/);
      expect(access).toMatch(/Path=\/(;|$)/);
      expect(access).toMatch(/Max-Age=3600/);
      expect(refresh).toContain(`${COOKIE_NAME.REFRESH_TOKEN}=refresh-token`);
      expect(refresh).toMatch(/HttpOnly/);
      expect(refresh).toMatch(/Path=\/auth/);
      expect(JSON.stringify(response.body)).not.toContain('access-jwt');
    });

    it('answers a wrong password or unknown user the same way', async () => {
      provider.signIn.mockRejectedValue(
        new DomainError(ERROR_CODE.AUTH_INVALID_CREDENTIALS, 'bad'),
      );
      const response = await request(server)
        .post('/auth/login')
        .send({ identifier: 'ada@example.com', password: 'wrong-password' })
        .expect(401);
      expect(response.body.code).toBe(ERROR_CODE.AUTH_INVALID_CREDENTIALS);
      expect(setCookies(response)).toEqual([]);
    });

    it('rejects a body without an identifier and password', async () => {
      const response = await request(server).post('/auth/login').send({}).expect(400);
      expect(response.body.code).toBe(ERROR_CODE.VALIDATION_FAILED);
      const fields = response.body.details.map((detail: { field: string }) => detail.field);
      expect([...new Set(fields)].sort()).toEqual(['identifier', 'password']);
    });
  });

  describe('refresh', () => {
    it('sets a new access cookie from the refresh cookie', async () => {
      const response = await request(server)
        .post('/auth/refresh')
        .set('Cookie', cookieFor(COOKIE_NAME.REFRESH_TOKEN, 'refresh-token'))
        .expect(200, { expiresInSeconds: 3600 });
      expect(provider.refresh).toHaveBeenCalledWith('refresh-token');
      expect(setCookies(response)).toHaveLength(1);
      expect(setCookies(response)[0]).toContain(`${COOKIE_NAME.ACCESS_TOKEN}=new-access`);
    });

    it('needs the refresh cookie', async () => {
      const response = await request(server).post('/auth/refresh').expect(401);
      expect(response.body.code).toBe(ERROR_CODE.AUTH_TOKEN_MISSING);
    });
  });

  describe('logout', () => {
    it('signs out at the provider and clears both cookies', async () => {
      const response = await request(server)
        .post('/auth/logout')
        .set('Cookie', [
          cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'),
          cookieFor(COOKIE_NAME.REFRESH_TOKEN, 'refresh-token'),
        ])
        .expect(204);
      expect(provider.signOut).toHaveBeenCalledWith('access-jwt');
      const cleared = setCookies(response);
      expect(cleared).toHaveLength(2);
      for (const cookie of cleared) {
        expect(cookie).toMatch(/Expires=Thu, 01 Jan 1970/);
      }
    });

    it('still clears the cookies when the provider fails, and when there is no session', async () => {
      provider.signOut.mockRejectedValue(new Error('provider down'));
      provider.revokeRefreshToken.mockResolvedValue(undefined);
      const failed = await request(server)
        .post('/auth/logout')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
        .expect(204);
      expect(setCookies(failed)).toHaveLength(2);
      await request(server).post('/auth/logout').expect(204);
    });
  });
});
