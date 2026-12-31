import type { NotificationTemplateRow } from '@datastore';
import { EmailRenderer } from './email-renderer.service';
import type { EmailContext } from './email.interface';

const CONTEXT: EmailContext = {
  brand: 'OrderFlow',
  name: 'Ada',
  orderId: '10',
  placedOn: '1 Jan 2027',
  items: [{ name: 'Ceramic mug', quantity: 2, total: '₹900.00' }],
  total: '₹900.00',
  expiresAt: '1 Jan 2027, 10:05 am',
  payUrl: 'http://localhost:4200/orders/10/pay',
  orderUrl: 'http://localhost:4200/orders/10',
  newOrderUrl: 'http://localhost:4200/orders/new',
};

function template(overrides: Partial<NotificationTemplateRow> = {}): NotificationTemplateRow {
  return {
    subject: 'Order <%- orderId %>',
    heading: 'Hello <%= name %>',
    preheader: 'Preview',
    body: '<table><tr><td><%= heading %>, <%= subject %></td></tr><%- include("_row", { text: "Total " + total }) %></table>',
    ...overrides,
  } as NotificationTemplateRow;
}

function setup(
  parts: Array<{ code: string; body: string }> = [
    { code: '_row', body: '<tr><td><%= text %> &times; <a href="<%= payUrl %>">Pay</a></td></tr>' },
  ],
) {
  const getParts = jest.fn().mockResolvedValue(parts);
  const renderer = new EmailRenderer({ dao: { notificationTemplates: { getParts } } } as never);
  return { renderer, getParts };
}

describe('EmailRenderer', () => {
  it('fills the subject, heading and body, and includes shared parts by their code', async () => {
    const { renderer } = setup();
    const email = await renderer.render(template(), CONTEXT);
    expect(email.subject).toBe('Order 10');
    expect(email.html).toContain('Hello Ada, Order 10');
    expect(email.html).toContain('Total ₹900.00 &times;');
    expect(email.html).toContain('href="http://localhost:4200/orders/10/pay"');
  });

  it('reads the shared parts from the table each time, so an edit shows on the next email', async () => {
    const { renderer, getParts } = setup();
    await renderer.render(template(), CONTEXT);
    await renderer.render(template(), CONTEXT);
    expect(getParts).toHaveBeenCalledTimes(2);
  });

  it('writes a plain text twin', async () => {
    const { renderer } = setup();
    const { text } = await renderer.render(template(), CONTEXT);
    expect(text).toContain('Total ₹900.00 × Pay (http://localhost:4200/orders/10/pay)');
    expect(text).not.toMatch(/<[a-z]/i);
  });

  it('escapes anything a customer typed, so it cannot inject markup', async () => {
    const { renderer } = setup();
    const { html } = await renderer.render(template(), {
      ...CONTEXT,
      name: '<script>alert(1)</script>',
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('escapes a name once, not twice, when the heading shows it', async () => {
    const { renderer } = setup();
    const { html, subject } = await renderer.render(template({ subject: 'For <%- name %>' }), {
      ...CONTEXT,
      name: 'Ada & Co',
    });
    expect(html).toContain('Hello Ada &amp; Co,');
    expect(subject).toBe('For Ada & Co');
  });

  it('fails clearly when a template includes a part that does not exist', async () => {
    const { renderer } = setup([]);
    await expect(renderer.render(template(), CONTEXT)).rejects.toThrow('_row');
  });

  it('copes with a template that has no subject, heading or preheader', async () => {
    const { renderer } = setup();
    const email = await renderer.render(
      template({ subject: null, heading: null, preheader: null, body: '<p>Hi</p>' }),
      CONTEXT,
    );
    expect(email).toMatchObject({ subject: '', html: '<p>Hi</p>' });
  });
});
