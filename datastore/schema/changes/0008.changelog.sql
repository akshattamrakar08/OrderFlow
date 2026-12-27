--liquibase formatted sql

--changeset orderflow:0008-create-customers
CREATE TABLE customers (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cognito_sub  VARCHAR(64)  NOT NULL COMMENT 'identity provider user id (the JWT sub claim)',
  email        VARCHAR(254) NULL,
  phone_number VARCHAR(16)  NULL COMMENT 'E.164, e.g. +14155550123',
  full_name    VARCHAR(200) NULL,
  status       ENUM('PENDING_CONFIRMATION', 'ACTIVE', 'DISABLED', 'DELETED') NOT NULL DEFAULT 'PENDING_CONFIRMATION',
  deleted_at   DATETIME(3) NULL COMMENT 'set when status becomes DELETED; personal data is cleared then',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_customers_cognito_sub (cognito_sub),
  UNIQUE KEY uq_customers_email (email),
  UNIQUE KEY uq_customers_phone_number (phone_number),
  KEY idx_customers_status (status),
  CONSTRAINT chk_customers_contact CHECK (status = 'DELETED' OR email IS NOT NULL OR phone_number IS NOT NULL)
) ENGINE=InnoDB AUTO_INCREMENT=80000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE customers;
