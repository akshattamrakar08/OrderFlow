import type { CACHE_DRIVER } from '../../enums/cache.enum';

export interface CacheOptions {
  driver: CACHE_DRIVER;
  host: string;
  port: number;
  password?: string;
  /** Called on connection errors (the driver keeps retrying in the background). */
  onError?: (error: Error) => void;
}

/** What the rest of the system may do with the cache, independent of the engine. */
export interface CacheConnection {
  /** Resolves if the cache answers, rejects if it cannot be reached. */
  ping(): Promise<void>;
  get(key: string): Promise<string | null>;
  /** Stores `value`; with `ttlSeconds` it expires after that many seconds. */
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  delete(key: string): Promise<void>;
  /** Closes the connection. Call during graceful shutdown. */
  close(): Promise<void>;
}
