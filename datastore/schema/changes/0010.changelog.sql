--liquibase formatted sql

--changeset orderflow:0010-create-order-items
CREATE TABLE order_items (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id   BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  quantity   INT UNSIGNED NOT NULL,
  unit_price BIGINT UNSIGNED NOT NULL COMMENT 'minor currency units',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  KEY idx_order_items_order_id (order_id),
  KEY idx_order_items_product_id (product_id),
  CONSTRAINT fk_order_items_order_id FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT chk_order_items_quantity CHECK (quantity > 0),
  CONSTRAINT chk_order_items_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_order_items_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_order_items_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_order_items_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=20000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE order_items;
