import { BadRequestException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AppConfig } from '../config/interfaces/app-config.interface';
import { PERSISTED_QUERY_ERROR } from './enums/graphql.enum';
import { PersistedQueriesMiddleware } from './persisted-queries.middleware';
import manifest from './persisted-queries.manifest.json';

const [knownHash, knownQuery] = Object.entries(manifest)[0];

function run(allowArbitraryQueries: boolean, method: string, body: unknown) {
  const middleware = new PersistedQueriesMiddleware({
    graphql: { allowArbitraryQueries },
  } as AppConfig);
  const req = { method, body } as unknown as Request;
  const next = jest.fn();
  return { req, next, call: () => middleware.use(req, {} as Response, next) };
}

const persisted = (hash: string, extra: object = {}) => ({
  extensions: { persistedQuery: { version: 1, sha256Hash: hash } },
  ...extra,
});

describe('PersistedQueriesMiddleware', () => {
  describe.each([false, true])('with arbitrary queries allowed = %s', (allow) => {
    it('swaps in the manifest query for a known hash, ignoring client-sent text', () => {
      const { req, next, call } = run(allow, 'POST', persisted(knownHash, { query: '{ evil }' }));
      call();
      expect((req.body as { query: string }).query).toBe(knownQuery);
      expect(next).toHaveBeenCalled();
    });

    it('rejects an unknown hash', () => {
      const { call, next } = run(allow, 'POST', persisted('0'.repeat(64)));
      expect(call).toThrow(new BadRequestException(PERSISTED_QUERY_ERROR.NOT_FOUND));
      expect(next).not.toHaveBeenCalled();
    });
  });

  it('rejects raw queries when arbitrary queries are not allowed', () => {
    const { call, next } = run(false, 'POST', { query: '{ apiInfo { name } }' });
    expect(call).toThrow(new BadRequestException(PERSISTED_QUERY_ERROR.REQUIRED));
    expect(next).not.toHaveBeenCalled();
  });

  it.each([
    ['a GET request', 'GET', undefined],
    ['a batched request', 'POST', [{ query: '{ a }' }]],
    ['an empty body', 'POST', undefined],
  ])('rejects %s when arbitrary queries are not allowed', (_label, method, body) => {
    expect(run(false, method, body).call).toThrow(BadRequestException);
  });

  it('lets raw queries through when arbitrary queries are allowed', () => {
    const { call, next } = run(true, 'POST', { query: '{ apiInfo { name } }' });
    call();
    expect(next).toHaveBeenCalled();
  });
});
