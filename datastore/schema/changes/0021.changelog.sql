--liquibase formatted sql

--changeset orderflow:0021-seed-user-notification-templates
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', NULL, NULL, '_code', NULL, NULL, NULL, '<tr>
<td align="center" style="padding:24px 32px 0 32px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4efe7" style="background-color:#f4efe7;border:1px solid #e6dfd4;">
<tr>
<td align="center" style="padding:16px 32px;font-family:''Courier New'',Courier,monospace;font-size:32px;line-height:40px;font-weight:bold;letter-spacing:8px;color:#1f1a14;"><%= code %></td>
</tr>
</table>
</td>
</tr>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', NULL, NULL, '_footer-account', NULL, NULL, NULL, '<tr>
<td height="24" style="height:24px;line-height:24px;font-size:1px;">&nbsp;</td>
</tr>
<tr>
<td style="padding:24px 32px 32px 32px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;color:#6b6258;border-top:1px solid #e6dfd4;">
You are receiving this because an account was created with this email address at <%= brand %>. If that was not you, you can ignore this message.
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'USER_REGISTERED', NULL, 'verify-email', 'Your <%- brand %> confirmation code: <%- code %>', 'Confirm your email', 'Your confirmation code is inside.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''Use this code to confirm your email address. It works for '' + codeMinutes + '' minutes.'' }) %>
<%- include(''_code'') %>
<%- include(''_paragraph'', { text: ''If you did not create an account, you can ignore this message. Nobody can use the code without your password.'' }) %>
<%- include(''_footer-account'') %>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'USER_VERIFICATION_REQUESTED', NULL, 'verify-email-again', 'Your <%- brand %> confirmation code: <%- code %>', 'Confirm your email', 'Your new confirmation code is inside.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''Use this code to confirm your email address. It works for '' + codeMinutes + '' minutes.'' }) %>
<%- include(''_code'') %>
<%- include(''_paragraph'', { text: ''If you did not create an account, you can ignore this message. Nobody can use the code without your password.'' }) %>
<%- include(''_footer-account'') %>', 80000000000000, 80000000000000);
INSERT INTO notification_templates (channel, event_type, cancel_reason, code, subject, heading, preheader, body, created_by, updated_by) VALUES ('EMAIL', 'USER_CONFIRMED', NULL, 'welcome', 'Welcome to <%- brand %>', 'You are all set', 'Your account is ready.', '<%- include(''_header'') %>
<%- include(''_paragraph'', { text: ''Your email is confirmed and your account is ready. You can sign in and place your first order.'' }) %>
<%- include(''_button'', { url: shopUrl, label: ''Start shopping'' }) %>
<%- include(''_footer-account'') %>', 80000000000000, 80000000000000);
--rollback DELETE FROM notification_templates WHERE code IN ('_code', '_footer-account', 'verify-email', 'verify-email-again', 'welcome');
