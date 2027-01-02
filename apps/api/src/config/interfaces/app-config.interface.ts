import type { MESSAGE_BROKER } from '../../messaging/enums/messaging.enum';
import type { CACHE_DRIVER, INTEGRATION_PROVIDER } from '@datastore';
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
    /** Secret mixed into the stored hash of every one-time code, so a copy of the table cannot be used to guess them. */
    verificationPepper: string;
    cookies: {
      secure: boolean;
      sameSite: COOKIE_SAME_SITE;
      domain?: string;
    };
  };
  messaging: {
    /** Which adapter carries the messages: MESSAGE_BROKER in the environment. */
    broker: MESSAGE_BROKER;
    region: string;
    /** Only for Floci. Leave unset on AWS. */
    endpoint?: string;
    /** Put in front of every queue name, e.g. `orderflow-` gives `orderflow-notification`. */
    queuePrefix: string;
    /** How often the outbox is read and its events put on the queues; 0 turns it off. */
    publishIntervalSeconds: number;
  };
  workflow: {
    /** How long the stock of an order stays held once the customer presses Pay. */
    stockHoldSeconds: number;
    /** The most the hold can be stretched to (a slow bank step), counted from the first hold. */
    stockHoldMaxSeconds: number;
  };
  notifications: {
    /** Where the web app is, for the links in emails. */
    webBaseUrl: string;
    /** The sending account. Without it no email is sent and events wait in the outbox. */
    email?: { user: string; password: string; fromName: string };
  };
  payments: {
    /** How long stock stays held for a customer who is paying; after that it goes back on sale. */
    reservationTtlSeconds: number;
    /** How often the job that lets go of unpaid holds and retries refunds runs; 0 turns it off. */
    sweepIntervalSeconds: number;
    /** Which provider the system pays through: PAYMENT_PROVIDER in the environment. */
    provider: INTEGRATION_PROVIDER;
    /**
     * Secret values by environment variable name. The `integrations` table says which names a
     * provider needs; the values only ever come from the environment.
     */
    secrets: Partial<Record<string, string>>;
  };
  tls?: {
    keyPath: string;
    certPath: string;
  };
}
