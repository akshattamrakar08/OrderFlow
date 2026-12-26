import { CACHE_DRIVER } from '@datastore';
import { ENV_VAR } from '../common/enums/runtime.enum';
import { loadAppConfig } from './app-config';

const validEnv = {
  [ENV_VAR.DB_HOST]: 'localhost',
  [ENV_VAR.DB_PORT]: '7001',
  [ENV_VAR.DB_USER]: 'orderflow',
  [ENV_VAR.DB_PASSWORD]: 'secret',
  [ENV_VAR.DB_NAME]: 'orderflow',
  [ENV_VAR.CACHE_HOST]: 'localhost',
  [ENV_VAR.CACHE_PORT]: '6379',
};

describe('loadAppConfig', () => {
  it('parses a valid environment and applies defaults', () => {
    const config = loadAppConfig(validEnv);
    expect(config.port).toBe(3000);
    expect(config.shutdownTimeoutMs).toBe(25_000);
    expect(config.shutdownDrainDelayMs).toBe(0);
    expect(config.database).toEqual({
      host: 'localhost',
      port: 7001,
      user: 'orderflow',
      password: 'secret',
      database: 'orderflow',
      poolSize: 10,
    });
    expect(config.logging.level).toBe('info');
    expect(config.telemetry).toEqual({
      serviceName: 'orderflow-api',
      otlpEndpoint: undefined,
      metricsHost: '127.0.0.1',
      metricsPort: 9464,
    });
    expect(config.graphql).toEqual({ allowArbitraryQueries: false, maxDepth: 8 });
    expect(config.cache).toEqual({
      driver: CACHE_DRIVER.REDIS_PROTOCOL,
      host: 'localhost',
      port: 6379,
      password: undefined,
    });
  });

  it('fails fast and names every missing or invalid variable', () => {
    const env: NodeJS.ProcessEnv = { ...validEnv, [ENV_VAR.CACHE_PORT]: 'abc' };
    delete env[ENV_VAR.DB_HOST];
    expect(() => loadAppConfig(env)).toThrow(
      new RegExp(`${ENV_VAR.DB_HOST}.*${ENV_VAR.CACHE_PORT}`),
    );
  });
});
