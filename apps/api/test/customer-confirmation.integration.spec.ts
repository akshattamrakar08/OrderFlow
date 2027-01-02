// Runs the real app against the local Floci (Cognito) and MySQL, with the confirmation code
// sent by email. The email is captured instead of sent. Run with `yarn test:integration`.
process.env.LOG_LEVEL = 'silent';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq, inArray, like, sql } from 'drizzle-orm';
import request from 'supertest';
import type { DatabaseConnection } from '@datastore';
import {
  OUTBOX_EVENT_TYPE,
  RESOURCE_TYPE,
  USER_IDENTITY_STATUS,
  VERIFICATION_STATUS,
} from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { DrizzleDatabaseConnection } from '../../../datastore/drizzle/client';
import { customers } from '../../../datastore/drizzle/schema/customers.schema';
import { outboxEventLogs } from '../../../datastore/drizzle/schema/outbox-event-logs.schema';
import { outboxEvents } from '../../../datastore/drizzle/schema/outbox-events.schema';
import { userIdentities } from '../../../datastore/drizzle/schema/user-identities.schema';
import { userIdentityAssociations } from '../../../datastore/drizzle/schema/user-identity-associations.schema';
import { verificationChallenges } from '../../../datastore/drizzle/schema/verification-challenges.schema';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { DATASTORE_TOKEN } from '../src/datastore/enums/datastore.enum';
import { EMAIL_TRANSPORT } from '../src/notifications/channels/email/email.enum';
import type { EmailMessage } from '../src/notifications/channels/email/email.interface';
import { MessageConsumer } from '../src/messaging/message-consumer.service';
import { NotificationMessageHandler } from '../src/notifications/notification-message.handler';
import { OutboxPublisher } from '../src/outbox/outbox-publisher.service';

const MARKER = 'it-confirm';
const PASSWORD = 'Correct-horse-9';

describe('confirming an email with a one-time code (integration: Floci, MySQL, captured email)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let connection: DrizzleDatabaseConnection;
  let database: DatabaseConnection;
  let deliver: () => Promise<void>;
  const sent: EmailMessage[] = [];
  const email = `${MARKER}-${Date.now()}@example.com`;
  let identityId: number;

  const eventsOf = (type: OUTBOX_EVENT_TYPE) =>
    connection.db
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.resourceId, identityId))
      .then((rows) => rows.filter((row) => row.type === type));
  const codeIn = (message: EmailMessage) => /\b(\d{6})\b/.exec(message.subject)?.[1] as string;

  beforeAll(async () => {
    process.env.COGNITO_AUTO_CONFIRM = 'false';
    process.env.OUTBOX_POLL_INTERVAL_SECONDS = '0';
    process.env.MESSAGE_BROKER = 'MEMORY';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EMAIL_TRANSPORT)
      .useValue({
        send: (message: EmailMessage) => {
          sent.push(message);
          return Promise.resolve();
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    database = app.get<DatabaseConnection>(DATASTORE_TOKEN.DATABASE);
    connection = database as unknown as DrizzleDatabaseConnection;
    const publisher = app.get(OutboxPublisher);
    const consumer = app.get(MessageConsumer);
    const handler = app.get(NotificationMessageHandler);
    deliver = async () => {
      await publisher.publish();
      await consumer.poll(handler);
    };
  });

  afterAll(async () => {
    try {
      const identities = await connection.db
        .select()
        .from(userIdentities)
        .where(like(userIdentities.email, `${MARKER}-%`));
      const ids = identities.map((row) => row.id);
      if (ids.length > 0) {
        await connection.db.transaction(async (transaction) => {
          await transaction.execute(sql`SET FOREIGN_KEY_CHECKS = 0`);
          const events = await transaction
            .select({ id: outboxEvents.id })
            .from(outboxEvents)
            .where(inArray(outboxEvents.resourceId, ids));
          if (events.length > 0) {
            await transaction.delete(outboxEventLogs).where(
              inArray(
                outboxEventLogs.outboxEventId,
                events.map((row) => row.id),
              ),
            );
          }
          await transaction.delete(outboxEvents).where(inArray(outboxEvents.resourceId, ids));
          await transaction
            .delete(verificationChallenges)
            .where(inArray(verificationChallenges.resourceId, ids));
          await transaction
            .delete(userIdentityAssociations)
            .where(inArray(userIdentityAssociations.userIdentityId, ids));
          await transaction.delete(customers).where(inArray(customers.createdBy, ids));
          await transaction.delete(userIdentities).where(inArray(userIdentities.id, ids));
          await transaction.execute(sql`SET FOREIGN_KEY_CHECKS = 1`);
        });
      }
    } finally {
      await app.close();
    }
  });

  it('registers a user who is pending, with a code in the outbox and nothing sent yet', async () => {
    await request(server)
      .post('/customers/register')
      .send({ email, password: PASSWORD, fullName: 'Ada Lovelace' })
      .expect(201);
    const identity = await database.dao.userIdentities.getByEmail(email);
    expect(identity?.status).toBe(USER_IDENTITY_STATUS.PENDING_CONFIRMATION);
    identityId = identity?.id as number;
    const [registered] = await eventsOf(OUTBOX_EVENT_TYPE.USER_REGISTERED);
    expect(registered).toMatchObject({ resourceType: RESOURCE_TYPE.USER_IDENTITY });
    expect(registered.payload).toMatchObject({ code: expect.stringMatching(/^\d{6}$/) });
    expect(sent).toHaveLength(0);
  });

  it('stores only a hash of the code', async () => {
    const [challenge] = await connection.db
      .select()
      .from(verificationChallenges)
      .where(eq(verificationChallenges.resourceId, identityId));
    const [registered] = await eventsOf(OUTBOX_EVENT_TYPE.USER_REGISTERED);
    expect(challenge.status).toBe(VERIFICATION_STATUS.PENDING);
    expect(challenge.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(challenge.codeHash).not.toContain((registered.payload as { code: string }).code);
  });

  it('cannot sign in before confirming, and is told to confirm', async () => {
    const response = await request(server)
      .post('/auth/login')
      .send({ identifier: email, password: PASSWORD })
      .expect(403);
    expect(response.body).toMatchObject({ code: ERROR_CODE.AUTH_ACCOUNT_NOT_CONFIRMED });
  });

  it('emails the code when the outbox is published, and removes it from the event', async () => {
    await deliver();
    const message = sent.find((candidate) => candidate.to === email);
    expect(message?.subject).toMatch(/confirmation code: \d{6}/);
    expect(message?.html).toContain('<table');
    const [registered] = await eventsOf(OUTBOX_EVENT_TYPE.USER_REGISTERED);
    expect(registered.publishedAt).not.toBeNull();
    expect(registered.payload).not.toHaveProperty('code');
    const logs = await database.dao.outboxEventLogs.getByEvent(registered.id);
    expect(logs).toMatchObject([{ status: 'SENT', channel: 'EMAIL' }]);
  });

  it('refuses a wrong code and counts it', async () => {
    const response = await request(server)
      .post('/customers/confirm')
      .send({ identifier: email, code: '000000' })
      .expect(400);
    expect(response.body).toMatchObject({ code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID });
    const [challenge] = await connection.db
      .select()
      .from(verificationChallenges)
      .where(eq(verificationChallenges.resourceId, identityId));
    expect(challenge.attempts).toBe(1);
  });

  it('answers a code for an unknown email the same as a wrong code', async () => {
    const response = await request(server)
      .post('/customers/confirm')
      .send({ identifier: `${MARKER}-nobody@example.com`, code: '123456' })
      .expect(400);
    expect(response.body).toMatchObject({ code: ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID });
  });

  it('refuses a second code within a minute, and says nothing of an unknown email', async () => {
    const response = await request(server)
      .post('/customers/resend-confirmation')
      .send({ identifier: email });
    expect(response.status).toBe(429);
    expect(response.body).toMatchObject({ code: ERROR_CODE.AUTH_CONFIRMATION_RESEND_TOO_SOON });
    await request(server)
      .post('/customers/resend-confirmation')
      .send({ identifier: `${MARKER}-nobody@example.com` })
      .expect(204);
  });

  it('confirms with the emailed code, activates the user and sends the welcome', async () => {
    const message = sent.find((candidate) => candidate.to === email) as EmailMessage;
    await request(server)
      .post('/customers/confirm')
      .send({ identifier: email, code: codeIn(message) })
      .expect(204);
    const identity = await database.dao.userIdentities.getByEmail(email);
    expect(identity?.status).toBe(USER_IDENTITY_STATUS.ACTIVE);
    const [challenge] = await connection.db
      .select()
      .from(verificationChallenges)
      .where(eq(verificationChallenges.resourceId, identityId));
    expect(challenge).toMatchObject({ status: VERIFICATION_STATUS.VERIFIED });
    expect(challenge.consumedAt).not.toBeNull();
    await deliver();
    expect(sent.some((candidate) => candidate.subject.startsWith('Welcome to'))).toBe(true);
  });

  it('refuses to use the same code again', async () => {
    const message = sent.find((candidate) => candidate.to === email) as EmailMessage;
    await request(server)
      .post('/customers/confirm')
      .send({ identifier: email, code: codeIn(message) })
      .expect(400);
  });

  it('now signs in', async () => {
    await request(server)
      .post('/auth/login')
      .send({ identifier: email, password: PASSWORD })
      .expect(200);
  });
});
