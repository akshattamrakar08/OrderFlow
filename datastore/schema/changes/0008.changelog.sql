--liquibase formatted sql

--changeset orderflow:0008-create-currencies
CREATE TABLE currencies (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code                CHAR(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'ISO 4217 letter code, the one the system uses everywhere',
  numeric_code        SMALLINT UNSIGNED NOT NULL COMMENT 'ISO 4217 number',
  name                VARCHAR(100) NOT NULL,
  symbol              VARCHAR(8) NOT NULL,
  minor_unit_digits   TINYINT UNSIGNED NOT NULL COMMENT 'decimal places between the main unit and the minor unit: 2 means 100 minor units make 1 unit',
  is_supported        TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 if orders and payments may use it',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  is_live      TINYINT(1) GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the row is live, NULL once deleted; unique keys that include it apply to live rows only',
  PRIMARY KEY (id),
  UNIQUE KEY uq_currencies_code (code, is_live),
  CONSTRAINT chk_currencies_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_currencies_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_currencies_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_currencies_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=150000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE currencies;

--changeset orderflow:0008-seed-currencies
INSERT INTO currencies (code, numeric_code, name, symbol, minor_unit_digits, is_supported, created_by, updated_by) VALUES
  ('INR', 356, 'Indian rupee', '₹', 2, 1, 80000000000000, 80000000000000);
--rollback DELETE FROM currencies WHERE code = 'INR';
