--liquibase formatted sql

--changeset orderflow:0003-create-inventory
CREATE TABLE inventory (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id BIGINT UNSIGNED NOT NULL,
  available  INT UNSIGNED NOT NULL DEFAULT 0,
  reserved   INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_inventory_product_id (product_id)
) ENGINE=InnoDB AUTO_INCREMENT=30000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE inventory;
