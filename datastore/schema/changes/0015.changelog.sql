--liquibase formatted sql

--changeset orderflow:0015-create-processed-messages
CREATE TABLE processed_messages (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  consumer     ENUM('INVENTORY_WORKER', 'PAYMENT_WORKER', 'WORKFLOW_WORKER', 'NOTIFICATION_WORKER') NOT NULL,
  event_id     BIGINT UNSIGNED NOT NULL COMMENT 'outbox_events.id of the processed event',
  processed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  archived_at  DATETIME(3) NULL COMMENT 'set by a retention job; archived rows stay in the table and are skipped by hot queries',
  PRIMARY KEY (id),
  UNIQUE KEY uq_processed_messages_consumer_event (consumer, event_id),
  KEY idx_processed_messages_archived_at (archived_at),
  CONSTRAINT chk_processed_messages_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_processed_messages_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_processed_messages_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_processed_messages_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=60000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE processed_messages;
