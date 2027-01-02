--liquibase formatted sql

--changeset orderflow:0014-create-outbox-events
CREATE TABLE outbox_events (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  resource_type ENUM('ORDER', 'USER_IDENTITY') NOT NULL COMMENT 'what resource_id points to',
  resource_id   BIGINT UNSIGNED NOT NULL COMMENT 'the order or user identity the event is about',
  type          ENUM(
                  'ORDER_CREATED',
                  'INVENTORY_RESERVED',
                  'INVENTORY_RESERVATION_FAILED',
                  'PAYMENT_INITIATED',
                  'PAYMENT_SUCCEEDED',
                  'PAYMENT_FAILED',
                  'PAYMENT_EXPIRED',
                  'PAYMENT_REFUNDED',
                  'ORDER_CONFIRMED',
                  'ORDER_CANCELLED',
                  'USER_REGISTERED',
                  'USER_VERIFICATION_REQUESTED',
                  'USER_CONFIRMED',
                  'INVENTORY_COMMIT_REQUESTED',
                  'INVENTORY_RELEASE_REQUESTED',
                  'INVENTORY_COMMITTED',
                  'INVENTORY_RELEASED'
                ) NOT NULL,
  payload       JSON NOT NULL,
  trace_context VARCHAR(255) NULL COMMENT 'W3C traceparent, so the publisher continues the trace',
  published_at  DATETIME(3) NULL COMMENT 'when the event was handled (for example its email sent)',
  attempts      TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'failed tries; past the limit the event is left for a person to look at',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  archived_at  DATETIME(3) NULL COMMENT 'set by a retention job; archived rows stay in the table and are skipped by hot queries',
  PRIMARY KEY (id),
  KEY idx_outbox_events_unpublished (published_at, id),
  KEY idx_outbox_events_resource (resource_type, resource_id),
  KEY idx_outbox_events_archived_at (archived_at),
  CONSTRAINT chk_outbox_events_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_outbox_events_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_outbox_events_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_outbox_events_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=50000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE outbox_events;
