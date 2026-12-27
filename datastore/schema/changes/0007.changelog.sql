--liquibase formatted sql

--changeset orderflow:0007-seed-system-users
-- One identity per part of the system, so every row records which part changed it. The MIGRATION
-- user is created by itself, as the first row has nobody else to point at.
INSERT INTO user_identities (id, cognito_sub, email, phone_number, full_name, status, created_by, updated_by) VALUES
  (80000000000000, NULL, NULL, NULL, 'System: Schema migrations and seed data', 'ACTIVE', 80000000000000, 80000000000000),
  (80000000000001, NULL, NULL, NULL, 'System: The HTTP and GraphQL API', 'ACTIVE', 80000000000000, 80000000000000),
  (80000000000002, NULL, NULL, NULL, 'System: Publishes outbox events to the queues', 'ACTIVE', 80000000000000, 80000000000000),
  (80000000000003, NULL, NULL, NULL, 'System: Reserves and releases stock', 'ACTIVE', 80000000000000, 80000000000000),
  (80000000000004, NULL, NULL, NULL, 'System: Takes and refunds payments', 'ACTIVE', 80000000000000, 80000000000000),
  (80000000000005, NULL, NULL, NULL, 'System: Drives the order workflow', 'ACTIVE', 80000000000000, 80000000000000);
INSERT INTO system_users (id, component, description, created_by, updated_by) VALUES
  (110000000000000, 'MIGRATION', 'Schema migrations and seed data', 80000000000000, 80000000000000),
  (110000000000001, 'API', 'The HTTP and GraphQL API', 80000000000000, 80000000000000),
  (110000000000002, 'OUTBOX_PUBLISHER', 'Publishes outbox events to the queues', 80000000000000, 80000000000000),
  (110000000000003, 'INVENTORY_WORKER', 'Reserves and releases stock', 80000000000000, 80000000000000),
  (110000000000004, 'PAYMENT_WORKER', 'Takes and refunds payments', 80000000000000, 80000000000000),
  (110000000000005, 'WORKFLOW_WORKER', 'Drives the order workflow', 80000000000000, 80000000000000);
INSERT INTO user_identity_associations (id, user_identity_id, resource_type, resource_id, created_by, updated_by) VALUES
  (100000000000000, 80000000000000, 'SYSTEM', 110000000000000, 80000000000000, 80000000000000),
  (100000000000001, 80000000000001, 'SYSTEM', 110000000000001, 80000000000000, 80000000000000),
  (100000000000002, 80000000000002, 'SYSTEM', 110000000000002, 80000000000000, 80000000000000),
  (100000000000003, 80000000000003, 'SYSTEM', 110000000000003, 80000000000000, 80000000000000),
  (100000000000004, 80000000000004, 'SYSTEM', 110000000000004, 80000000000000, 80000000000000),
  (100000000000005, 80000000000005, 'SYSTEM', 110000000000005, 80000000000000, 80000000000000);
--rollback SET FOREIGN_KEY_CHECKS = 0;
--rollback DELETE FROM user_identity_associations WHERE resource_type = 'SYSTEM';
--rollback DELETE FROM system_users;
--rollback DELETE FROM user_identities WHERE id BETWEEN 80000000000000 AND 80000000000005;
--rollback SET FOREIGN_KEY_CHECKS = 1;
