// Runs the real app against the local Floci (Cognito) and MySQL. Run with `yarn test:integration`.
process.env.LOG_LEVEL = 'silent';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq, inArray, like, or, sql } from 'drizzle-orm';
import request from 'supertest';
import type { DatabaseConnection } from '@datastore';
import {
  BEHAVIOUR_TYPE,
  CUSTOMER_STATUS,
  SYSTEM_COMPONENT,
  USER_IDENTITY_STATUS,
} from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { DrizzleDatabaseConnection } from '../../../datastore/drizzle/client';
import { customers } from '../../../datastore/drizzle/schema/customers.schema';
import { userIdentities } from '../../../datastore/drizzle/schema/user-identities.schema';
import { userIdentityAssociations } from '../../../datastore/drizzle/schema/user-identity-associations.schema';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { COOKIE_NAME } from '../src/users/enums/auth.enum';
import { DATASTORE_TOKEN } from '../src/datastore/enums/datastore.enum';

const MARKER = 'it-lifecycle';
const PASSWORD = 'Correct-horse-9';
const PHONE_PREFIX = '+1555';

function cookiesOf(response: request.Response): Record<string, string> {
  const raw = (response.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  return Object.fromEntries(
    raw.map((cookie) => {
      const [pair] = cookie.split(';');
      const index = pair.indexOf('=');
      return [pair.slice(0, index), pair.slice(index + 1)];
    }),
  );
}

function rawCookies(response: request.Response): string[] {
  return (response.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
}

const cookieHeader = (values: Record<string, string>): string =>
  Object.entries(values)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');

describe('customer lifecycle (integration: real Cognito on Floci, real MySQL)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let connection: DrizzleDatabaseConnection;
  let database: DatabaseConnection;
  const email = `${MARKER}-${Date.now()}@example.com`;
  let session: Record<string, string> = {};
  let firstRefreshCookie: Record<string, string> = {};
  let customerId: number;

  const identityRows = () =>
    connection.db.select().from(userIdentities).where(eq(userIdentities.email, email));
  const allTestIdentityRows = () =>
    connection.db
      .select()
      .from(userIdentities)
      .where(
        or(
          like(userIdentities.email, `${MARKER}-%`),
          like(userIdentities.phoneNumber, `${PHONE_PREFIX}%`),
        ),
      );

  beforeAll(async () => {
    process.env.COGNITO_AUTO_CONFIRM = 'true';
    process.env.OUTBOX_POLL_INTERVAL_SECONDS = '0';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    database = app.get<DatabaseConnection>(DATASTORE_TOKEN.DATABASE);
    connection = database as unknown as DrizzleDatabaseConnection;
  });

  afterAll(async () => {
    try {
      const ids = (await allTestIdentityRows()).map((row) => row.id);
      if (ids.length > 0) {
        // Identities point at themselves once they have edited their own data, so the delete
        // has to run with foreign key checks off, on one connection.
        await connection.db.transaction(async (transaction) => {
          await transaction.execute(sql`SET FOREIGN_KEY_CHECKS = 0`);
          await transaction
            .delete(userIdentityAssociations)
            .where(inArray(userIdentityAssociations.userIdentityId, ids));
          await transaction
            .delete(customers)
            .where(
              or(
                inArray(customers.createdBy, ids),
                inArray(customers.updatedBy, ids),
                inArray(customers.deletedBy, ids),
              ),
            );
          await transaction.delete(userIdentities).where(inArray(userIdentities.id, ids));
          await transaction.execute(sql`SET FOREIGN_KEY_CHECKS = 1`);
        });
      }
    } finally {
      await app.close();
    }
  });

  it('refuses the customer endpoints without a session', async () => {
    const response = await request(server).get('/customers/me').expect(401);
    expect(response.body).toMatchObject({ code: ERROR_CODE.AUTH_TOKEN_MISSING });
  });

  it('registers a customer, saving the identity, the customer and their link as the API', async () => {
    const response = await request(server)
      .post('/customers/register')
      .send({
        email,
        password: PASSWORD,
        fullName: 'Ada Lovelace',
        locale: 'en-US',
        timeZone: 'Europe/London',
      })
      .expect(201);
    expect(response.body).toEqual({ id: expect.stringMatching(/^\d+$/), status: true });
    customerId = Number(response.body.id);
    expect(await database.dao.customers.getById(customerId)).toMatchObject({
      marketingOptIn: false,
      notifyByEmail: true,
    });

    const [identity] = await identityRows();
    const apiUser = await database.dao.systemUsers.getByComponent(SYSTEM_COMPONENT.API);
    const apiLink = await database.dao.userIdentityAssociations.getByResource(
      BEHAVIOUR_TYPE.SYSTEM,
      apiUser!.id,
    );
    expect(identity).toMatchObject({
      status: USER_IDENTITY_STATUS.ACTIVE,
      createdBy: apiLink!.userIdentityId,
      deletedAt: null,
    });
    expect(identity.cognitoSub).toMatch(/^[0-9a-f-]{36}$/);
    const link = await database.dao.userIdentityAssociations.getByIdentityAndType(
      identity.id,
      BEHAVIOUR_TYPE.CUSTOMER,
    );
    expect(link?.resourceId).toBe(customerId);
  });

  it('refuses the same email twice, with one clear error', async () => {
    const response = await request(server)
      .post('/customers/register')
      .send({ email: email.toUpperCase(), password: PASSWORD, fullName: 'Ada Again' })
      .expect(409);
    expect(response.body).toMatchObject({ code: ERROR_CODE.USER_EMAIL_TAKEN, status: 409 });
    expect(await identityRows()).toHaveLength(1);
  });

  it('rejects a weak password and leaves nothing behind in the database or at Cognito', async () => {
    const weak = `${MARKER}-weak-${Date.now()}@example.com`;
    const response = await request(server)
      .post('/customers/register')
      .send({ email: weak, password: 'alllowercase', fullName: 'Weak' })
      .expect(400);
    expect(response.body).toMatchObject({ code: ERROR_CODE.VALIDATION_FAILED });
    expect(response.body.details[0].field).toBe('password');
    expect(await database.dao.userIdentities.getByEmail(weak)).toBeUndefined();
    await request(server)
      .post('/auth/login')
      .send({ identifier: weak, password: 'alllowercase' })
      .expect(401);
  });

  it('answers a wrong password and an unknown user in the same way', async () => {
    const wrong = await request(server)
      .post('/auth/login')
      .send({ identifier: email, password: 'Wrong-password-1' })
      .expect(401);
    const unknown = await request(server)
      .post('/auth/login')
      .send({ identifier: `${MARKER}-nobody@example.com`, password: 'Wrong-password-1' })
      .expect(401);
    expect(wrong.body.code).toBe(ERROR_CODE.AUTH_INVALID_CREDENTIALS);
    expect(unknown.body.code).toBe(ERROR_CODE.AUTH_INVALID_CREDENTIALS);
    expect(rawCookies(wrong)).toEqual([]);
  });

  it('logs in with httpOnly, secure, same-site cookies and no token in the body', async () => {
    const response = await request(server)
      .post('/auth/login')
      .send({ identifier: email, password: PASSWORD })
      .expect(200);
    expect(response.body).toEqual({ expiresInSeconds: expect.any(Number) });
    const [access, refresh] = rawCookies(response);
    for (const cookie of [access, refresh]) {
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/Secure/);
      expect(cookie).toMatch(/SameSite=Strict/);
    }
    expect(access).toMatch(/Path=\/(;|$)/);
    expect(refresh).toMatch(/Path=\/auth/);
    session = cookiesOf(response);
    firstRefreshCookie = { [COOKIE_NAME.REFRESH_TOKEN]: session[COOKIE_NAME.REFRESH_TOKEN] };
    expect(Object.keys(session).sort()).toEqual(
      [COOKIE_NAME.ACCESS_TOKEN, COOKIE_NAME.REFRESH_TOKEN].sort(),
    );
    expect(JSON.stringify(response.body)).not.toContain(session[COOKIE_NAME.ACCESS_TOKEN]);
  });

  it('returns the signed-in customer, and refuses a tampered token', async () => {
    const response = await request(server)
      .get('/customers/me')
      .set('Cookie', cookieHeader(session))
      .expect(200);
    expect(response.body).toMatchObject({
      id: String(customerId),
      email,
      fullName: 'Ada Lovelace',
    });
    const tampered = {
      ...session,
      [COOKIE_NAME.ACCESS_TOKEN]: `${session[COOKIE_NAME.ACCESS_TOKEN].slice(0, -4)}AAAA`,
    };
    const refused = await request(server)
      .get('/customers/me')
      .set('Cookie', cookieHeader(tampered))
      .expect(401);
    expect(refused.body.code).toBe(ERROR_CODE.AUTH_TOKEN_INVALID);
  });

  it('updates the customer, recording the customer as the one who changed it', async () => {
    await request(server)
      .post('/customers/me/update')
      .set('Cookie', cookieHeader(session))
      .send({
        fullName: 'Ada King',
        currencyCode: 'GBP',
        dateOfBirth: '1990-04-12',
        marketingOptIn: true,
        notifyBySms: true,
      })
      .expect(200, { status: true });
    const me = await request(server)
      .get('/customers/me')
      .set('Cookie', cookieHeader(session))
      .expect(200);
    expect(me.body).toMatchObject({
      fullName: 'Ada King',
      currencyCode: 'GBP',
      dateOfBirth: '1990-04-12',
      marketingOptIn: true,
      notifyBySms: true,
      notifyByEmail: true,
      email,
    });
    const [identity] = await identityRows();
    expect(identity).toMatchObject({ fullName: 'Ada King', updatedBy: identity.id });
    const customer = await database.dao.customers.getById(customerId);
    expect(customer).toMatchObject({ marketingOptIn: true, updatedBy: identity.id });
  });

  it('will not let a customer change their email, status or id', async () => {
    const response = await request(server)
      .post('/customers/me/update')
      .set('Cookie', cookieHeader(session))
      .send({ email: 'other@example.com', status: 'DISABLED' })
      .expect(400);
    expect(response.body.code).toBe(ERROR_CODE.VALIDATION_FAILED);
    const [identity] = await identityRows();
    expect(identity).toMatchObject({ email, status: USER_IDENTITY_STATUS.ACTIVE });
  });

  it('issues a new access cookie from the refresh cookie', async () => {
    const response = await request(server)
      .post('/auth/refresh')
      .set('Cookie', cookieHeader(firstRefreshCookie))
      .expect(200);
    const refreshed = cookiesOf(response);
    expect(Object.keys(refreshed)).toEqual([COOKIE_NAME.ACCESS_TOKEN]);
    await request(server)
      .get('/customers/me')
      .set(
        'Cookie',
        cookieHeader({ [COOKIE_NAME.ACCESS_TOKEN]: refreshed[COOKIE_NAME.ACCESS_TOKEN] }),
      )
      .expect(200);
  });

  it('logs out: clears the cookies, and the old refresh token stops working', async () => {
    const response = await request(server)
      .post('/auth/logout')
      .set('Cookie', cookieHeader(session))
      .expect(204);
    const cleared = rawCookies(response);
    expect(cleared).toHaveLength(2);
    for (const cookie of cleared) {
      expect(cookie).toMatch(/Expires=Thu, 01 Jan 1970/);
    }
    const refused = await request(server)
      .post('/auth/refresh')
      .set('Cookie', cookieHeader(firstRefreshCookie))
      .expect(401);
    expect(refused.body.code).toBe(ERROR_CODE.AUTH_TOKEN_INVALID);
  });

  it('deletes the customer: soft deletes every row, keeps the data, and blocks sign-in', async () => {
    const login = await request(server)
      .post('/auth/login')
      .send({ identifier: email, password: PASSWORD })
      .expect(200);
    session = cookiesOf(login);
    const response = await request(server)
      .post('/customers/me/delete')
      .set('Cookie', cookieHeader(session))
      .expect(200, { status: true });
    expect(rawCookies(response)).toHaveLength(2);

    const [identity] = await identityRows();
    expect(identity).toMatchObject({
      email,
      status: USER_IDENTITY_STATUS.DELETED,
      deletedBy: identity.id,
    });
    const [customerRow] = await connection.db
      .select()
      .from(customers)
      .where(inArray(customers.id, [customerId]));
    expect(customerRow).toMatchObject({
      status: CUSTOMER_STATUS.DELETED,
      deletedBy: identity.id,
    });
    expect(identity.deletedAt).toBeInstanceOf(Date);
    expect(await database.dao.userIdentities.getById(identity.id)).toBeUndefined();
    expect(await database.dao.customers.getById(customerId)).toBeUndefined();
    expect(
      await database.dao.userIdentityAssociations.getByIdentityAndType(
        identity.id,
        BEHAVIOUR_TYPE.CUSTOMER,
      ),
    ).toBeUndefined();

    const stale = await request(server)
      .get('/customers/me')
      .set('Cookie', cookieHeader(session))
      .expect(401);
    expect(stale.body.code).toBe(ERROR_CODE.AUTH_TOKEN_INVALID);
    const blocked = await request(server)
      .post('/auth/login')
      .send({ identifier: email, password: PASSWORD })
      .expect(401);
    expect(blocked.body.code).toBe(ERROR_CODE.AUTH_INVALID_CREDENTIALS);
  });

  it('lets the same email register again once the first customer is deleted', async () => {
    const response = await request(server)
      .post('/customers/register')
      .send({ email, password: PASSWORD, fullName: 'Ada Returns' })
      .expect(201);
    expect(Number(response.body.id)).not.toBe(customerId);
    const rows = await identityRows();
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.deletedAt === null)).toHaveLength(1);
  });

  it('registers with an email and an optional phone number, and signs in with the email', async () => {
    const phoneNumber = `${PHONE_PREFIX}${String(Date.now()).slice(-7)}`;
    const withPhone = `${MARKER}-phone-${Date.now()}@example.com`;
    const registered = await request(server)
      .post('/customers/register')
      .send({ email: withPhone, phoneNumber, password: PASSWORD, fullName: 'Has Phone' });
    expect(registered.status).toBe(201);
    expect(registered.body).toEqual({ id: expect.stringMatching(/^\d+$/), status: true });
    const login = await request(server)
      .post('/auth/login')
      .send({ identifier: withPhone, password: PASSWORD })
      .expect(200);
    const me = await request(server)
      .get('/customers/me')
      .set('Cookie', cookieHeader(cookiesOf(login)))
      .expect(200);
    expect(me.body).toMatchObject({ phoneNumber, email: withPhone });
    await request(server)
      .post('/customers/me/delete')
      .set('Cookie', cookieHeader(cookiesOf(login)))
      .expect(200, { status: true });
  });

  it('needs an email to register', async () => {
    const response = await request(server)
      .post('/customers/register')
      .send({ phoneNumber: `${PHONE_PREFIX}1234567`, password: PASSWORD, fullName: 'No Email' })
      .expect(400);
    expect(response.body).toMatchObject({ code: ERROR_CODE.VALIDATION_FAILED });
  });
});
