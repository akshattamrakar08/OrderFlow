import type { CACHE_DRIVER } from '@datastore';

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
  cache: {
    driver: CACHE_DRIVER;
    host: string;
    port: number;
    password?: string;
  };
}
