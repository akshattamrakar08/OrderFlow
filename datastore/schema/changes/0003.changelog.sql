--liquibase formatted sql

--changeset orderflow:0003-create-customers
CREATE TABLE customers (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  status           ENUM('ACTIVE', 'SUSPENDED', 'DELETED') NOT NULL DEFAULT 'ACTIVE',
  marketing_opt_in TINYINT(1) NOT NULL DEFAULT 0,
  notify_by_email  TINYINT(1) NOT NULL DEFAULT 1,
  notify_by_sms    TINYINT(1) NOT NULL DEFAULT 0,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  KEY idx_customers_status (status),
  CONSTRAINT chk_customers_status_deleted CHECK ((status = 'DELETED') = (deleted_at IS NOT NULL)),
  CONSTRAINT chk_customers_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_customers_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_customers_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_customers_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=90000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE customers;
