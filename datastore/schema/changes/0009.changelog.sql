--liquibase formatted sql

--changeset orderflow:0009-add-orders-customer-fk
ALTER TABLE orders ADD CONSTRAINT fk_orders_customer_id FOREIGN KEY (customer_id) REFERENCES customers (id);
--rollback ALTER TABLE orders DROP FOREIGN KEY fk_orders_customer_id;
