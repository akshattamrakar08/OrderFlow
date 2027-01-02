--liquibase formatted sql

--changeset orderflow:0002-create-system-users
CREATE TABLE system_users (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  component   ENUM('MIGRATION', 'API', 'OUTBOX_PUBLISHER', 'INVENTORY_WORKER', 'PAYMENT_WORKER', 'WORKFLOW_WORKER', 'NOTIFICATION_WORKER') NOT NULL COMMENT 'the part of the system this user acts as',
  description VARCHAR(255) NULL,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_system_users_component (component),
  CONSTRAINT chk_system_users_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_system_users_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_system_users_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_system_users_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=110000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE system_users;
