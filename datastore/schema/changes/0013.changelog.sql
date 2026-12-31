--liquibase formatted sql

--changeset orderflow:0013-create-payments
CREATE TABLE payments (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id     BIGINT UNSIGNED NOT NULL,
  status       ENUM('PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'REFUND_PENDING', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
  amount       BIGINT UNSIGNED NOT NULL COMMENT 'in the minor unit of the currency',
  currency_id  BIGINT UNSIGNED NOT NULL,
  provider_ref VARCHAR(255) NULL COMMENT 'external payment provider reference',
  integration_id  BIGINT UNSIGNED NOT NULL COMMENT 'the payment provider this payment goes through',
  idempotency_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'sent to the provider too, so a repeated start never charges twice',
  expires_at   DATETIME(3) NOT NULL COMMENT 'when the stock held for this payment is let go',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_order_id (order_id),
  UNIQUE KEY uq_payments_idempotency_key (idempotency_key),
  UNIQUE KEY uq_payments_provider_ref (integration_id, provider_ref),
  KEY idx_payments_status_expires_at (status, expires_at),
  CONSTRAINT fk_payments_order_id FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT fk_payments_currency_id FOREIGN KEY (currency_id) REFERENCES currencies (id),
  CONSTRAINT fk_payments_integration_id FOREIGN KEY (integration_id) REFERENCES integrations (id),
  CONSTRAINT chk_payments_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_payments_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_payments_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_payments_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=40000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE payments;
