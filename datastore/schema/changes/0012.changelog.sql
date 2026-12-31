--liquibase formatted sql

--changeset orderflow:0012-create-integrations
CREATE TABLE integrations (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  type             ENUM('PAYMENT') NOT NULL COMMENT 'what the integration is for',
  provider         ENUM('STRIPE') NOT NULL COMMENT 'the external service; PAYMENT_PROVIDER in the environment picks the one the system uses',
  name             VARCHAR(100) NOT NULL,
  config           JSON NOT NULL COMMENT 'settings that are safe to store: API version, currency, tolerances',
  secret_env_vars  JSON NOT NULL COMMENT 'names of the environment variables that hold the secrets; the secrets themselves are never stored',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  is_live      TINYINT(1) GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the row is live, NULL once deleted; unique keys that include it apply to live rows only',
  PRIMARY KEY (id),
  UNIQUE KEY uq_integrations_type_provider (type, provider, is_live),
  CONSTRAINT chk_integrations_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_integrations_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_integrations_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_integrations_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=140000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE integrations;

--changeset orderflow:0012-seed-stripe-integration
INSERT INTO integrations (type, provider, name, config, secret_env_vars, created_by, updated_by) VALUES (
  'PAYMENT',
  'STRIPE',
  'Stripe',
  JSON_OBJECT(
    'apiBaseUrl', 'https://api.stripe.com',
    'apiVersion', '2024-06-20',
    'paymentMethodTypes', JSON_ARRAY('card'),
    'captureMethod', 'automatic',
    'webhookToleranceSeconds', 300,
    'webhookEvents', JSON_ARRAY('payment_intent.succeeded', 'payment_intent.payment_failed', 'payment_intent.canceled'),
    'requestTimeoutMs', 10000,
    'maxNetworkRetries', 2
  ),
  JSON_OBJECT(
    'secretKey', 'STRIPE_SECRET_KEY',
    'publishableKey', 'STRIPE_PUBLISHABLE_KEY',
    'webhookSecret', 'STRIPE_WEBHOOK_SECRET'
  ),
  80000000000000,
  80000000000000
);
--rollback DELETE FROM integrations WHERE type = 'PAYMENT' AND provider = 'STRIPE';

--changeset orderflow:0012-create-integration-currencies
CREATE TABLE integration_currencies (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  integration_id   BIGINT UNSIGNED NOT NULL,
  currency_id      BIGINT UNSIGNED NOT NULL,
  provider_code    VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'how the provider writes this currency, e.g. inr for Stripe; the system itself uses currencies.code',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  is_live      TINYINT(1) GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the row is live, NULL once deleted; unique keys that include it apply to live rows only',
  PRIMARY KEY (id),
  UNIQUE KEY uq_integration_currencies_currency (integration_id, currency_id, is_live),
  UNIQUE KEY uq_integration_currencies_provider_code (integration_id, provider_code, is_live),
  CONSTRAINT fk_integration_currencies_integration_id FOREIGN KEY (integration_id) REFERENCES integrations (id),
  CONSTRAINT fk_integration_currencies_currency_id FOREIGN KEY (currency_id) REFERENCES currencies (id),
  CONSTRAINT chk_integration_currencies_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_integration_currencies_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_integration_currencies_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_integration_currencies_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=160000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE integration_currencies;

--changeset orderflow:0012-seed-stripe-currencies
INSERT INTO integration_currencies (integration_id, currency_id, provider_code, created_by, updated_by)
SELECT i.id, c.id, 'inr', 80000000000000, 80000000000000
FROM integrations i
JOIN currencies c ON c.code = 'INR' AND c.is_live = 1
WHERE i.type = 'PAYMENT' AND i.provider = 'STRIPE' AND i.is_live = 1;
--rollback DELETE FROM integration_currencies;
