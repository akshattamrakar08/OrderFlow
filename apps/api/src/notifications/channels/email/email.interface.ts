export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Sends one email. Gmail today; another service is another implementation. */
export interface EmailTransport {
  send(message: EmailMessage): Promise<void>;
}

export interface EmailLine {
  name: string;
  quantity: number;
  total: string;
}

interface EmailContextBase {
  brand: string;
  name: string;
}

export interface OrderEmailContext extends EmailContextBase {
  orderId: string;
  placedOn: string;
  items: EmailLine[];
  total: string;
  expiresAt: string;
  payUrl: string;
  orderUrl: string;
  newOrderUrl: string;
}

export interface AccountEmailContext extends EmailContextBase {
  /** Empty when the email carries no code (the welcome). */
  code: string;
  codeMinutes: number;
  shopUrl: string;
}

/**
 * Everything a template may show. Amounts and dates are already written for a person. The
 * template's own subject, heading and preheader are added when it is rendered.
 */
export type EmailContext = OrderEmailContext | AccountEmailContext;
