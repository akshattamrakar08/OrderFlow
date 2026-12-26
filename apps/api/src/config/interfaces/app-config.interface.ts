import type { CACHE_DRIVER } from '@datastore';

export interface AppConfig {
  port: number;
  shutdownTimeoutMs: number;
  database: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
    poolSize: number;
  };
  cache: {
    driver: CACHE_DRIVER;
    host: string;
    port: number;
    password?: string;
  };
}
