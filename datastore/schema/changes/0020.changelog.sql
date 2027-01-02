--liquibase formatted sql

--changeset orderflow:0020-create-verification-challenges
CREATE TABLE verification_challenges (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  resource_type ENUM('USER_IDENTITY') NOT NULL COMMENT 'what resource_id points to; only users are verified for now',
  resource_id   BIGINT UNSIGNED NOT NULL COMMENT 'what is being verified, for example the user identity confirming an email',
  purpose       ENUM('EMAIL_CONFIRMATION') NOT NULL COMMENT 'why the code was sent; a new reason is a new value',
  channel       ENUM('EMAIL') NOT NULL COMMENT 'how the code reached the person',
  code_hash     CHAR(64) NOT NULL COMMENT 'HMAC-SHA256 of the code; the code itself is never stored',
  status        ENUM('PENDING', 'VERIFIED', 'EXPIRED', 'SUPERSEDED', 'LOCKED') NOT NULL DEFAULT 'PENDING',
  attempts      TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'wrong guesses so far',
  max_attempts  TINYINT UNSIGNED NOT NULL COMMENT 'after this many wrong guesses the challenge is LOCKED',
  send_count    TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'how many times a code was sent for this purpose, carried over on a resend',
  last_sent_at  DATETIME(3) NOT NULL,
  expires_at    DATETIME(3) NOT NULL,
  consumed_at   DATETIME(3) NULL COMMENT 'when the right code was given',
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by    BIGINT UNSIGNED NOT NULL,
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by    BIGINT UNSIGNED NOT NULL,
  deleted_at    DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by    BIGINT UNSIGNED NULL,
  archived_at   DATETIME(3) NULL COMMENT 'set by a retention job; archived rows stay in the table and are skipped by hot queries',
  pending_key   TINYINT(1) GENERATED ALWAYS AS (IF(status = 'PENDING' AND deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the challenge can still be answered, NULL otherwise; the unique key allows one such row per resource and purpose',
  PRIMARY KEY (id),
  UNIQUE KEY uq_verification_challenges_pending (resource_type, resource_id, purpose, pending_key),
  KEY idx_verification_challenges_expires_at (status, expires_at),
  KEY idx_verification_challenges_archived_at (archived_at),
  CONSTRAINT chk_verification_challenges_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_verification_challenges_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_verification_challenges_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_verification_challenges_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=200000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE verification_challenges;
