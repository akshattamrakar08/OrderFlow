--liquibase formatted sql

--changeset orderflow:0005-create-outbox-events
CREATE TABLE outbox_events (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  aggregate_id  BIGINT UNSIGNED NOT NULL COMMENT 'e.g. orders.id',
  type          ENUM(
                  'ORDER_CREATED',
                  'INVENTORY_RESERVED',
                  'INVENTORY_RESERVATION_FAILED',
                  'PAYMENT_SUCCEEDED',
                  'PAYMENT_FAILED',
                  'ORDER_CONFIRMED',
                  'ORDER_CANCELLED'
                ) NOT NULL,
  payload       JSON NOT NULL,
  trace_context VARCHAR(255) NULL COMMENT 'W3C traceparent, so the publisher continues the trace',
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  published_at  DATETIME(3) NULL,
  PRIMARY KEY (id),
  KEY idx_outbox_events_unpublished (published_at, id),
  KEY idx_outbox_events_aggregate_id (aggregate_id)
) ENGINE=InnoDB AUTO_INCREMENT=50000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE outbox_events;
