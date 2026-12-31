--liquibase formatted sql

--changeset orderflow:0016-create-workflow-instances
CREATE TABLE workflow_instances (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id         BIGINT UNSIGNED NOT NULL,
  state            ENUM('RUNNING', 'COMPENSATING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'RUNNING',
  inventory_status ENUM('PENDING', 'SUCCEEDED', 'FAILED', 'COMPENSATED') NOT NULL DEFAULT 'PENDING',
  payment_status   ENUM('PENDING', 'SUCCEEDED', 'FAILED', 'COMPENSATED') NOT NULL DEFAULT 'PENDING',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_workflow_instances_order_id (order_id),
  KEY idx_workflow_instances_state_updated_at (state, updated_at),
  CONSTRAINT fk_workflow_instances_order_id FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT chk_workflow_instances_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_workflow_instances_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_workflow_instances_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_workflow_instances_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=70000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE workflow_instances;
