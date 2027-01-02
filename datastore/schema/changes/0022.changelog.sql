--liquibase formatted sql

--changeset orderflow:0022-create-workflows
CREATE TABLE workflows (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workflow_type ENUM('ORDER_PAYMENT') NOT NULL COMMENT 'which state machine this row follows; the allowed states are defined in the application, per type',
  resource_type ENUM('ORDER') NOT NULL COMMENT 'what resource_id points to',
  resource_id   BIGINT UNSIGNED NOT NULL COMMENT 'the thing the workflow drives, for example the order being paid',
  state         VARCHAR(40) NOT NULL COMMENT 'the current step; validated by the per-type enum in the application',
  context       JSON NOT NULL COMMENT 'what the steps have learned so far (stock status, payment status, hold deadline); merged, never replaced',
  version       INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'every transition adds 1; a transition only applies from the state the caller read',
  completed_at  DATETIME(3) NULL COMMENT 'set when the workflow reaches an end state',
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by    BIGINT UNSIGNED NOT NULL,
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by    BIGINT UNSIGNED NOT NULL,
  deleted_at    DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by    BIGINT UNSIGNED NULL,
  is_live       TINYINT(1) GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the row is live, NULL once deleted; unique keys that include it apply to live rows only',
  PRIMARY KEY (id),
  UNIQUE KEY uq_workflows_resource (workflow_type, resource_type, resource_id, is_live),
  KEY idx_workflows_state (workflow_type, state),
  CONSTRAINT chk_workflows_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_workflows_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_workflows_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_workflows_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=210000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE workflows;
