import { Redis } from 'ioredis';
import type { CacheConnection, CacheOptions } from '../interfaces/cache.interface';

const MAX_RETRIES_PER_REQUEST = 1;
const RETRY_STEP_MS = 200;
const MAX_RETRY_DELAY_MS = 2_000;

/** Works with any server that speaks the Redis wire protocol. Internal to this folder. */
class RedisProtocolCacheConnection implements CacheConnection {
  constructor(private readonly client: Redis) {}

  async ping(): Promise<void> {
    await this.client.ping();
  }

  get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds === undefined) {
      await this.client.set(key, value);
    } else {
      await this.client.set(key, value, 'EX', ttlSeconds);
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.del(key);
  }

  async close(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }
}

export function createRedisProtocolCache(options: CacheOptions): CacheConnection {
  const client = new Redis({
    host: options.host,
    port: options.port,
    password: options.password,
    maxRetriesPerRequest: MAX_RETRIES_PER_REQUEST,
    retryStrategy: (attempt) => Math.min(attempt * RETRY_STEP_MS, MAX_RETRY_DELAY_MS),
  });
  client.on('error', (error: Error) => options.onError?.(error));
  return new RedisProtocolCacheConnection(client);
}
