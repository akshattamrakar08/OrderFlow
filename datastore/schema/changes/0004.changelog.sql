--liquibase formatted sql

--changeset orderflow:0004-create-addresses
CREATE TABLE addresses (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  recipient_name VARCHAR(200) NOT NULL,
  phone_number   VARCHAR(16)  NULL COMMENT 'E.164, for the courier',
  line1          VARCHAR(200) NOT NULL,
  line2          VARCHAR(200) NULL,
  city           VARCHAR(100) NOT NULL,
  state_region   VARCHAR(100) NULL,
  postal_code    VARCHAR(20)  NULL,
  country_code   CHAR(2)      NOT NULL COMMENT 'ISO 3166-1 alpha-2',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  CONSTRAINT chk_addresses_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_addresses_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_addresses_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_addresses_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=120000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE addresses;
