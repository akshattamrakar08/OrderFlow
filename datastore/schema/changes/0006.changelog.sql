--liquibase formatted sql

--changeset orderflow:0006-create-user-identity-associations
CREATE TABLE user_identity_associations (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_identity_id BIGINT UNSIGNED NOT NULL,
  resource_type    ENUM('CUSTOMER', 'SYSTEM') NOT NULL COMMENT 'behaviour type: what kind of user the identity is',
  resource_id      BIGINT UNSIGNED NOT NULL COMMENT 'id in the table that resource_type names; checked by the service, not a foreign key',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  is_live      TINYINT(1) GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the row is live, NULL once deleted; unique keys that include it apply to live rows only',
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_identity_associations_identity_resource_type (user_identity_id, resource_type, is_live),
  UNIQUE KEY uq_user_identity_associations_resource (resource_type, resource_id, is_live),
  CONSTRAINT fk_user_identity_associations_identity_id FOREIGN KEY (user_identity_id) REFERENCES user_identities (id),
  CONSTRAINT chk_user_identity_associations_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_user_identity_associations_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_user_identity_associations_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_user_identity_associations_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=100000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE user_identity_associations;
