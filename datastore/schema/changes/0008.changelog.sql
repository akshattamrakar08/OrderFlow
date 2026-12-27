--liquibase formatted sql

--changeset orderflow:0008-create-orders
CREATE TABLE orders (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_identity_id BIGINT UNSIGNED NOT NULL COMMENT 'who placed the order: any kind of user',
  status           ENUM('PENDING', 'CONFIRMED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
  total_amount     BIGINT UNSIGNED NOT NULL COMMENT 'minor currency units',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  KEY idx_orders_user_identity_id (user_identity_id),
  KEY idx_orders_status (status),
  CONSTRAINT fk_orders_user_identity_id FOREIGN KEY (user_identity_id) REFERENCES user_identities (id),
  CONSTRAINT chk_orders_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_orders_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_orders_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_orders_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=10000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE orders;
