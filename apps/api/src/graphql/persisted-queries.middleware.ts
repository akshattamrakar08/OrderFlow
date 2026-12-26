import { BadRequestException, Inject, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import { AppConfig } from '../config/interfaces/app-config.interface';
import { PERSISTED_QUERY_ERROR } from './enums/graphql.enum';
import {
  PersistedQueryExtensions,
  PersistedQueryManifest,
} from './interfaces/persisted-query.interface';
import manifest from './persisted-queries.manifest.json';

interface GraphqlPayload {
  query?: string;
  extensions?: PersistedQueryExtensions;
}

/**
 * Allow-list for GraphQL. Clients send an operation hash (extensions.persistedQuery.sha256Hash),
 * the server swaps in the query text from the committed manifest, and anything unknown is
 * rejected. Raw queries are only accepted when GRAPHQL_ALLOW_ARBITRARY_QUERIES is true (local dev).
 * Persisted operations are accepted over POST only.
 */
@Injectable()
export class PersistedQueriesMiddleware implements NestMiddleware {
  constructor(@Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig) {}

  use(req: Request, _res: Response, next: NextFunction): void {
    const payload: GraphqlPayload | undefined =
      req.method === 'POST' && req.body && !Array.isArray(req.body) ? req.body : undefined;
    const hash = payload?.extensions?.persistedQuery?.sha256Hash;

    if (payload && typeof hash === 'string') {
      const query = (manifest as PersistedQueryManifest)[hash];
      if (query === undefined) {
        throw new BadRequestException(PERSISTED_QUERY_ERROR.NOT_FOUND);
      }
      payload.query = query; // the manifest wins over any query text the client sent
    } else if (!this.config.graphql.allowArbitraryQueries) {
      throw new BadRequestException(PERSISTED_QUERY_ERROR.REQUIRED);
    }
    next();
  }
}
