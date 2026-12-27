--liquibase formatted sql

--changeset orderflow:0005-create-address-associations
CREATE TABLE address_associations (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  address_id    BIGINT UNSIGNED NOT NULL,
  resource_type ENUM('CUSTOMER') NOT NULL COMMENT 'what uses the address; add a value for each new kind of user',
  resource_id   BIGINT UNSIGNED NOT NULL COMMENT 'id in the table that resource_type names; checked by the service, not a foreign key',
  address_type  ENUM('SHIPPING', 'BILLING') NOT NULL,
  is_default    TINYINT(1) NOT NULL DEFAULT 0,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by    BIGINT UNSIGNED NOT NULL,
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by    BIGINT UNSIGNED NOT NULL,
  deleted_at    DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by    BIGINT UNSIGNED NULL,
  is_live       TINYINT(1) GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the row is live, NULL once deleted; unique keys that include it apply to live rows only',
  default_key   TINYINT(1) GENERATED ALWAYS AS (IF(is_default = 1 AND deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 for the live default address of its type, so a resource has at most one',
  PRIMARY KEY (id),
  UNIQUE KEY uq_address_associations_link (resource_type, resource_id, address_id, address_type, is_live),
  UNIQUE KEY uq_address_associations_default (resource_type, resource_id, address_type, default_key),
  KEY idx_address_associations_address_id (address_id),
  CONSTRAINT fk_address_associations_address_id FOREIGN KEY (address_id) REFERENCES addresses (id),
  CONSTRAINT chk_address_associations_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_address_associations_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_address_associations_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_address_associations_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=130000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE address_associations;
