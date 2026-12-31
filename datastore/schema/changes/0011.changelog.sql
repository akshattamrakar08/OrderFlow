--liquibase formatted sql

--changeset orderflow:0011-create-inventory
CREATE TABLE inventory (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'the product id that orders refer to',
  sku         VARCHAR(64)  NOT NULL COMMENT 'stock keeping unit, unique among live items',
  name        VARCHAR(200) NOT NULL,
  description VARCHAR(1000) NULL,
  unit_price  BIGINT UNSIGNED NULL COMMENT 'in the minor unit of the currency; NULL means the item cannot be ordered yet',
  currency_id BIGINT UNSIGNED NOT NULL COMMENT 'the currency unit_price is in',
  quantity    INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'units on hand: available plus reserved',
  available   INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'units that can still be sold',
  reserved    INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'units held for orders in progress',
  version     INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'optimistic lock: every write adds 1, and a reservation only applies if the version it read is still current',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  is_live      TINYINT(1) GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the row is live, NULL once deleted; unique keys that include it apply to live rows only',
  PRIMARY KEY (id),
  UNIQUE KEY uq_inventory_sku (sku, is_live),
  CONSTRAINT chk_inventory_quantity CHECK (quantity = available + reserved),
  CONSTRAINT chk_inventory_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_inventory_currency_id FOREIGN KEY (currency_id) REFERENCES currencies (id),
  CONSTRAINT fk_inventory_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_inventory_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_inventory_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=30000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE inventory;
