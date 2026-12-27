import { INestApplication } from '@nestjs/common';
import { Span, trace } from '@opentelemetry/api';
import request from 'supertest';
import { ERROR_CODE } from '@utility/errors';
import { HTTP_HEADER } from '@utility/http';
import { EN_US_ERROR_MESSAGES as MESSAGES } from '@utility/i18n';
import { HEALTH_STATUS, DEPENDENCY_STATUS } from '../src/health/enums/health.enum';
import { ShutdownCoordinator } from '../src/health/shutdown.coordinator';
import manifest from '../src/graphql/persisted-queries.manifest.json';
import { createTestApp, TestApp } from './support/create-test-app';
import { TestController } from './support/test.controller';

const [apiInfoHash] = Object.keys(manifest);
const persisted = (sha256Hash: string, extra: object = {}) => ({
  extensions: { persistedQuery: { version: 1, sha256Hash } },
  ...extra,
});

describe('API (e2e)', () => {
  describe('health', () => {
    let testApp: TestApp;
    let server: ReturnType<INestApplication['getHttpServer']>;

    beforeEach(async () => {
      testApp = await createTestApp();
      server = testApp.app.getHttpServer();
    });
    afterEach(() => testApp.app.close());

    it('GET /health is alive without touching dependencies', async () => {
      await request(server).get('/health').expect(200, { status: HEALTH_STATUS.OK });
      expect(testApp.database.ping).not.toHaveBeenCalled();
    });

    it('GET /health/ready is 200 when MySQL and the cache answer', async () => {
      await request(server).get('/health/ready').expect(200, {
        status: HEALTH_STATUS.OK,
        database: DEPENDENCY_STATUS.UP,
        cache: DEPENDENCY_STATUS.UP,
      });
    });

    it('GET /health/ready is 503 and names the dependency that is down', async () => {
      testApp.cache.ping.mockRejectedValue(new Error('down'));
      const response = await request(server).get('/health/ready').expect(503);
      expect(response.body).toEqual({
        status: HEALTH_STATUS.UNAVAILABLE,
        database: DEPENDENCY_STATUS.UP,
        cache: DEPENDENCY_STATUS.DOWN,
      });
    });

    it('GET /health/ready is 503 SHUTTING_DOWN once shutdown starts, while liveness stays 200', async () => {
      testApp.app.get(ShutdownCoordinator).onModuleDestroy();
      const response = await request(server).get('/health/ready').expect(503);
      expect(response.body).toEqual({
        status: HEALTH_STATUS.SHUTTING_DOWN,
        database: DEPENDENCY_STATUS.UNKNOWN,
        cache: DEPENDENCY_STATUS.UNKNOWN,
      });
      await request(server).get('/health').expect(200);
    });
  });

  describe('request handling', () => {
    let testApp: TestApp;
    let server: ReturnType<INestApplication['getHttpServer']>;

    beforeAll(async () => {
      testApp = await createTestApp({ controllers: [TestController] });
      server = testApp.app.getHttpServer();
    });
    afterAll(() => testApp.app.close());

    it('answers unknown routes with the standard error shape', async () => {
      await request(server)
        .get('/test/nope')
        .expect(404, {
          code: ERROR_CODE.NOT_FOUND,
          status: 404,
          message: MESSAGES[ERROR_CODE.NOT_FOUND],
          details: [{ message: 'Cannot GET /test/nope' }],
        });
    });

    it('accepts a valid body and returns BIGINT values as strings', async () => {
      await request(server)
        .post('/test/echo')
        .send({ name: 'widget', id: '10000000000001' })
        .expect(201, { id: '10000000000001', name: 'widget' });
    });

    it('rejects an id sent as a JSON number', async () => {
      const response = await request(server)
        .post('/test/echo')
        .send({ name: 'x', id: 5 })
        .expect(400);
      expect(response.body).toMatchObject({
        code: ERROR_CODE.VALIDATION_FAILED,
        status: 400,
        message: MESSAGES[ERROR_CODE.VALIDATION_FAILED],
      });
      expect(response.body.details).toEqual([
        { field: 'id', message: expect.stringContaining('id must be a non-negative') },
      ]);
    });

    it('lists every validation problem together', async () => {
      const response = await request(server).post('/test/echo').send({ id: '-1' }).expect(400);
      expect(response.body.details).toHaveLength(3); // name (2 rules) and id
    });

    it('rejects unknown properties', async () => {
      const response = await request(server)
        .post('/test/echo')
        .send({ name: 'x', id: '1', admin: true })
        .expect(400);
      expect(response.body.details).toEqual([
        { field: 'admin', message: 'property admin should not exist' },
      ]);
    });

    it('maps a DomainError to its HTTP status', async () => {
      await request(server).get('/test/conflict').expect(409, {
        code: ERROR_CODE.CONFLICT,
        status: 409,
        message: MESSAGES[ERROR_CODE.CONFLICT],
      });
    });

    it('never leaks the details of an unexpected error', async () => {
      const response = await request(server).get('/test/boom').expect(500);
      expect(response.body).toEqual({
        code: ERROR_CODE.INTERNAL_ERROR,
        status: 500,
        message: MESSAGES[ERROR_CODE.INTERNAL_ERROR],
      });
      expect(JSON.stringify(response.body)).not.toContain('hunter2');
    });

    it('answers in English (US) whatever language the client asks for', async () => {
      for (const language of ['fr-FR,fr;q=0.9', 'en-GB', 'de']) {
        const response = await request(server)
          .get('/test/conflict')
          .set('Accept-Language', language)
          .expect(409);
        expect(response.body.message).toBe(MESSAGES[ERROR_CODE.CONFLICT]);
      }
      const byHeader = await request(server).get('/test/conflict').set('x-lang', 'es').expect(409);
      expect(byHeader.body.message).toBe(MESSAGES[ERROR_CODE.CONFLICT]);
    });

    it('serves Swagger docs for the endpoints', async () => {
      const response = await request(server).get('/docs-json').expect(200);
      expect(Object.keys(response.body.paths)).toEqual(
        expect.arrayContaining(['/health', '/health/ready']),
      );
    });
  });

  describe('GraphQL, production mode (persisted operations only)', () => {
    let testApp: TestApp;
    let server: ReturnType<INestApplication['getHttpServer']>;

    beforeAll(async () => {
      testApp = await createTestApp({ allowArbitraryQueries: false });
      server = testApp.app.getHttpServer();
    });
    afterAll(() => testApp.app.close());

    it('runs a persisted operation by hash', async () => {
      const response = await request(server)
        .post('/graphql')
        .send(persisted(apiInfoHash))
        .expect(200);
      expect(response.body.data.apiInfo).toEqual({ name: 'OrderFlow API', version: '0.0.1' });
    });

    it('ignores query text sent next to a hash', async () => {
      const response = await request(server)
        .post('/graphql')
        .send(persisted(apiInfoHash, { query: '{ __typename }' }))
        .expect(200);
      expect(response.body.data.apiInfo.name).toBe('OrderFlow API');
    });

    it('rejects an unknown hash', async () => {
      await request(server)
        .post('/graphql')
        .send(persisted('0'.repeat(64)))
        .expect(400, {
          code: ERROR_CODE.INVALID_REQUEST,
          status: 400,
          message: MESSAGES[ERROR_CODE.INVALID_REQUEST],
          details: [{ message: 'Unknown persisted operation' }],
        });
    });

    it('rejects raw queries and introspection', async () => {
      for (const query of ['{ apiInfo { name } }', '{ __schema { types { name } } }']) {
        await request(server)
          .post('/graphql')
          .send({ query })
          .expect(400, {
            code: ERROR_CODE.INVALID_REQUEST,
            status: 400,
            message: MESSAGES[ERROR_CODE.INVALID_REQUEST],
            details: [{ message: 'Only persisted operations are accepted' }],
          });
      }
    });
  });

  describe('GraphQL, local mode (arbitrary queries allowed)', () => {
    let testApp: TestApp;
    let server: ReturnType<INestApplication['getHttpServer']>;

    beforeAll(async () => {
      testApp = await createTestApp({ allowArbitraryQueries: true });
      server = testApp.app.getHttpServer();
    });
    afterAll(() => testApp.app.close());

    it('accepts raw queries', async () => {
      const response = await request(server)
        .post('/graphql')
        .send({ query: '{ apiInfo { name version } }' })
        .expect(200);
      expect(response.body.data.apiInfo.version).toBe('0.0.1');
    });

    it('allows introspection', async () => {
      const response = await request(server)
        .post('/graphql')
        .send({ query: '{ __schema { queryType { name } } }' })
        .expect(200);
      expect(response.body.data.__schema.queryType.name).toBe('Query');
    });
  });

  describe('trace id response header', () => {
    const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';
    let testApp: TestApp;
    let server: ReturnType<INestApplication['getHttpServer']>;

    beforeAll(async () => {
      testApp = await createTestApp({ allowArbitraryQueries: true, controllers: [TestController] });
      server = testApp.app.getHttpServer();
    });
    afterAll(() => testApp.app.close());
    beforeEach(() => {
      const span = { spanContext: () => ({ traceId }) } as unknown as Span;
      jest.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
    });
    afterEach(() => jest.restoreAllMocks());

    it('is sent on a successful REST response', async () => {
      const response = await request(server).get('/health').expect(200);
      expect(response.headers[HTTP_HEADER.TRACE_ID]).toBe(traceId);
    });

    it('is sent on a REST error, and matches the traceId in the body', async () => {
      const response = await request(server).get('/test/conflict').expect(409);
      expect(response.headers[HTTP_HEADER.TRACE_ID]).toBe(traceId);
      expect(response.body.traceId).toBe(traceId);
    });

    it('is sent on a GraphQL response, success or error', async () => {
      const ok = await request(server).post('/graphql').send({ query: '{ apiInfo { name } }' });
      expect(ok.headers[HTTP_HEADER.TRACE_ID]).toBe(traceId);
      const failed = await request(server).post('/graphql').send({ query: '{ nothing }' });
      expect(failed.headers[HTTP_HEADER.TRACE_ID]).toBe(traceId);
      expect(failed.body.errors[0].extensions.traceId).toBe(traceId);
    });

    it('is left out when there is no active span, rather than sent empty', async () => {
      jest.restoreAllMocks();
      const response = await request(server).get('/health').expect(200);
      expect(response.headers).not.toHaveProperty(HTTP_HEADER.TRACE_ID);
    });
  });

  describe('GraphQL depth limit', () => {
    it('rejects operations deeper than GRAPHQL_MAX_DEPTH', async () => {
      const { app } = await createTestApp({ allowArbitraryQueries: true, graphqlMaxDepth: 1 });
      const response = await request(app.getHttpServer())
        .post('/graphql')
        .send({ query: '{ apiInfo { name } }' })
        .expect(400);
      expect(response.body.errors[0].extensions).toMatchObject({
        code: ERROR_CODE.INVALID_REQUEST,
        status: 400,
        message: MESSAGES[ERROR_CODE.INVALID_REQUEST],
        details: [{ message: 'Operation depth 2 exceeds the limit of 1' }],
      });
      await app.close();
    });
  });
});
