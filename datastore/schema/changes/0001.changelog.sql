--liquibase formatted sql

--changeset orderflow:0001-create-user-identities
CREATE TABLE user_identities (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cognito_sub  VARCHAR(64)  NULL COMMENT 'identity provider user id (the JWT sub claim); null for system users, who never sign in',
  email        VARCHAR(254) NULL,
  phone_number VARCHAR(16)  NULL COMMENT 'E.164, e.g. +14155550123',
  full_name    VARCHAR(200) NULL,
  date_of_birth DATE         NULL,
  locale       VARCHAR(16)  NULL COMMENT 'BCP 47, e.g. en-US',
  currency_code CHAR(3)      NULL COMMENT 'preferred currency, ISO 4217',
  time_zone    VARCHAR(64)  NULL COMMENT 'IANA, e.g. Europe/Berlin',
  status       ENUM('PENDING_CONFIRMATION', 'ACTIVE', 'DISABLED', 'DELETED') NOT NULL DEFAULT 'PENDING_CONFIRMATION',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by   BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by   BIGINT UNSIGNED NOT NULL,
  deleted_at   DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by   BIGINT UNSIGNED NULL,
  is_live      TINYINT(1) GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the row is live, NULL once deleted; unique keys that include it apply to live rows only',
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_identities_cognito_sub (cognito_sub),
  UNIQUE KEY uq_user_identities_email (email, is_live),
  UNIQUE KEY uq_user_identities_phone_number (phone_number, is_live),
  KEY idx_user_identities_status (status),
  CONSTRAINT chk_user_identities_status_deleted CHECK ((status = 'DELETED') = (deleted_at IS NOT NULL)),
  CONSTRAINT chk_user_identities_contact CHECK (cognito_sub IS NULL OR email IS NOT NULL OR phone_number IS NOT NULL),
  CONSTRAINT chk_user_identities_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_user_identities_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_user_identities_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_user_identities_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=80000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE user_identities;
