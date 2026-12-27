import type { CACHE_DRIVER } from '@datastore';
import type { LOG_LEVEL } from '@utility/logging';
import type { COOKIE_SAME_SITE } from '../enums/config.enum';

export interface AppConfig {
  port: number;
  shutdownTimeoutMs: number;
  /** Time to keep serving (but report not-ready) after shutdown starts, so load balancers drain. */
  shutdownDrainDelayMs: number;
  database: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
    poolSize: number;
  };
  graphql: {
    /** Local/dev only: accept raw queries and introspection. Production accepts persisted operations only. */
    allowArbitraryQueries: boolean;
    maxDepth: number;
  };
  logging: {
    level: LOG_LEVEL;
  };
  telemetry: {
    serviceName: string;
    /** When set, traces are exported to this OTLP/HTTP endpoint. */
    otlpEndpoint?: string;
    /** Where the Prometheus /metrics endpoint listens. */
    metricsHost: string;
    metricsPort: number;
  };
  cache: {
    driver: CACHE_DRIVER;
    host: string;
    port: number;
    password?: string;
  };
  auth: {
    cognito: {
      region: string;
      userPoolId: string;
      clientId: string;
      issuer: string;
      endpoint?: string;
      autoConfirm: boolean;
    };
    cookies: {
      secure: boolean;
      sameSite: COOKIE_SAME_SITE;
      domain?: string;
    };
  };
  tls?: {
    keyPath: string;
    certPath: string;
  };
}
