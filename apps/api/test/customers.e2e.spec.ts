import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { BEHAVIOUR_TYPE, USER_IDENTITY_STATUS } from '@datastore';
import { JwtVerifier } from '@utility/auth';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { CustomersService } from '../src/customers/customers.service';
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
const SESSION = { identityId: USER.identityId, cognitoSub: 'sub-1', customerId: USER.profileId };
const PROFILE = {
  id: SESSION.customerId,
  status: USER_IDENTITY_STATUS.ACTIVE,
  email: 'ada@example.com',
  phoneNumber: null,
  fullName: 'Ada Lovelace',
  dateOfBirth: null,
  locale: 'en-US',
  currencyCode: null,
  timeZone: null,
  marketingOptIn: false,
  notifyByEmail: true,
  notifyBySms: false,
};
const TOKENS = { accessToken: 'access-jwt', refreshToken: 'refresh-token', expiresInSeconds: 3600 };

function setCookies(response: request.Response): string[] {
  return (response.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
}

function cookieFor(name: COOKIE_NAME, value: string): string {
  return `${name}=${value}`;
}

describe('Customer lifecycle over HTTP', () => {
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
  const customers = {
    register: jest.fn(),
    confirm: jest.fn(),
    get: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  beforeAll(async () => {
    const testApp = await createTestApp({
      overrides: [
        { provide: IdentityProvider, useValue: provider },
        { provide: JwtVerifier, useValue: verifier },
        { provide: UserSessionService, useValue: sessions },
        { provide: CustomersService, useValue: customers },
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
    customers.get.mockResolvedValue(PROFILE);
  });

  describe('who may call what', () => {
    it.each([
      ['GET', '/customers/me'],
      ['PATCH', '/customers/me'],
      ['DELETE', '/customers/me'],
    ])('answers %s %s without a session with 3002', async (method, path) => {
      const response = await request(server)[method.toLowerCase() as 'get'](path).expect(401);
      expect(response.body).toMatchObject({ code: ERROR_CODE.AUTH_TOKEN_MISSING, status: 401 });
    });

    it('keeps health, registration, confirmation and login open', async () => {
      customers.register.mockResolvedValue(PROFILE.id);
      await request(server).get('/health').expect(200);
      await request(server)
        .post('/customers')
        .send({ email: 'ada@example.com', password: 'correct-horse-9', fullName: 'Ada' })
        .expect(201);
      await request(server)
        .post('/customers/confirm')
        .send({ identifier: 'ada@example.com', code: '123456' })
        .expect(204);
      await request(server)
        .post('/auth/login')
        .send({ identifier: 'ada@example.com', password: 'correct-horse-9' })
        .expect(200);
    });

    it('lets a session through and hands the customer to the controller', async () => {
      await request(server)
        .get('/customers/me')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
        .expect(200, PROFILE);
      expect(verifier.verify).toHaveBeenCalledWith('access-jwt');
      expect(customers.get).toHaveBeenCalledWith(SESSION);
    });

    it('refuses an expired or invalid token with its own code', async () => {
      verifier.verify.mockRejectedValue(new DomainError(ERROR_CODE.AUTH_TOKEN_EXPIRED, 'expired'));
      const response = await request(server)
        .get('/customers/me')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'old'))
        .expect(401);
      expect(response.body.code).toBe(ERROR_CODE.AUTH_TOKEN_EXPIRED);
    });

    it('refuses a user who is disabled or unknown', async () => {
      sessions.resolve.mockRejectedValue(
        new DomainError(ERROR_CODE.AUTH_ACCOUNT_DISABLED, 'disabled'),
      );
      const response = await request(server)
        .get('/customers/me')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
        .expect(403);
      expect(response.body.code).toBe(ERROR_CODE.AUTH_ACCOUNT_DISABLED);
    });

    it('refuses a suspended customer on every customer route', async () => {
      sessions.resolve.mockRejectedValue(
        new DomainError(ERROR_CODE.CUSTOMER_SUSPENDED, 'suspended'),
      );
      for (const method of ['get', 'patch', 'delete'] as const) {
        const response = await request(server)
          [method]('/customers/me')
          .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
          .expect(403);
        expect(response.body.code).toBe(ERROR_CODE.CUSTOMER_SUSPENDED);
      }
      expect(customers.get).not.toHaveBeenCalled();
    });

    it('refuses a signed-in user of another kind on the customer routes', async () => {
      sessions.resolve.mockResolvedValue({ ...USER, persona: BEHAVIOUR_TYPE.SYSTEM });
      for (const method of ['get', 'patch', 'delete'] as const) {
        const response = await request(server)
          [method]('/customers/me')
          .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
          .expect(403);
        expect(response.body.code).toBe(ERROR_CODE.AUTH_ROLE_NOT_ALLOWED);
      }
      expect(customers.get).not.toHaveBeenCalled();
    });

    it('protects a route no module has declared, with no guard in any module', async () => {
      const anonymous = await request(server).get('/orders').expect(401);
      expect(anonymous.body.code).toBe(ERROR_CODE.AUTH_TOKEN_MISSING);
      const signedIn = await request(server)
        .get('/orders')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
        .expect(404);
      expect(signedIn.body.code).toBe(ERROR_CODE.NOT_FOUND);
    });

    it('ignores the case and a trailing slash in the path, so a route cannot be reached around its rule', async () => {
      for (const path of ['/Customers/ME', '/customers/me/', '//customers//me']) {
        const response = await request(server).get(path);
        expect(response.status).not.toBe(200);
      }
      const response = await request(server).get('/CUSTOMERS/Me').expect(401);
      expect(response.body.code).toBe(ERROR_CODE.AUTH_TOKEN_MISSING);
    });

    it('keeps GraphQL open to anyone while it has only public operations', async () => {
      await request(server).post('/graphql').send({ query: '{ apiInfo { name } }' }).expect(400);
    });

    it('reads the token only from the cookie, never from a header', async () => {
      await request(server)
        .get('/customers/me')
        .set('Authorization', 'Bearer access-jwt')
        .expect(401);
      expect(verifier.verify).not.toHaveBeenCalled();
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

  describe('registration, update and delete', () => {
    it('validates the registration body', async () => {
      const response = await request(server)
        .post('/customers')
        .send({
          email: 'not-an-email',
          phoneNumber: '12345',
          password: 'short',
          currencyCode: 'nope',
        })
        .expect(400);
      expect(response.body.code).toBe(ERROR_CODE.VALIDATION_FAILED);
      expect(response.body.details.map((detail: { field: string }) => detail.field)).toEqual(
        expect.arrayContaining(['email', 'phoneNumber', 'password', 'fullName', 'currencyCode']),
      );
      expect(customers.register).not.toHaveBeenCalled();
    });

    it('registers a customer and answers with only the new id and status true', async () => {
      customers.register.mockResolvedValue(PROFILE.id);
      await request(server)
        .post('/customers')
        .send({
          email: 'ada@example.com',
          password: 'correct-horse-9',
          fullName: 'Ada Lovelace',
          locale: 'en-US',
          timeZone: 'Europe/London',
          marketingOptIn: false,
        })
        .expect(201, { id: String(PROFILE.id), status: true });
    });

    it('rejects fields a customer may not change, such as email, status and id', async () => {
      const response = await request(server)
        .patch('/customers/me')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
        .send({ email: 'other@example.com', status: 'ACTIVE', id: '1' })
        .expect(400);
      expect(response.body.details.map((detail: { field: string }) => detail.field).sort()).toEqual(
        ['email', 'id', 'status'],
      );
      expect(customers.update).not.toHaveBeenCalled();
    });

    it('updates the signed-in customer only, and answers with only status true', async () => {
      customers.update.mockResolvedValue(undefined);
      await request(server)
        .patch('/customers/me')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
        .send({ fullName: 'Ada King' })
        .expect(200, { status: true });
      expect(customers.update).toHaveBeenCalledWith(SESSION, { fullName: 'Ada King' });
    });

    it('deletes the signed-in customer, answers with only status true and clears the cookies', async () => {
      customers.delete.mockResolvedValue(undefined);
      const response = await request(server)
        .delete('/customers/me')
        .set('Cookie', cookieFor(COOKIE_NAME.ACCESS_TOKEN, 'access-jwt'))
        .expect(200, { status: true });
      expect(customers.delete).toHaveBeenCalledWith(SESSION);
      expect(setCookies(response)).toHaveLength(2);
    });
  });
});
