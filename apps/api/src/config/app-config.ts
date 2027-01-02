import { CACHE_DRIVER, INTEGRATION_PROVIDER } from '@datastore';
import { z } from 'zod';
import { LOG_LEVEL } from '@utility/logging';
import { ENV_VAR } from '../common/enums/runtime.enum';
import { MESSAGE_BROKER } from '../messaging/enums/messaging.enum';
import { COOKIE_SAME_SITE } from './enums/config.enum';
import { AppConfig } from './interfaces/app-config.interface';

const DEFAULT_PORT = 3000;
const DEFAULT_SHUTDOWN_TIMEOUT_MS = 25_000;
const DEFAULT_SHUTDOWN_DRAIN_DELAY_MS = 0;
const DEFAULT_DB_POOL_SIZE = 10;
const DEFAULT_SERVICE_NAME = 'orderflow-api';
const DEFAULT_METRICS_HOST = '127.0.0.1';
const DEFAULT_METRICS_PORT = 9464;
const DEFAULT_AWS_REGION = 'us-east-1';
const DEFAULT_RESERVATION_TTL_SECONDS = 300;
const DEFAULT_PAYMENT_SWEEP_INTERVAL_SECONDS = 30;
const DEFAULT_STOCK_HOLD_SECONDS = 60;
const DEFAULT_STOCK_HOLD_MAX_SECONDS = 180;
const DEFAULT_OUTBOX_POLL_INTERVAL_SECONDS = 1;
const DEFAULT_QUEUE_PREFIX = 'orderflow-';
const DEFAULT_EMAIL_FROM_NAME = 'OrderFlow';
const MIN_PEPPER_LENGTH = 16;
const DEFAULT_WEB_BASE_URL = 'http://localhost:4200';

const positiveInt = z.coerce.number().int().positive();
const nonNegativeInt = z.coerce.number().int().min(0);
const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');
const booleanStringDefaultTrue = z
  .enum(['true', 'false'])
  .default('true')
  .transform((value) => value === 'true');
const requiredString = z.string().min(1);
/** An empty value in `.env` (`NAME=`) means the setting is not set. */
const optionalString = z.preprocess(
  (value) => (value === '' ? undefined : value),
  requiredString.optional(),
);

const envSchema = z.object({
  [ENV_VAR.PORT]: positiveInt.default(DEFAULT_PORT),
  [ENV_VAR.SHUTDOWN_TIMEOUT_MS]: positiveInt.default(DEFAULT_SHUTDOWN_TIMEOUT_MS),
  [ENV_VAR.SHUTDOWN_DRAIN_DELAY_MS]: nonNegativeInt.default(DEFAULT_SHUTDOWN_DRAIN_DELAY_MS),
  [ENV_VAR.DB_HOST]: requiredString,
  [ENV_VAR.DB_PORT]: positiveInt,
  [ENV_VAR.DB_USER]: requiredString,
  [ENV_VAR.DB_PASSWORD]: requiredString,
  [ENV_VAR.DB_NAME]: requiredString,
  [ENV_VAR.DB_POOL_SIZE]: positiveInt.default(DEFAULT_DB_POOL_SIZE),
  [ENV_VAR.LOG_LEVEL]: z.enum(LOG_LEVEL).default(LOG_LEVEL.INFO),
  [ENV_VAR.OTEL_SERVICE_NAME]: requiredString.default(DEFAULT_SERVICE_NAME),
  [ENV_VAR.OTEL_EXPORTER_OTLP_ENDPOINT]: z.url().optional(),
  [ENV_VAR.METRICS_HOST]: requiredString.default(DEFAULT_METRICS_HOST),
  [ENV_VAR.METRICS_PORT]: positiveInt.default(DEFAULT_METRICS_PORT),
  [ENV_VAR.CACHE_DRIVER]: z.enum(CACHE_DRIVER).default(CACHE_DRIVER.REDIS_PROTOCOL),
  [ENV_VAR.CACHE_HOST]: requiredString,
  [ENV_VAR.CACHE_PORT]: positiveInt,
  [ENV_VAR.CACHE_PASSWORD]: z.string().min(1).optional(),
  [ENV_VAR.AWS_REGION]: requiredString.default(DEFAULT_AWS_REGION),
  [ENV_VAR.COGNITO_USER_POOL_ID]: requiredString,
  [ENV_VAR.COGNITO_CLIENT_ID]: requiredString,
  [ENV_VAR.COGNITO_ISSUER]: z.url(),
  [ENV_VAR.COGNITO_ENDPOINT]: z.url().optional(),
  [ENV_VAR.COGNITO_AUTO_CONFIRM]: booleanString,
  [ENV_VAR.VERIFICATION_PEPPER]: z.string().min(MIN_PEPPER_LENGTH),
  [ENV_VAR.COOKIE_SECURE]: booleanStringDefaultTrue,
  [ENV_VAR.COOKIE_SAME_SITE]: z.enum(COOKIE_SAME_SITE).default(COOKIE_SAME_SITE.STRICT),
  [ENV_VAR.COOKIE_DOMAIN]: optionalString,
  [ENV_VAR.TLS_KEY_PATH]: optionalString,
  [ENV_VAR.TLS_CERT_PATH]: optionalString,
  [ENV_VAR.PAYMENT_PROVIDER]: z.enum(INTEGRATION_PROVIDER),
  [ENV_VAR.RESERVATION_TTL_SECONDS]: positiveInt.default(DEFAULT_RESERVATION_TTL_SECONDS),
  [ENV_VAR.STOCK_HOLD_SECONDS]: positiveInt.default(DEFAULT_STOCK_HOLD_SECONDS),
  [ENV_VAR.STOCK_HOLD_MAX_SECONDS]: positiveInt.default(DEFAULT_STOCK_HOLD_MAX_SECONDS),
  [ENV_VAR.PAYMENT_SWEEP_INTERVAL_SECONDS]: nonNegativeInt.default(
    DEFAULT_PAYMENT_SWEEP_INTERVAL_SECONDS,
  ),
  [ENV_VAR.STRIPE_SECRET_KEY]: optionalString,
  [ENV_VAR.STRIPE_PUBLISHABLE_KEY]: optionalString,
  [ENV_VAR.STRIPE_WEBHOOK_SECRET]: optionalString,
  [ENV_VAR.EMAIL_USER]: optionalString,
  [ENV_VAR.EMAIL_APP_PASSWORD]: optionalString,
  [ENV_VAR.EMAIL_FROM_NAME]: requiredString.default(DEFAULT_EMAIL_FROM_NAME),
  [ENV_VAR.WEB_BASE_URL]: z.url().default(DEFAULT_WEB_BASE_URL),
  [ENV_VAR.OUTBOX_POLL_INTERVAL_SECONDS]: nonNegativeInt.default(
    DEFAULT_OUTBOX_POLL_INTERVAL_SECONDS,
  ),
  [ENV_VAR.MESSAGE_BROKER]: z.enum(MESSAGE_BROKER).default(MESSAGE_BROKER.SQS),
  [ENV_VAR.SQS_ENDPOINT]: z.url().optional(),
  [ENV_VAR.SQS_QUEUE_PREFIX]: z.string().default(DEFAULT_QUEUE_PREFIX),
});

/** Validates the environment once at startup and fails fast, listing every problem. */
export function loadAppConfig(env: NodeJS.ProcessEnv): AppConfig {
  const result = envSchema
    .refine(
      (values) => Boolean(values[ENV_VAR.TLS_KEY_PATH]) === Boolean(values[ENV_VAR.TLS_CERT_PATH]),
      {
        message: `${ENV_VAR.TLS_KEY_PATH} and ${ENV_VAR.TLS_CERT_PATH} must be set together`,
        path: [ENV_VAR.TLS_KEY_PATH],
      },
    )
    .refine(
      (values) =>
        Boolean(values[ENV_VAR.EMAIL_USER]) === Boolean(values[ENV_VAR.EMAIL_APP_PASSWORD]),
      {
        message: `${ENV_VAR.EMAIL_USER} and ${ENV_VAR.EMAIL_APP_PASSWORD} must be set together`,
        path: [ENV_VAR.EMAIL_USER],
      },
    )
    .superRefine((values, context) => {
      if (values[ENV_VAR.PAYMENT_PROVIDER] !== INTEGRATION_PROVIDER.STRIPE) return;
      for (const name of [ENV_VAR.STRIPE_SECRET_KEY, ENV_VAR.STRIPE_WEBHOOK_SECRET] as const) {
        if (!values[name]) {
          context.addIssue({
            code: 'custom',
            message: `${name} is required when ${ENV_VAR.PAYMENT_PROVIDER} is ${INTEGRATION_PROVIDER.STRIPE}`,
            path: [name],
          });
        }
      }
    })
    .safeParse(env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${problems}`);
  }
  const values = result.data;
  return {
    port: values[ENV_VAR.PORT],
    shutdownTimeoutMs: values[ENV_VAR.SHUTDOWN_TIMEOUT_MS],
    shutdownDrainDelayMs: values[ENV_VAR.SHUTDOWN_DRAIN_DELAY_MS],
    database: {
      host: values[ENV_VAR.DB_HOST],
      port: values[ENV_VAR.DB_PORT],
      user: values[ENV_VAR.DB_USER],
      password: values[ENV_VAR.DB_PASSWORD],
      database: values[ENV_VAR.DB_NAME],
      poolSize: values[ENV_VAR.DB_POOL_SIZE],
    },
    logging: { level: values[ENV_VAR.LOG_LEVEL] },
    telemetry: {
      serviceName: values[ENV_VAR.OTEL_SERVICE_NAME],
      otlpEndpoint: values[ENV_VAR.OTEL_EXPORTER_OTLP_ENDPOINT],
      metricsHost: values[ENV_VAR.METRICS_HOST],
      metricsPort: values[ENV_VAR.METRICS_PORT],
    },
    cache: {
      driver: values[ENV_VAR.CACHE_DRIVER],
      host: values[ENV_VAR.CACHE_HOST],
      port: values[ENV_VAR.CACHE_PORT],
      password: values[ENV_VAR.CACHE_PASSWORD],
    },
    auth: {
      cognito: {
        region: values[ENV_VAR.AWS_REGION],
        userPoolId: values[ENV_VAR.COGNITO_USER_POOL_ID],
        clientId: values[ENV_VAR.COGNITO_CLIENT_ID],
        issuer: values[ENV_VAR.COGNITO_ISSUER],
        endpoint: values[ENV_VAR.COGNITO_ENDPOINT],
        autoConfirm: values[ENV_VAR.COGNITO_AUTO_CONFIRM],
      },
      verificationPepper: values[ENV_VAR.VERIFICATION_PEPPER],
      cookies: {
        secure: values[ENV_VAR.COOKIE_SECURE],
        sameSite: values[ENV_VAR.COOKIE_SAME_SITE],
        domain: values[ENV_VAR.COOKIE_DOMAIN],
      },
    },
    payments: {
      reservationTtlSeconds: values[ENV_VAR.RESERVATION_TTL_SECONDS],
      sweepIntervalSeconds: values[ENV_VAR.PAYMENT_SWEEP_INTERVAL_SECONDS],
      provider: values[ENV_VAR.PAYMENT_PROVIDER],
      secrets: {
        [ENV_VAR.STRIPE_SECRET_KEY]: values[ENV_VAR.STRIPE_SECRET_KEY],
        [ENV_VAR.STRIPE_PUBLISHABLE_KEY]: values[ENV_VAR.STRIPE_PUBLISHABLE_KEY],
        [ENV_VAR.STRIPE_WEBHOOK_SECRET]: values[ENV_VAR.STRIPE_WEBHOOK_SECRET],
      },
    },
    messaging: {
      broker: values[ENV_VAR.MESSAGE_BROKER],
      region: values[ENV_VAR.AWS_REGION],
      endpoint: values[ENV_VAR.SQS_ENDPOINT],
      queuePrefix: values[ENV_VAR.SQS_QUEUE_PREFIX],
      publishIntervalSeconds: values[ENV_VAR.OUTBOX_POLL_INTERVAL_SECONDS],
    },
    workflow: {
      stockHoldSeconds: values[ENV_VAR.STOCK_HOLD_SECONDS],
      stockHoldMaxSeconds: values[ENV_VAR.STOCK_HOLD_MAX_SECONDS],
    },
    notifications: {
      webBaseUrl: values[ENV_VAR.WEB_BASE_URL].replace(/\/+$/, ''),
      email:
        values[ENV_VAR.EMAIL_USER] && values[ENV_VAR.EMAIL_APP_PASSWORD]
          ? {
              user: values[ENV_VAR.EMAIL_USER],
              password: values[ENV_VAR.EMAIL_APP_PASSWORD],
              fromName: values[ENV_VAR.EMAIL_FROM_NAME],
            }
          : undefined,
    },
    tls:
      values[ENV_VAR.TLS_KEY_PATH] && values[ENV_VAR.TLS_CERT_PATH]
        ? { keyPath: values[ENV_VAR.TLS_KEY_PATH], certPath: values[ENV_VAR.TLS_CERT_PATH] }
        : undefined,
  };
}
