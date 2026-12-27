import { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CACHE_DRIVER } from '@datastore';
import { LOG_LEVEL } from '@utility/logging';
import { DEFAULT_ACCESS_RULES } from '../../src/access/access-rules.constant';
import { ACCESS_MODE, ACCESS_TOKEN, ROUTE_MATCH } from '../../src/access/access.enum';
import type { AccessRule } from '../../src/access/access-rule.interface';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { CONFIG_TOKEN, COOKIE_SAME_SITE } from '../../src/config/enums/config.enum';
import { AppConfig } from '../../src/config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../../src/datastore/enums/datastore.enum';

const TEST_ROUTE_RULE: AccessRule = {
  path: '/test',
  match: ROUTE_MATCH.PREFIX,
  mode: ACCESS_MODE.PUBLIC,
};

export interface TestAppOptions {
  allowArbitraryQueries?: boolean;
  graphqlMaxDepth?: number;
  controllers?: Type<unknown>[];
  overrides?: { provide: unknown; useValue: unknown }[];
}

export interface TestApp {
  app: INestApplication;
  database: { ping: jest.Mock; close: jest.Mock };
  cache: { ping: jest.Mock; close: jest.Mock };
}

/**
 * Boots the real AppModule with the database and cache replaced by fakes, so e2e tests need no
 * infrastructure. Everything else (pipes, filters, GraphQL, health) is the production wiring.
 */
export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const database = {
    ping: jest.fn().mockResolvedValue(undefined),
    close: jest.fn().mockResolvedValue(undefined),
  };
  const cache = {
    ping: jest.fn().mockResolvedValue(undefined),
    close: jest.fn().mockResolvedValue(undefined),
  };
  const config: AppConfig = {
    port: 0,
    shutdownTimeoutMs: 1_000,
    shutdownDrainDelayMs: 0,
    graphql: {
      allowArbitraryQueries: options.allowArbitraryQueries ?? false,
      maxDepth: options.graphqlMaxDepth ?? 8,
    },
    logging: { level: LOG_LEVEL.SILENT },
    telemetry: {
      serviceName: 'orderflow-api-test',
      metricsHost: '127.0.0.1',
      metricsPort: 0,
    },
    database: { host: 'unused', port: 1, user: 'u', password: 'p', database: 'd', poolSize: 1 },
    cache: { driver: CACHE_DRIVER.REDIS_PROTOCOL, host: 'unused', port: 1 },
    auth: {
      cognito: {
        region: 'us-east-1',
        userPoolId: 'us-east-1_test',
        clientId: 'test-client',
        issuer: 'http://localhost:4566/us-east-1_test',
        autoConfirm: false,
      },
      cookies: { secure: false, sameSite: COOKIE_SAME_SITE.STRICT },
    },
  };

  let builder = Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
  })
    .overrideProvider(CONFIG_TOKEN.APP_CONFIG)
    .useValue(config)
    .overrideProvider(DATASTORE_TOKEN.DATABASE)
    .useValue(database)
    .overrideProvider(DATASTORE_TOKEN.CACHE)
    .useValue(cache);
  for (const override of [
    { provide: ACCESS_TOKEN.RULES, useValue: [...DEFAULT_ACCESS_RULES, TEST_ROUTE_RULE] },
    ...(options.overrides ?? []),
  ]) {
    builder = builder.overrideProvider(override.provide).useValue(override.useValue);
  }
  const moduleRef = await builder.compile();

  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return { app, database, cache };
}
