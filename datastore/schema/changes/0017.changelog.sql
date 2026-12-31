--liquibase formatted sql

--changeset orderflow:0017-create-integration-user-mappings
CREATE TABLE integration_user_mappings (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_identity_id BIGINT UNSIGNED NOT NULL,
  integration_id BIGINT UNSIGNED NOT NULL COMMENT 'the external service that knows this user (payment provider, invoicing, ...)',
  provider_ref   VARCHAR(255) NOT NULL COMMENT 'the id of this user at that service (a payment customer, an invoicing contact, ...)',
  created_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by     BIGINT UNSIGNED NOT NULL,
  updated_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by     BIGINT UNSIGNED NOT NULL,
  deleted_at     DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by     BIGINT UNSIGNED NULL,
  is_live        TINYINT(1) GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the row is live, NULL once deleted; unique keys that include it apply to live rows only',
  PRIMARY KEY (id),
  UNIQUE KEY uq_integration_user_mappings_user (user_identity_id, integration_id, is_live),
  UNIQUE KEY uq_integration_user_mappings_provider_ref (integration_id, provider_ref, is_live),
  CONSTRAINT fk_integration_user_mappings_user_identity_id FOREIGN KEY (user_identity_id) REFERENCES user_identities (id),
  CONSTRAINT fk_integration_user_mappings_integration_id FOREIGN KEY (integration_id) REFERENCES integrations (id),
  CONSTRAINT chk_integration_user_mappings_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_integration_user_mappings_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_integration_user_mappings_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_integration_user_mappings_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=170000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE integration_user_mappings;
