--liquibase formatted sql

--changeset orderflow:0006-create-processed-messages
CREATE TABLE processed_messages (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  consumer     ENUM('INVENTORY_WORKER', 'PAYMENT_WORKER', 'WORKFLOW_WORKER') NOT NULL,
  event_id     BIGINT UNSIGNED NOT NULL COMMENT 'outbox_events.id of the processed event',
  processed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_processed_messages_consumer_event (consumer, event_id)
) ENGINE=InnoDB AUTO_INCREMENT=60000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE processed_messages;
