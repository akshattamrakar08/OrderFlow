--liquibase formatted sql

--changeset orderflow:0018-create-outbox-event-logs
CREATE TABLE outbox_event_logs (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  outbox_event_id BIGINT UNSIGNED NOT NULL,
  channel         ENUM('EMAIL') NULL COMMENT 'how the event reached the customer; NULL when nothing was to be sent',
  status          ENUM('SENT', 'SKIPPED', 'FAILED') NOT NULL,
  attempt         TINYINT UNSIGNED NOT NULL COMMENT 'which try of the event this was, from 1',
  detail          VARCHAR(500) NULL COMMENT 'why it was skipped, or the error; never a message body or an address',
  duration_ms     INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'how long the handling took',
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by      BIGINT UNSIGNED NOT NULL,
  updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by      BIGINT UNSIGNED NOT NULL,
  deleted_at      DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by      BIGINT UNSIGNED NULL,
  archived_at     DATETIME(3) NULL COMMENT 'set by a retention job; archived rows stay in the table and are skipped by hot queries',
  PRIMARY KEY (id),
  KEY idx_outbox_event_logs_event (outbox_event_id, id),
  KEY idx_outbox_event_logs_status_created_at (status, created_at),
  KEY idx_outbox_event_logs_archived_at (archived_at),
  CONSTRAINT fk_outbox_event_logs_outbox_event_id FOREIGN KEY (outbox_event_id) REFERENCES outbox_events (id),
  CONSTRAINT chk_outbox_event_logs_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_outbox_event_logs_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_outbox_event_logs_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_outbox_event_logs_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=180000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE outbox_event_logs;
