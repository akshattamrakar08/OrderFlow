import { CACHE_DRIVER } from '@datastore';
import { ENV_VAR } from '../common/enums/runtime.enum';
import { COOKIE_SAME_SITE } from './enums/config.enum';
import { loadAppConfig } from './app-config';

const validEnv = {
  [ENV_VAR.DB_HOST]: 'localhost',
  [ENV_VAR.DB_PORT]: '7001',
  [ENV_VAR.DB_USER]: 'orderflow',
  [ENV_VAR.DB_PASSWORD]: 'secret',
  [ENV_VAR.DB_NAME]: 'orderflow',
  [ENV_VAR.CACHE_HOST]: 'localhost',
  [ENV_VAR.CACHE_PORT]: '6379',
  [ENV_VAR.COGNITO_USER_POOL_ID]: 'us-east-1_abc',
  [ENV_VAR.COGNITO_CLIENT_ID]: 'client-1',
  [ENV_VAR.COGNITO_ISSUER]: 'http://localhost:4566/us-east-1_abc',
  [ENV_VAR.VERIFICATION_PEPPER]: 'test-pepper-test-pepper',
  [ENV_VAR.PAYMENT_PROVIDER]: 'STRIPE',
  [ENV_VAR.STRIPE_SECRET_KEY]: 'sk_test_x',
  [ENV_VAR.STRIPE_WEBHOOK_SECRET]: 'whsec_x',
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
    expect(config.cache).toEqual({
      driver: CACHE_DRIVER.REDIS_PROTOCOL,
      host: 'localhost',
      port: 6379,
      password: undefined,
    });
    expect(config.auth).toEqual({
      cognito: {
        region: 'us-east-1',
        userPoolId: 'us-east-1_abc',
        clientId: 'client-1',
        issuer: 'http://localhost:4566/us-east-1_abc',
        endpoint: undefined,
        autoConfirm: false,
      },
      verificationPepper: 'test-pepper-test-pepper',
      cookies: { secure: true, sameSite: COOKIE_SAME_SITE.STRICT, domain: undefined },
    });
    expect(config.tls).toBeUndefined();
  });

  it('turns on HTTPS when both TLS files are given, and rejects only one', () => {
    const both = {
      ...validEnv,
      [ENV_VAR.TLS_KEY_PATH]: '/k.pem',
      [ENV_VAR.TLS_CERT_PATH]: '/c.pem',
    };
    expect(loadAppConfig(both).tls).toEqual({ keyPath: '/k.pem', certPath: '/c.pem' });
    expect(() => loadAppConfig({ ...validEnv, [ENV_VAR.TLS_KEY_PATH]: '/k.pem' })).toThrow(
      /must be set together/,
    );
  });

  it('needs a pepper for one-time codes of at least 16 characters', () => {
    const { [ENV_VAR.VERIFICATION_PEPPER]: omitted, ...without } = validEnv;
    void omitted;
    expect(() => loadAppConfig(without)).toThrow(new RegExp(ENV_VAR.VERIFICATION_PEPPER));
    expect(() => loadAppConfig({ ...validEnv, [ENV_VAR.VERIFICATION_PEPPER]: 'short' })).toThrow(
      new RegExp(ENV_VAR.VERIFICATION_PEPPER),
    );
    expect(loadAppConfig(validEnv).auth.verificationPepper).toBe('test-pepper-test-pepper');
  });

  it('reads the cookie and auto-confirm switches', () => {
    const config = loadAppConfig({
      ...validEnv,
      [ENV_VAR.COOKIE_SECURE]: 'false',
      [ENV_VAR.COOKIE_SAME_SITE]: 'lax',
      [ENV_VAR.COOKIE_DOMAIN]: 'example.com',
      [ENV_VAR.COGNITO_AUTO_CONFIRM]: 'true',
    });
    expect(config.auth.cookies).toEqual({ secure: false, sameSite: 'lax', domain: 'example.com' });
    expect(config.auth.cognito.autoConfirm).toBe(true);
  });

  it('picks the payment provider from the enum and rejects any other value', () => {
    const config = loadAppConfig(validEnv);
    expect(config.payments.provider).toBe('STRIPE');
    expect(config.payments.reservationTtlSeconds).toBe(300);
    expect(config.payments.sweepIntervalSeconds).toBe(30);
    expect(config.payments.secrets[ENV_VAR.STRIPE_SECRET_KEY]).toBe('sk_test_x');
    for (const value of ['paypal', 'stripe']) {
      expect(() => loadAppConfig({ ...validEnv, [ENV_VAR.PAYMENT_PROVIDER]: value })).toThrow(
        new RegExp(ENV_VAR.PAYMENT_PROVIDER),
      );
    }
  });

  it('requires the Stripe secrets when Stripe is the provider', () => {
    const env: NodeJS.ProcessEnv = { ...validEnv };
    delete env[ENV_VAR.STRIPE_WEBHOOK_SECRET];
    expect(() => loadAppConfig(env)).toThrow(
      new RegExp(`${ENV_VAR.STRIPE_WEBHOOK_SECRET} is required`),
    );
  });

  it('fails fast and names every missing or invalid variable', () => {
    const env: NodeJS.ProcessEnv = { ...validEnv, [ENV_VAR.CACHE_PORT]: 'abc' };
    delete env[ENV_VAR.DB_HOST];
    expect(() => loadAppConfig(env)).toThrow(
      new RegExp(`${ENV_VAR.DB_HOST}.*${ENV_VAR.CACHE_PORT}`),
    );
  });

  it('sends no email unless both the account and its password are set', () => {
    expect(loadAppConfig(validEnv).notifications.email).toBeUndefined();
    expect(() => loadAppConfig({ ...validEnv, [ENV_VAR.EMAIL_USER]: 'shop@gmail.com' })).toThrow(
      /EMAIL_USER and EMAIL_APP_PASSWORD must be set together/,
    );
    const config = loadAppConfig({
      ...validEnv,
      [ENV_VAR.EMAIL_USER]: 'shop@gmail.com',
      [ENV_VAR.EMAIL_APP_PASSWORD]: 'abcd efgh ijkl mnop',
      [ENV_VAR.WEB_BASE_URL]: 'https://shop.example.com/',
    });
    expect(config.notifications).toMatchObject({
      email: { user: 'shop@gmail.com', password: 'abcd efgh ijkl mnop', fromName: 'OrderFlow' },
      webBaseUrl: 'https://shop.example.com',
    });
    expect(config.messaging).toMatchObject({
      broker: 'SQS',
      queuePrefix: 'orderflow-',
      publishIntervalSeconds: 1,
    });
  });

  it('treats an empty value as not set', () => {
    const config = loadAppConfig({
      ...validEnv,
      [ENV_VAR.EMAIL_USER]: '',
      [ENV_VAR.EMAIL_APP_PASSWORD]: '',
      [ENV_VAR.COOKIE_DOMAIN]: '',
    });
    expect(config.notifications.email).toBeUndefined();
  });
});
