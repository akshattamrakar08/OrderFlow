--liquibase formatted sql

--changeset orderflow:0019-create-notification-templates
CREATE TABLE notification_templates (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  channel       ENUM('EMAIL') NOT NULL COMMENT 'the way of reaching the customer this template is for',
  event_type    ENUM('ORDER_CREATED', 'INVENTORY_RESERVED', 'INVENTORY_RESERVATION_FAILED', 'PAYMENT_INITIATED', 'PAYMENT_SUCCEEDED', 'PAYMENT_FAILED', 'PAYMENT_EXPIRED', 'PAYMENT_REFUNDED', 'ORDER_CONFIRMED', 'ORDER_CANCELLED', 'USER_REGISTERED', 'USER_VERIFICATION_REQUESTED', 'USER_CONFIRMED', 'INVENTORY_COMMIT_REQUESTED', 'INVENTORY_RELEASE_REQUESTED', 'INVENTORY_COMMITTED', 'INVENTORY_RELEASED', 'PAYMENT_ACTION_REQUIRED', 'PAYMENT_CANCEL_REQUESTED', 'PAYMENT_REFUND_REQUESTED', 'STOCK_HOLD_CHECK') NULL COMMENT 'the outbox event it is sent for; NULL for a shared part that other templates include',
  cancel_reason ENUM('PAYMENT_FAILED', 'PAYMENT_EXPIRED', 'OUT_OF_STOCK', 'HOLD_EXPIRED') NULL COMMENT 'for ORDER_CANCELLED only: one template per reason the order was cancelled',
  code          VARCHAR(64) NOT NULL COMMENT 'its name; a template includes a shared part by this',
  subject       VARCHAR(255) NULL COMMENT 'EJS; the email subject',
  heading       VARCHAR(255) NULL COMMENT 'EJS; the big line at the top',
  preheader     VARCHAR(255) NULL COMMENT 'EJS; the preview text some mail apps show',
  body          MEDIUMTEXT NOT NULL COMMENT 'EJS; the message (table layout, inline CSS only for email)',
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_by    BIGINT UNSIGNED NOT NULL,
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by    BIGINT UNSIGNED NOT NULL,
  deleted_at    DATETIME(3) NULL COMMENT 'soft delete: rows are never removed',
  deleted_by    BIGINT UNSIGNED NULL,
  is_live       TINYINT(1) GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL COMMENT '1 while the row is live, NULL once deleted; unique keys that include it apply to live rows only',
  cancel_key    VARCHAR(32) GENERATED ALWAYS AS (IFNULL(cancel_reason, '')) VIRTUAL COMMENT 'cancel_reason with NULL as empty, so the unique key below treats it as a value',
  PRIMARY KEY (id),
  UNIQUE KEY uq_notification_templates_code (channel, code, is_live),
  UNIQUE KEY uq_notification_templates_event (channel, event_type, cancel_key, is_live),
  KEY idx_notification_templates_event_type (event_type),
  CONSTRAINT chk_notification_templates_deleted CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CONSTRAINT fk_notification_templates_created_by FOREIGN KEY (created_by) REFERENCES user_identities (id),
  CONSTRAINT fk_notification_templates_updated_by FOREIGN KEY (updated_by) REFERENCES user_identities (id),
  CONSTRAINT fk_notification_templates_deleted_by FOREIGN KEY (deleted_by) REFERENCES user_identities (id)
) ENGINE=InnoDB AUTO_INCREMENT=190000000000000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
--rollback DROP TABLE notification_templates;

--changeset orderflow:0019-seed-email-templates
-- The shared parts of the email layout, then one template per event. Edit them in the table to
-- change what customers read; no deploy is needed.
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', NULL, NULL, '_header', NULL, NULL, NULL, '<!DOCTYPE html>
<html lang="en">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><%= subject %></title>
</head>
<body style="margin:0;padding:0;background-color:#fbf8f3;">
<div style="display:none;font-size:1px;color:#fbf8f3;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;"><%= preheader %></div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#fbf8f3" style="background-color:#fbf8f3;">
<tr>
<td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:600px;max-width:100%;background-color:#ffffff;border:1px solid #e6dfd4;">
<tr>
<td bgcolor="#d9480f" style="background-color:#d9480f;padding:20px 32px;font-family:Arial,Helvetica,sans-serif;font-size:20px;line-height:24px;font-weight:bold;color:#ffffff;"><%= brand %></td>
</tr>
<tr>
<td style="padding:32px 32px 8px 32px;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:32px;font-weight:bold;color:#1f1a14;"><%= heading %></td>
</tr>
<tr>
<td style="padding:8px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#1f1a14;">Hi <%= name %>,</td>
</tr>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', NULL, NULL, '_footer', NULL, NULL, NULL, '<tr>
<td height="24" style="height:24px;line-height:24px;font-size:1px;">&nbsp;</td>
</tr>
<tr>
<td style="padding:24px 32px 32px 32px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;color:#6b6258;border-top:1px solid #e6dfd4;">
You are receiving this because you placed an order with <%= brand %>. If you did not, you can ignore this message.
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', NULL, NULL, '_paragraph', NULL, NULL, NULL, '<tr>
<td style="padding:16px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#1f1a14;"><%= text %></td>
</tr>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', NULL, NULL, '_order', NULL, NULL, NULL, '<tr>
<td style="padding:24px 32px 0 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e6dfd4;">
<tr bgcolor="#f4efe7">
<td style="padding:12px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;font-weight:bold;color:#1f1a14;">Order <%= orderId %></td>
<td align="right" style="padding:12px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#6b6258;"><%= placedOn %></td>
</tr>
<% items.forEach(function (item) { %>
<tr>
<td style="padding:12px 16px;border-top:1px solid #e6dfd4;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#1f1a14;"><%= item.quantity %> &times; <%= item.name %></td>
<td align="right" style="padding:12px 16px;border-top:1px solid #e6dfd4;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#1f1a14;"><%= item.total %></td>
</tr>
<% }) %>
<tr bgcolor="#f4efe7">
<td style="padding:12px 16px;border-top:1px solid #e6dfd4;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;font-weight:bold;color:#1f1a14;">Total</td>
<td align="right" style="padding:12px 16px;border-top:1px solid #e6dfd4;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;font-weight:bold;color:#1f1a14;"><%= total %></td>
</tr>
</table>
</td>
</tr>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', NULL, NULL, '_button', NULL, NULL, NULL, '<tr>
<td style="padding:24px 32px 0 32px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
<tr>
<td bgcolor="#d9480f" style="background-color:#d9480f;"><a href="<%= url %>" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#ffffff;text-decoration:none;"><%= label %></a></td>
</tr>
</table>
</td>
</tr>
<tr>
<td style="padding:12px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;color:#6b6258;">If the button does not work, open this link: <%= url %></td>
</tr>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'ORDER_CREATED', NULL, 'order-placed', 'We received your order <%- orderId %>', 'We received your order', 'Pay now to keep your items.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''Thank you. We have your order and it is waiting for payment. Your items are held for a short time once you press Pay.'' }) %>
<%- include(''_order'') %>
<%- include(''_button'', { url: payUrl, label: ''Pay now'' }) %>
<%- include(''_footer'') %>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'PAYMENT_INITIATED', NULL, 'payment-started', 'Complete your payment for order <%- orderId %>', 'Finish your payment', 'Your order is waiting for payment.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''Your order is waiting for payment. Your items are held for a short time once you press Pay, so finish the payment in one go.'' }) %>
<%- include(''_order'') %>
<%- include(''_button'', { url: payUrl, label: ''Complete payment'' }) %>
<%- include(''_footer'') %>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'ORDER_CONFIRMED', NULL, 'order-confirmed', 'Payment received, order <%- orderId %> is confirmed', 'Payment received', 'Your order is confirmed.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''We have received your payment of '' + total + '' and your order is confirmed.'' }) %>
<%- include(''_order'') %>
<%- include(''_button'', { url: orderUrl, label: ''View your order'' }) %>
<%- include(''_footer'') %>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'ORDER_CANCELLED', 'PAYMENT_FAILED', 'payment-failed', 'Order <%- orderId %> was cancelled: the payment did not go through', 'Your order was cancelled', 'The payment did not go through.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''Your payment did not go through, so the order was cancelled and the items were let go. If any money was taken from you, it will be returned.'' }) %>
<%- include(''_order'') %>
<%- include(''_button'', { url: newOrderUrl, label: ''Place a new order'' }) %>
<%- include(''_footer'') %>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'ORDER_CANCELLED', 'PAYMENT_EXPIRED', 'payment-expired', 'Order <%- orderId %> was cancelled: the time to pay ran out', 'Your order was cancelled', 'The time to pay ran out. Nothing was charged.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''The time to pay for this order ran out, so it was cancelled and the items were let go. Nothing was charged.'' }) %>
<%- include(''_order'') %>
<%- include(''_button'', { url: newOrderUrl, label: ''Place a new order'' }) %>
<%- include(''_footer'') %>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'ORDER_CANCELLED', 'OUT_OF_STOCK', 'out-of-stock', 'Order <%- orderId %> was cancelled: an item sold out', 'Your order was cancelled', 'An item sold out. Nothing was charged.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''An item in this order sold out before your payment started, so the order was cancelled. Nothing was charged.'' }) %>
<%- include(''_order'') %>
<%- include(''_button'', { url: newOrderUrl, label: ''Place a new order'' }) %>
<%- include(''_footer'') %>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'ORDER_CANCELLED', 'HOLD_EXPIRED', 'hold-expired', 'Order <%- orderId %> was cancelled: the hold on your items ran out', 'Your order was cancelled', 'The payment took too long. Nothing was charged.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''The payment took too long to finish, so your items were let go and the order was cancelled. If any money was taken from you, it will be returned.'' }) %>
<%- include(''_order'') %>
<%- include(''_button'', { url: newOrderUrl, label: ''Place a new order'' }) %>
<%- include(''_footer'') %>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'PAYMENT_REFUNDED', NULL, 'payment-refunded', 'Your refund for order <%- orderId %>', 'Your refund is on its way', 'The money is going back to you.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''We have sent '' + total + '' back to your original payment method. It can take a few days to show on your statement.'' }) %>
<%- include(''_order'') %>
<%- include(''_footer'') %>', 80000000000000, 80000000000000);
--rollback DELETE FROM notification_templates;
